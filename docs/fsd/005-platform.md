# FSD — Platform & Operations

## 1. Purpose and scope

Covers health checking, migrations, 404 handling, Docker deployment,
configuration, and seed data.

| Field | Value |
| --- | --- |
| Feature | Platform / Operations |
| Related | [FSD index](./README.md) · [Security](./007-security.md) · [Project README](../../README.md) |
| Design | [SDD 005 — Platform & Operations](../sdd/005-platform.md) |

---

## 2. Health check

### FR-OPS-01 — Health endpoint

- `GET /api/health` executes `SELECT 1` through Prisma.
- Healthy: `200 { "status": "ok" }`.
- Database unavailable: `503 { "status": "error", "message": "Database unavailable." }`.
- Failures are logged with `console.error`.
- Docker Compose uses this endpoint for the app healthcheck.

**Acceptance criteria**

- [x] Returns `200` with a working database.
- [x] Returns `503` when the database query fails.

---

## 3. Migrations

### FR-OPS-02 — Database migrations

- Migrations are committed under `prisma/migrations`.
- A dedicated Compose `migrate` service runs `prisma migrate deploy`.
- The app starts only after migrations complete successfully.
- No migration runs automatically from the app server itself.

Committed history:

| Migration | Adds |
| --- | --- |
| `20261207025907_init` | `users` table |
| `20261207032359_add_accounts` | `accounts` table, `AccountType` enum |
| `20261212130751_add_transactions` | `transactions` table, `TransactionType` enum |
| `20261213000000_add_categories` | `categories` table |

**Acceptance criteria**

- [x] A fresh database receives all migrations in order.
- [x] Re-running migrations with no pending work exits successfully.
- [x] The app does not start before migration completion.

---

## 4. Not-found handling

### FR-OPS-03 — 404 page

- Unknown routes render a styled page: “404 — This page wandered off.”
- Includes the Ledgerly logo and a “Back to safety” link to `/`.

---

## 5. Docker deployment

### 5.1 Images and stages

| Stage | Purpose |
| --- | --- |
| `deps` | Install production/dev dependencies from the lockfile |
| `builder` | Generate Prisma client and run `next build` (standalone output) |
| `migrator` | Minimal image with Prisma CLI + schema/migrations |
| `runner` | Next.js standalone server, non-root user |

- Base image: `node:24-bookworm-slim` with OpenSSL and CA certificates.
- Runner user: `nextjs` (UID/GID 1001).
- Runtime command: `node server.js`.
- Next.js config: `output: "standalone"`.
- Build-time placeholders are used for `DATABASE_URL` and `JWT_SECRET`; real
  values are injected at runtime.

### 5.2 Compose services

| Service | Image | Purpose |
| --- | --- | --- |
| `db` | `postgres:17-alpine` | Persistent database |
| `migrate` | Dockerfile target `migrator` | Apply migrations and exit |
| `app` | Dockerfile target `runner` | Application server |

- App port: `${APP_PORT:-3000}` → container `3000`.
- Database port: `${POSTGRES_PORT:-5432}` → container `5432`.
- Volume: `db_data` mounted at `/var/lib/postgresql/data`.
- `app` depends on `db` being healthy and `migrate` completing successfully.
- `migrate` depends on `db` being healthy.
- Healthchecks:
  - `db`: `pg_isready`.
  - `app`: Node `fetch` against `/api/health`.

```mermaid
flowchart LR
  User["Host"] -->|"APP_PORT:3000"| App["app"]
  User -->|"POSTGRES_PORT:5432"| DB[("db")]
  App -->|"DATABASE_URL"| DB
  Migrate["migrate"] -->|"prisma migrate deploy"| DB
  App -.->|"depends on completion"| Migrate
  App -.->|"depends on healthy"| DB
```

---

## 6. Configuration

### 6.1 Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | — | PostgreSQL connection string |
| `JWT_SECRET` | Yes | — | Session signing key, ≥32 characters |
| `POSTGRES_DB` | No | `expense_tracker` | Database name |
| `POSTGRES_USER` | No | `postgres` | Database user |
| `POSTGRES_PASSWORD` | No | `postgres` | Database password |
| `POSTGRES_PORT` | No | `5432` | Host database port |
| `APP_PORT` | No | `3000` | Host app port |

Compose interpolation requires `JWT_SECRET`; the stack refuses to start without
it.

Generate a secret:

```bash
openssl rand -hex 32
```

### 6.2 Commands

```bash
# Full stack (build + migrate + run)
docker compose up --build

# Database only, for local development
docker compose up -d db

# Host-side development
npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

### 6.3 Useful npm scripts

| Script | Action |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production standalone build |
| `npm start` | Serve the production build |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:migrate` | Create/apply a dev migration |
| `npm run db:deploy` | Apply pending migrations |
| `npm run db:seed` | Seed demo data |
| `npm run db:studio` | Open Prisma Studio |

---

## 7. Seed data

`npm run db:seed` requires a reachable database and creates:

**User**

- Email: `demo@ledgerly.app`
- Password: `password123` (bcrypt-hashed)

**Accounts**

| Name | Type | Currency | Starting balance |
| --- | --- | --- | --- |
| Everyday Checking | BANK | USD | 2,450.00 |
| Cash Wallet | CASH | USD | 180.00 |

**Transactions** (dates relative to seed time)

| Type | Category | Amount | Account |
| --- | --- | --- | --- |
| INCOME | Salary | +3,200.00 | Everyday Checking |
| EXPENSE | Groceries | −84.32 | Everyday Checking |
| EXPENSE | Utilities | −76.20 | Everyday Checking |
| EXPENSE | Food & dining | −5.40 | Cash Wallet |
| EXPENSE | Entertainment | −32.00 | Cash Wallet |

**Resulting balances**

| Account | Balance |
| --- | --- |
| Everyday Checking | 5,489.48 |
| Cash Wallet | 142.60 |

Idempotency:

- User and accounts are upserted.
- Existing account balances are preserved on re-seed.
- Seed transactions use fixed IDs and are created only when none exist.

---

## 8. Operational notes

- The runtime image omits the Prisma CLI, so seed/migrate commands run from the
  host or the `migrate` service.
- The app is stateless; restarting containers does not lose data (volume).
- Logs go to stdout/stderr (`docker compose logs`).
- No backups, metrics, tracing, or alerting are configured.

---

## 9. Acceptance checklist

- [ ] Fresh `docker compose up --build` applies all migrations.
- [ ] `migrate` exits successfully; `app` starts afterward.
- [ ] `/api/health` returns `200` when healthy.
- [ ] Stopping the database makes health return `503`.
- [ ] App and database ports honor `APP_PORT` / `POSTGRES_PORT`.
- [ ] Data persists across container restarts.
- [ ] Seed creates the demo user, accounts, and five transactions.
- [ ] Seed can run twice without duplicating seeded transactions.
- [ ] Unknown routes render the custom 404 page.
