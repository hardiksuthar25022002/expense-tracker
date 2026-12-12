# SDD 002 — Accounts

## 1. Scope and references

Implements [FSD 002](../fsd/002-accounts.md), requirements
`FR-ACC-01` … `FR-ACC-04`.

| Concern | Decision |
| --- | --- |
| Ownership | Every operation scoped by `userId` |
| Balance type | PostgreSQL `numeric(14,2)`, Prisma `Decimal` |
| Name uniqueness | Unique `(userId, name)` |
| Deletion | Hard delete with cascade to transactions |
| API style | REST route handlers under `/api/accounts` |
| UI | Server-rendered cards + client dialog/delete actions |

---

## 2. Components

| File | Responsibility |
| --- | --- |
| `prisma/schema.prisma` | `Account` model, `AccountType`, relations |
| `src/lib/accounts.ts` | Type metadata, currency list, formatting, type lookup |
| `src/lib/validation.ts` | `accountSchema` |
| `src/app/api/accounts/route.ts` | `GET` list, `POST` create |
| `src/app/api/accounts/[id]/route.ts` | `DELETE` owned account |
| `src/components/add-account-dialog.tsx` | Create dialog, form, pending/error states |
| `src/components/delete-account-button.tsx` | Confirmation + DELETE request |
| `src/app/dashboard/page.tsx` | Server query + account grid/cards |

---

## 3. Data access

```mermaid
flowchart LR
  UI["Add/Delete dialog"] -->|"JSON"| API["/api/accounts"]
  API -->|"getCurrentUser()"| Auth["Session"]
  API -->|"Prisma"| DB[("accounts")]
  Dash["Dashboard (server)"] -->|"findMany userId"| DB
```

### 3.1 Queries

- List: `account.findMany({ where: { userId }, orderBy: { createdAt: "asc" } })`.
- Create: `account.create({ data: { userId, name, type, currency, balance } })`.
- Delete: `account.deleteMany({ where: { id, userId } })`, then check `count`.
  Using `deleteMany` avoids a separate ownership query and a `P2025` path.

### 3.2 Selected fields

`id`, `name`, `type`, `currency`, `balance`, `createdAt`. The password and user
relation are never selected.

### 3.3 Serialization

Prisma `Decimal` is converted with `.toString()` to preserve precision. The UI
parses with `Number()` only for display, then formats via `Intl.NumberFormat`.

---

## 4. API design

### `GET /api/accounts`

1. `getCurrentUser()` → `401` if absent.
2. Query owned accounts, oldest first.
3. Return `{ accounts: [...] }` with string balances.

### `POST /api/accounts`

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as POST /api/accounts
  participant DB as PostgreSQL
  B->>A: name, type, currency, balance
  A->>A: auth + Zod
  A->>A: round balance to 2dp
  A->>DB: INSERT account
  DB-->>A: account
  A-->>B: 201 { account }
```

Steps:

1. Authenticate.
2. Parse JSON (`400` on malformed).
3. Validate with `accountSchema`.
4. Normalize balance: `(Math.round(balance * 100) / 100).toFixed(2)`.
5. Insert with `userId`.
6. Map Prisma `P2002` (unique `userId,name`) to `409`.
7. Unexpected errors → log + `500`.

### `DELETE /api/accounts/:id`

1. Authenticate.
2. Read `params` (Promise in Next.js 16).
3. `deleteMany({ where: { id, userId } })`.
4. `count === 0` → `404`.
5. Cascade removes the account's transactions.
6. Return `{ ok: true }`.

---

## 5. Validation

`accountSchema`:

| Field | Rule |
| --- | --- |
| name | trim, 1–40 |
| type | `ACCOUNT_TYPE_VALUES` enum |
| currency | `CURRENCY_VALUES` enum |
| balance | coerce number, finite, ±1,000,000,000, default 0 |

Enums are defined once in `src/lib/accounts.ts` and reused by the client
(select options, badges) and server (Zod). The database enum mirrors
`ACCOUNT_TYPE_VALUES`.

---

## 6. UI design

### Add dialog

- Local state: open, pending, error.
- Fields: name, type (default `BANK`), currency (default `USD`), starting
  balance (default `0`).
- `useEffect` adds Escape handling and body scroll lock while open.
- Backdrop/close disabled while pending.
- On success: close, reset pending, `router.refresh()`.
- `401` → redirect to `/login`.
- Currency/type options come from shared constants to avoid drift.

### Cards

- Type badge uses `accountTypeMeta(type)` for label, short code, and color.
- Negative balance rendered in rose.
- Delete action visible on touch; hover/focus on desktop.
- Empty state provides a primary “Add your first account” action.

---

## 7. Integrity and concurrency

- Account creation only inserts; it does not touch other accounts.
- Starting balance is the initial current balance.
- Subsequent balance changes are owned by the transactions feature and applied
  atomically there.
- Deleting an account cascades transactions; no balance reconciliation is needed
  for other accounts.
- Duplicate-name races are handled by the database constraint and `P2002`.

---

## 8. Testing plan

### Unit

- `accountSchema`: valid/invalid names, types, currencies, balance bounds.
- `formatMoney`: USD, EUR, INR, fallback, negative values.
- `accountTypeMeta`: known and unknown types.

### Integration (API + test database)

- List only returns the current user's accounts.
- Create with each type/currency; verify 2-decimal rounding.
- Duplicate name → 409; same name for another user → 201.
- Invalid payloads → 400.
- Delete owned account → 200 and row gone.
- Delete foreign/missing → 404.
- Delete account with transactions → cascade verified.
- Unauthenticated → 401 for all methods.

### E2E

- New user adds an account; card appears with the right type/currency.
- Duplicate name shows inline error.
- Delete confirmation removes the account.

### Current status

Manual verification performed; automated tests are part of the new process
backlog.

---

## 9. Traceability

| Requirement | Implementation | Planned tests |
| --- | --- | --- |
| FR-ACC-01 list | `accounts/route.ts` GET, dashboard cards | integration + E2E |
| FR-ACC-02 create | `accounts/route.ts` POST, `add-account-dialog.tsx`, `accountSchema` | unit + integration + E2E |
| FR-ACC-03 delete | `[id]/route.ts`, `delete-account-button.tsx`, cascade | integration + E2E |
| FR-ACC-04 balances | schema, create dialog, transaction integration | integration |

## 10. Risks and future work

- No edit/rename; users must delete and recreate.
- Deleting an account permanently removes its history.
- No archive/soft delete.
- No account-level opening-balance history.
- Add optimistic UI or revalidation tags if lists grow.
