# Ledgerly — Expense Tracker

A full-stack expense tracker built with **Next.js 16 (App Router)**, **Prisma**, **PostgreSQL**, **Tailwind CSS v4**, and Docker.

Milestones so far:

- **Authentication** — registration, login, logout, protected dashboard, and database-backed sessions.
- **Accounts** — add, list, and delete financial accounts (cash, bank, card, savings, wallet, investment) with currency and starting balance.
- **Transactions** — log income and expenses against an account, choose from built-in or custom categories, list recent activity, delete entries, and keep account balances in sync automatically.

## Documentation

- [Engineering process](docs/PROCESS.md) — FSD → SDD → code → tests → commit & push.
- [Feature-wise FSD](docs/fsd/README.md) — what each feature must do.
- [Feature-wise SDD](docs/sdd/README.md) — how each feature is designed and tested.
- [Docs index](docs/README.md)

## Stack

| Layer      | Choice                                      |
| ---------- | ------------------------------------------- |
| Framework  | Next.js 16 (App Router, Server Components)  |
| Database   | PostgreSQL 17                               |
| ORM        | Prisma 6                                    |
| Auth       | Email + password (bcrypt), JWT in httpOnly cookie (`jose`) |
| Styling    | Tailwind CSS v4                             |
| Validation | Zod                                         |
| Runtime    | Node.js 24 standalone build in Docker       |

## Quick start (Docker)

Everything — database, migrations, and app — runs in containers.

```bash
cp .env.example .env        # then set a strong JWT_SECRET
docker compose up --build
```

Open **http://localhost:3000**.

Compose starts three services:

1. `db` — PostgreSQL with a persistent volume.
2. `migrate` — applies Prisma migrations, then exits successfully.
3. `app` — the production Next.js standalone server (waits for migrations).

Optional demo account (after the stack is healthy):

```bash
npm install
npm run db:seed
```

This creates `demo@ledgerly.app` / `password123` with two sample accounts and five transactions.

> The runtime image intentionally omits the Prisma CLI, so seeding runs from the
> host. The command uses `DATABASE_URL` from your local `.env`, which points at
> `localhost:5432` — the port published by the `db` container.

## Local development (without Docker for the app)

```bash
# 1. Start only the database
docker compose up -d db

# 2. Install dependencies and generate the Prisma client
npm install

# 3. Apply migrations
npx prisma migrate dev

# 4. Seed the demo account (optional)
npm run db:seed

# 5. Run the dev server
npm run dev
```

Open http://localhost:3000.

### Useful scripts

| Script              | What it does                              |
| ------------------- | ----------------------------------------- |
| `npm run dev`       | Start Next.js in development mode         |
| `npm run build`     | Production build (standalone output)      |
| `npm start`         | Serve the production build                |
| `npm run typecheck` | TypeScript check without emitting         |
| `npm test`          | Run Vitest unit/route tests               |
| `npm run db:migrate`| Create/apply a migration in development   |
| `npm run db:deploy` | Apply pending migrations (production)     |
| `npm run db:seed`   | Seed the demo user                        |
| `npm run db:studio` | Open Prisma Studio                        |

## Environment variables

| Variable         | Purpose                                            |
| ---------------- | -------------------------------------------------- |
| `DATABASE_URL`   | PostgreSQL connection string                       |
| `JWT_SECRET`     | Session signing key, **minimum 32 characters**     |
| `POSTGRES_DB`    | Database name (compose)                            |
| `POSTGRES_USER`  | Database user (compose)                            |
| `POSTGRES_PASSWORD` | Database password (compose)                     |
| `POSTGRES_PORT`  | Host port mapped to Postgres (default `5432`)      |
| `APP_PORT`       | Host port mapped to the app (default `3000`)       |

Generate a good secret with:

```bash
openssl rand -hex 32
```

## Auth flow

- `POST /api/auth/register` — validates input with Zod, hashes the password with bcrypt (cost 12), creates the user, and sets a 7-day JWT session cookie.
- `POST /api/auth/login` — verifies credentials with a constant-time password comparison path.
- `POST /api/auth/logout` — clears the session cookie.
- `GET /api/auth/me` — returns the current user or `401`.
- `GET /api/health` — checks the database connection (used by the container healthcheck).

## Accounts

Signed-in users manage financial accounts from the dashboard (“Add account”).

- `GET /api/accounts` — list the current user's accounts.
- `POST /api/accounts` — create an account (`name`, `type`, `currency`, `balance`).
- `DELETE /api/accounts/:id` — delete one of the current user's accounts.

Account names are unique per user, balances are stored as `Decimal(14, 2)`, and
ownership is always enforced by filtering on `userId`.

Deleting an account also deletes its transactions.

## Transactions

Log expenses and income from the dashboard (“Add transaction”). Amounts are
always positive; the transaction type decides whether the account balance is
incremented or decremented.

- `GET /api/transactions` — list the current user's latest transactions
  (`?limit=50`, max 100).
- `POST /api/transactions` — create a transaction
  (`accountId`, `type`, `amount`, `category`, `description?`, `date`).
- `DELETE /api/transactions/:id` — delete a transaction and reverse its effect
  on the account balance.

Transaction creation and balance updates run inside a single Prisma
transaction, so the ledger cannot drift if one step fails. Both APIs verify
account ownership before writing.

The session cookie is `httpOnly`, `SameSite=Lax`, and `Secure` in production. Protected routes are enforced server-side: `src/app/dashboard/layout.tsx` redirects unauthenticated visitors, and the auth pages redirect signed-in visitors to the dashboard.

## Project structure

```
prisma/
  schema.prisma          # User, Account, Transaction, Category models
  seed.ts                # Demo user, accounts, and transactions
src/
  app/
    api/auth/            # register, login, logout, me
    api/accounts/        # list, create, delete accounts
    api/transactions/    # list, create, delete transactions
    api/categories/      # list/add per-user custom categories
    api/health/          # DB health probe
    dashboard/           # protected layout + overview
    login/  register/    # auth pages
  components/            # auth forms, account & transaction dialogs
  lib/
    accounts.ts          # account types, currencies, formatting
    categories.ts        # built-ins, default, merge helpers
    transactions.ts      # transaction types, date formatting
    auth.ts              # JWT session helpers
    prisma.ts            # Prisma client singleton
    validation.ts        # Zod schemas
vitest.config.mts        # Vitest configuration
Dockerfile               # deps → builder → migrator → runner
docker-compose.yml       # db + migrate + app
```

## Next steps

- Edit existing transactions and transfer money between accounts
- Dedicated transactions page with search, date range, and category filters
- Monthly budgets and category charts
- Password reset and email verification
- Expand automated tests: DB-backed integration and Playwright E2E
# expense-tracker
