# SDD 006 — Persistence

## 1. Scope and references

Implements [FSD 006](../fsd/006-data-model.md): the PostgreSQL schema, Prisma
access layer, migrations, integrity rules, serialization, and seeding, including
per-user custom categories.

| Concern | Decision |
| --- | --- |
| Database | PostgreSQL 17 |
| ORM | Prisma 6.19.3 |
| Generated client | `src/generated/prisma` (not `node_modules`) |
| Client lifecycle | Process singleton, cached on `globalThis` in non-production |
| IDs | `cuid()` strings |
| Money | `Decimal(14,2)`; serialized as strings |
| Dates | `DateTime @db.Date` for transaction dates |
| Deletes | Hard deletes with cascades |
| Migrations | Committed SQL, forward-only |
| Ownership | Every query filtered by `userId` |

---

## 2. Prisma architecture

```mermaid
flowchart LR
  Route["Route handler / server component"] --> Lib["src/lib/prisma.ts"]
  Lib --> Client["Generated PrismaClient"]
  Client -->|"SQL"| PG[("PostgreSQL")]
  Schema["prisma/schema.prisma"] -->|"prisma generate"| Client
  Migrations["prisma/migrations"] -->|"migrate deploy"| PG
```

### 2.1 Client singleton

```ts
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
```

- Prevents connection exhaustion during Next.js hot reload.
- Production creates one client per process (the cache guard is skipped, but the
  module is evaluated once per process).
- Development logs warnings/errors; production logs errors only.
- The generator output is committed to the build context but generated during
  install/build. Consumers import `@/generated/prisma`.

---

## 3. Schema design

### 3.1 `users`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK, `cuid()` |
| `email` | text | unique, normalized to lowercase by validation |
| `name` | text | 2–60 chars by validation |
| `password` | text | bcrypt hash |
| `createdAt` | timestamp | `now()` |
| `updatedAt` | timestamp | `@updatedAt` |

Relations: one-to-many accounts, transactions, and custom categories.

### 3.2 `accounts`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK, `cuid()` |
| `userId` | text | FK → users, cascade delete |
| `name` | text | 1–40 chars; unique per user |
| `type` | `AccountType` | default `CASH` |
| `currency` | `char(3)` | default `USD`; app-validated |
| `balance` | `numeric(14,2)` | default 0 |
| `createdAt` / `updatedAt` | timestamp | audit |

Constraints/indexes:

- `@@unique([userId, name])` → `accounts_userId_name_key`.
- `@@index([userId])` → `accounts_userId_idx`.
- `@@map("accounts")`.

### 3.3 `categories`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK, `cuid()` |
| `userId` | text | FK → users, cascade delete |
| `name` | text | 1–40 chars; unique per user |
| `createdAt` / `updatedAt` | timestamp | audit |

Constraints/indexes:

- `@@unique([userId, name])` → `categories_userId_name_key`.
- `@@index([userId])` → `categories_userId_idx`.
- `@@map("categories")`.

Only custom categories are stored. Built-in names live in
`src/lib/categories.ts`; the API merges both lists and rejects reserved names.
Transactions keep a category string snapshot and have no FK to this table.

### 3.4 `transactions`

| Column | Type | Rules |
| --- | --- | --- |
| `id` | text | PK, `cuid()` (seed uses fixed IDs) |
| `userId` | text | FK → users, cascade |
| `accountId` | text | FK → accounts, cascade |
| `type` | `TransactionType` | `INCOME` / `EXPENSE` |
| `amount` | `numeric(14,2)` | positive by validation |
| `category` | text | 1–40 chars by validation |
| `description` | text nullable | ≤120 chars by validation |
| `date` | date | calendar date, UTC |
| `createdAt` / `updatedAt` | timestamp | audit |

Constraints/indexes:

- `@@index([userId, date])` → dashboard/list ordering and month filter.
- `@@index([accountId])` → account-scoped queries/cascade.
- `@@map("transactions")`.

### 3.5 Enums

- `AccountType`: `CASH`, `BANK`, `CREDIT_CARD`, `SAVINGS`, `WALLET`,
  `INVESTMENT`, `OTHER`.
- `TransactionType`: `INCOME`, `EXPENSE`.

The TypeScript option arrays in `src/lib/accounts.ts` and
`src/lib/transactions.ts` mirror these values and feed Zod.

---

## 4. Integrity model

| Rule | Enforcement |
| --- | --- |
| User email unique | DB unique + app pre-check + `P2002` |
| Account name unique per user | DB unique + `P2002` → 409 |
| Category name unique per user | DB unique + app case-insensitive check + `P2002` → 409 |
| Built-in category names reserved | App check against constants |
| Transaction category snapshot | String column, no FK |
| Password hashed | Application (bcrypt) |
| Valid account type | Zod enum + DB enum |
| Valid currency | Zod enum + `char(3)` |
| Balance precision | `numeric(14,2)` + app rounding |
| Positive transaction amount | Zod (`≥0.01`) |
| Transaction belongs to user | FK + `userId` filter + account ownership check |
| Account/transaction ownership | Application filters; no DB row-level security |
| Cascade on user delete | `onDelete: Cascade` |
| Cascade on account delete | `onDelete: Cascade` |

Not enforced at the DB layer:

