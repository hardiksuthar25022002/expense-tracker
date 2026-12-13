# SDD 005 — Platform & Operations

## 1. Scope and references

Implements [FSD 005](../fsd/005-platform.md), requirements `FR-OPS-01` …
`FR-OPS-03`, plus deployment, configuration, and seed behavior.

| Concern | Decision |
| --- | --- |
| Build | Multi-stage Dockerfile, Next.js standalone output |
| Orchestration | Docker Compose with `db`, `migrate`, `app` |
| Migrations | Dedicated one-shot `migrate` service (`prisma migrate deploy`) |
| Health | `GET /api/health` runs `SELECT 1` |
| Runtime user | Non-root `nextjs` (UID 1001) |
| Config | Environment variables; Compose requires `JWT_SECRET` |
| Persistence | Named volume `db_data` |
| Seed | Host-side `npm run db:seed` (CLI not in runtime image) |

---

## 2. Container architecture

```mermaid
flowchart TD
  subgraph Compose["docker compose"]
    DB[("db<br/>postgres:17-alpine")]
    MIG["migrate<br/>Dockerfile:migrator"]
    APP["app<br/>Dockerfile:runner"]
  end
  MIG -->|"migrate deploy"| DB
  APP -->|"DATABASE_URL"| DB
  APP -.->|"waits for completion"| MIG
  Host["Host :APP_PORT"] --> APP
  Host2["Host :POSTGRES_PORT"] --> DB
  Vol[("db_data volume")] --- DB
```

### 2.1 Dockerfile stages

| Stage | Base | Work | Output |
| --- | --- | --- | --- |
| `base` | `node:24-bookworm-slim` | Install openssl + CA certs | Shared base |
| `deps` | base | `npm ci` with package files + Prisma schema | `node_modules` |
| `builder` | base | Copy source, generate Prisma client, `next build` | `.next` + standalone |
| `migrator` | base | Prisma CLI + schema/migrations | One-shot migration image |
| `runner` | base | Copy standalone/static/public, create `nextjs` user | Runtime image |

Build-time environment:

- `DATABASE_URL` and `JWT_SECRET` are placeholders so generate/build do not
  require real infrastructure.
- `NEXT_TELEMETRY_DISABLED=1`.
- `output: "standalone"` in `next.config.ts`.
- Runtime command: `node server.js` on `PORT=3000`, `HOSTNAME=0.0.0.0`.
- `prisma generate` runs in `deps` via `postinstall` and explicitly in builder.

The runtime image deliberately excludes the Prisma CLI and dev dependencies.

---

## 3. Compose orchestration

| Service | Build/image | Restart | Depends on |
| --- | --- | --- | --- |
| `db` | `postgres:17-alpine` | unless-stopped | — |
| `migrate` | target `migrator` | `"no"` | `db` healthy |
| `app` | target `runner` | unless-stopped | `db` healthy + `migrate` completed |

Startup sequence:

1. `db` starts; `pg_isready` healthcheck passes.
2. `migrate` runs `prisma migrate deploy` and exits `0`.
3. `app` starts, then its own healthcheck polls `/api/health`.

Compose fails fast if `JWT_SECRET` is unset because of
`${JWT_SECRET:?...}` interpolation. Database credentials default to
`postgres/postgres` for local use and can be overridden in `.env`.

Ports:

- App: `${APP_PORT:-3000}:3000`
- Database: `${POSTGRES_PORT:-5432}:5432`

The database host port is exposed for local tooling; in a hardened deployment it
would be removed or bound to localhost.

---

## 4. Health check

`src/app/api/health/route.ts`:

```ts
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok" });
  } catch (error) {
    console.error("[health] database check failed:", error);
    return NextResponse.json(
      { status: "error", message: "Database unavailable." },
      { status: 503 },
    );
  }
}
```

- Node runtime is required for Prisma.
- `SELECT 1` verifies connectivity, not schema state.
- The Compose healthcheck uses `node -e "fetch(...)"`; no curl/wget is needed in
  the runtime image.
- Interval 15 s, timeout 5 s, retries 5, start period 20 s.

---

## 5. Migrations

- Source of truth: `prisma/schema.prisma` plus committed SQL in
  `prisma/migrations`.
- History:

| Migration | Adds |
| --- | --- |
| `20261207025907_init` | `users` |
| `20261207032359_add_accounts` | `accounts`, `AccountType` |
| `20261212130751_add_transactions` | `transactions`, `TransactionType` |
| `20261213000000_add_categories` | `categories` |

Rules:

1. Never edit an applied migration; add a new one.
2. Run `prisma migrate dev --name <change>` locally and commit schema + SQL.
3. Production/staging uses `prisma migrate deploy` via the `migrate` service.
4. The app never runs migrations at startup.
5. Back up production data before destructive migrations.
6. `migrate` must exit successfully before `app` starts.

Rollback strategy is forward-only; any rollback requires a new migration or a
restore from backup.

---

## 6. Configuration

| Variable | Required | Default | Consumer |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | Prisma / app / migrate |
| `JWT_SECRET` | Yes | — | Session signing; ≥32 chars |
| `POSTGRES_DB` | No | `expense_tracker` | Postgres + Compose URL |
| `POSTGRES_USER` | No | `postgres` | Postgres + Compose URL |
| `POSTGRES_PASSWORD` | No | `postgres` | Postgres + Compose URL |
| `POSTGRES_PORT` | No | `5432` | Host port |
| `APP_PORT` | No | `3000` | Host port |

- `.env` is gitignored and excluded from Docker builds via `.dockerignore`.
- `.env.example` contains safe placeholders.
- Generate secrets with `openssl rand -hex 32`.
- The app’s `getSecretKey()` rejects missing/short secrets at runtime.

---

## 7. Seed design

`prisma/seed.ts` is executed by `tsx` via `npm run db:seed` (the runtime image
has no CLI).

Behavior:

1. Upsert demo user `demo@ledgerly.app`; reset password to `password123` hash.
2. Upsert two accounts by `(userId, name)`; balances are set only on create, so
   re-seeding preserves current balances.
3. Count fixed seed transaction IDs. If none exist, create all five and adjust
   account balances in one interactive transaction.
4. Log the demo credentials.

The fixed IDs (`seed_demo_*`) make the seed all-or-nothing for demo
transactions: a partial prior seed is not repaired, but duplicates are avoided.

The seed is demo-only and must not run in production.

---

## 8. Not-found handling

`src/app/not-found.tsx` renders the branded 404 page with a link home. Next.js
serves it for unmatched routes and `notFound()` calls.

---

## 9. Operating procedures

### Fresh deployment

```bash
cp .env.example .env
# set JWT_SECRET and production credentials
docker compose up --build -d
docker compose ps
curl -fsS http://localhost:3000/api/health
```

### Deploy an update

```bash
git pull
docker compose build app migrate
docker compose up -d migrate
docker compose up -d app
curl -fsS http://localhost:3000/api/health
```

### Backup / restore

- Backup: `docker compose exec db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup.sql`.
- Restore into an empty database, then verify health and data.
- Never use `docker compose down -v` against real data.

---

## 10. Testing and verification

### Configuration checks

- `docker compose config` renders with required variables.
- Missing `JWT_SECRET` fails clearly.
- `.dockerignore` excludes `.env`, `.git`, `node_modules`, `.next`.

### Build checks

- `npm ci && npx prisma generate && npm run build` succeeds from a clean tree.
- Standalone output contains `server.js` and static assets.
- Runtime container runs as UID 1001.

### Integration / smoke

- Fresh volume: all migrations apply, `migrate` exits 0, `app` becomes healthy.
- Health returns 200 with DB up and 503 with DB stopped.
- Data persists across `docker compose restart`.
- Seed twice: no duplicate fixed-ID transactions.
- Custom 404 renders.
- Unauthenticated `/dashboard` redirects to `/login`.

### Current status

Verified manually with Docker. Automated smoke tests and CI are backlog items.

---

## 11. Traceability

| Requirement | Implementation | Planned tests |
| --- | --- | --- |
| FR-OPS-01 health | `api/health/route.ts`, Compose healthcheck | integration |
| FR-OPS-02 migrations | `prisma/migrations`, `migrate` service | deployment smoke |
| FR-OPS-03 404 | `src/app/not-found.tsx` | smoke/E2E |
| Docker deployment | `Dockerfile`, `docker-compose.yml` | build smoke |
| Config | `.env.example`, Compose interpolation | config test |
| Seed | `prisma/seed.ts` | integration |

## 12. Risks and future work

- No CI/CD pipeline, registry, or automated deployment.
- Database port is published by default; restrict in production.
- No backups, metrics, tracing, alerting, or log aggregation.
- No resource limits or replica scaling.
- Forward-only migrations; destructive changes need manual care.
- Health check does not validate schema version.
- Demo seed must never run against production.