- Currency allow-list (only length is constrained).
- Positive amounts (only application validation).
- Balance equality with transaction sum (maintained by application logic).
- Case-insensitive unique emails (app lowercases; DB is case-sensitive).

---

## 5. Migrations

| Migration | Change |
| --- | --- |
| `20261207025907_init` | `users` |
| `20261207032359_add_accounts` | `accounts`, `AccountType` |
| `20261212130751_add_transactions` | `transactions`, `TransactionType` |
| `20261213000000_add_categories` | `categories` |

Workflow:

1. Edit `prisma/schema.prisma`.
2. Run `npx prisma migrate dev --name <change>` locally.
3. Review generated SQL for destructive operations and index locks.
4. Commit schema + migration.
5. Deploy with `prisma migrate deploy` (Compose `migrate` service).

Rules:

- Applied migrations are immutable.
- Migrations must be safe on existing user data; add columns as nullable or with
  defaults, backfill, then tighten.
- Renames require explicit SQL; Prisma may otherwise drop/recreate.
- Forward-only rollback; restore from backup if needed.

---

## 6. Query patterns

### 6.1 Reads

- Always include `userId` in `where`.
- Select only required fields; never select `password` outside auth.
- Lists are ordered deterministically (`date desc, createdAt desc` or
  `createdAt asc`).
- Dashboard caps recent transactions at 8 and API lists at 100.

### 6.2 Writes

- List categories: `findMany({ where: { userId }, orderBy: { name: "asc" } })`.
- Create category: case-insensitive duplicate/reserved check, then insert with
  `userId`; `P2002` → 409.
- Create account: insert with `userId`; no cross-row effects.
- Create transaction: verify `account.findFirst({ id, userId })`, then
  `$transaction([create, balance increment/decrement])`.
- Delete transaction: fetch owned row, then
  `$transaction([delete, balance reversal])`.
- Delete account: `deleteMany({ id, userId })`; cascade removes transactions.
- All writes use atomic operators (`increment`/`decrement`) rather than
  read-modify-write.

### 6.3 Handling known errors

| Prisma code | Meaning | Response |
| --- | --- | --- |
| `P2002` | Unique violation | 409 (email/account name) |
| `P2025` | Record not found | 404 (transaction delete race) |
| Other | Unexpected | Log + 500 generic |

---

## 7. Serialization

- `Decimal` is not JSON-safe by default; `.toString()` is used explicitly.
- API consumers receive balance/amount as strings to avoid float drift.
- The UI converts with `Number()` only for display/aggregation.
- `Date` is serialized by `NextResponse.json` as an ISO timestamp; transaction
  dates are rendered in UTC.
- `createdAt`/`updatedAt` are not exposed except the user's `createdAt` for
  “member since”.

---

## 8. Seed persistence

- `prisma/seed.ts` uses its own `PrismaClient` (not the app singleton) and
  disconnects in `finally`.
- User/accounts use `upsert`; account balances are preserved on update.
- Demo transactions use fixed IDs and are inserted only when none of those IDs
  exist.
- Transaction inserts and balance updates share one interactive transaction.
- Seed is idempotent for the demo dataset but not a general data migration.

---

## 9. Testing plan

### Unit / schema

- Generated client types compile after `prisma generate`.
- Validation mirrors DB enums and decimal precision.
- Amount rounding normalizes to 2 decimals.

### Integration (dedicated test database)

- Apply all migrations to an empty database.
- Verify unique constraints (`users.email`, `accounts(userId,name)`,
  `categories(userId,name)`).
- Verify cascades: delete user → accounts/transactions/categories gone; delete
  account → transactions gone.
- Verify category queries are user-scoped and built-in names are rejected.
- Verify Decimal precision and date-only storage.
- Verify ownership filters return no foreign rows.
- Verify transaction atomicity: forced failure rolls back both insert and
  balance change.
- Verify concurrent increments sum correctly.
- Verify seed run twice does not duplicate fixed-ID transactions and preserves
  balances.
- Verify migration from the previous committed schema on a copy of realistic
  data.

### Current status

Manual verification only. Integration tests need a disposable PostgreSQL
instance (Compose service or Testcontainers).

---

## 10. Traceability

| FSD 006 section | Implementation | Planned tests |
| --- | --- | --- |
| §2 ERD / relations | `prisma/schema.prisma` | schema/integration |
| §3 Tables / enums | schema + generated client | integration |
| §4 Constraints / indexes | migration SQL | integration |
| §5 Integrity rules | validation + route handlers + transactions | integration |
| §6 Serialization | route handlers `.toString()` | integration |
| §3.3 Categories | `Category` model, `src/lib/categories.ts` | unit + integration |
| §7 Seed | `prisma/seed.ts` | integration |

## 11. Risks and future work

- No DB check constraints for currency or positive amounts.
- No row-level security; application filters are mandatory.
- Case-sensitive email/category uniqueness relies on application normalization;
  a concurrent case-variant category insert is still possible.
- Custom categories have no rename/delete flow and no audit history.
- Balance can drift if rows are edited outside application logic.
- No soft deletes, audit history, or point-in-time recovery configured.
- Generated client is committed under `src/generated/prisma`; keep it in sync.
- Connection pooling defaults may need tuning under serverless/multi-instance
  deployment.
