# Ledgerly — Functional Specification Document (FSD)

## 1. Document control

| Field | Value |
| --- | --- |
| Product | Ledgerly — personal expense tracker |
| Document | Functional Specification Document (FSD) |
| Version | 1.0 |
| Date | December 12, 2026 |
| Status | Implemented — milestones 1–3 |
| Scope | Authentication, accounts, transactions, dashboard, APIs, data model, deployment |
| Audience | Product, engineering, QA, and anyone operating the app |

### 1.1 Document history

| Version | Date | Changes |
| --- | --- | --- |
| 1.0 | 2026-12-12 | Initial specification covering auth, accounts, transactions, dashboard, and platform |

---

## 2. Product overview

Ledgerly is a private, responsive personal finance tracker. Users create an
account, add the financial accounts they spend from, and log income and
expenses. Account balances update automatically with every transaction.

### 2.1 Goals

- Give users one calm place to see balances and recent spending.
- Keep the ledger consistent: a transaction and its account balance change
  together or not at all.
- Require zero manual setup beyond adding an account.
- Be deployable as a single Docker Compose stack.

### 2.2 In scope (implemented)

1. Email/password registration and login with cookie-based sessions.
2. Logout and server-side protection of private routes and APIs.
3. Multiple financial accounts per user, with type, currency, and balance.
4. Income and expense transactions linked to an account.
5. Automatic balance updates on transaction create/delete.
6. Dashboard with summary metrics, recent activity, and account cards.
7. Demo seed data.
8. PostgreSQL persistence, Prisma migrations, Dockerized runtime.

### 2.3 Out of scope (not implemented)

Editing records, transfers between accounts, budgets, charts, recurring
transactions, password reset, email verification, 2FA, rate limiting, auditing,
and automated tests. See [section 19](#19-known-limitations--out-of-scope).

### 2.4 Personas

| Persona | Description | Needs |
| --- | --- | --- |
| Individual user | Someone tracking personal spending | Quick entry, current balances, recent history |
| Demo user | Reviewer exploring the app | Ready-made accounts and transactions |

There is no administrator role. Every user can only see and modify their own
data.

---

## 3. Architecture

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 App Router (React 19, Server Components) |
| Language | TypeScript (strict) |
| Database | PostgreSQL 17 |
| ORM | Prisma 6 (`prisma-client-js`) |
| Auth | `bcryptjs` password hashing, `jose` HS256 JWT |
| Validation | Zod 4 |
| Styling | Tailwind CSS v4 |
| Runtime | Node.js 24 standalone server in Docker |

### 3.1 System context

```mermaid
flowchart LR
  Browser["Browser"] -->|"HTTP(S)"| App["Next.js app\n(App Router + API routes)"]
  App -->|"Prisma"| DB[("PostgreSQL 17")]
  Migrate["migrate service\n(prisma migrate deploy)"] --> DB
  Health["Docker healthcheck"] -->|"GET /api/health"| App
```

### 3.2 Design notes

- The dashboard is a React Server Component; it queries the database directly
  per request.
- Interactive UI (auth forms, add dialogs, delete buttons) uses client
  components that call JSON APIs.
- Sessions are stateless JWTs in an httpOnly cookie. The user is resolved from
  the database on each request via `getCurrentUser()`, wrapped in React
  `cache` to deduplicate the lookup within one request.
- All balance changes run inside a Prisma interactive/array transaction.
- The app is stateless; PostgreSQL is the only persistent store.

---

## 4. Roles and access model

| Actor | Access |
| --- | --- |
| Anonymous visitor | `/login`, `/register`, `/api/auth/*`, `/api/health` |
| Authenticated user | `/dashboard` and all `/api/accounts` + `/api/transactions` routes |
| Other users' data | Never accessible; queries and writes are scoped by `userId` |

Rules:

- `/` redirects to `/dashboard` when signed in, otherwise `/login`.
- `/login` and `/register` redirect signed-in users to `/dashboard`.
- `/dashboard/*` redirects anonymous users to `/login`.
- Every private API independently returns `401` when no valid session exists.
- Account and transaction writes verify ownership, returning `404` rather than
  leaking whether another user's record exists.

---

## 5. Routes and pages

| Route | Access | Behavior |
| --- | --- | --- |
| `/` | Public | Redirect based on session |
| `/login` | Public | Sign-in page; redirects if already signed in |
| `/register` | Public | Registration page; redirects if already signed in |
| `/dashboard` | Private | Overview: stats, accounts, recent activity, account details |
| `/api/auth/register` | Public | Create user + session |
| `/api/auth/login` | Public | Authenticate + session |
| `/api/auth/logout` | Public | Clear session cookie |
| `/api/auth/me` | Private | Current user or `401` |
| `/api/accounts` | Private | List / create accounts |
| `/api/accounts/:id` | Private | Delete an owned account |
| `/api/transactions` | Private | List / create transactions |
| `/api/transactions/:id` | Private | Delete an owned transaction |
| `/api/health` | Public | Database health probe |
| any unknown route | Public | Custom 404 page |

---

## 6. Functional requirements — Authentication

### FR-AUTH-01 — Register

Users create an account with name, email, and password.

- Fields: `name`, `email`, `password`, plus client-side `confirmPassword`.
- Name: trimmed, 2–60 characters.
- Email: trimmed, lowercased, valid format, max 254 characters.
- Password: 8–72 characters.
- Confirmation must match; enforced client-side.
- On success: password hashed with bcrypt (cost 12), user row created, a session
  is issued, API returns `201` with the public user fields, and the client
  redirects to `/dashboard`.
- Duplicate email: `409` with “An account with this email already exists.”
- Invalid input: `400` with the first validation message.
- Database/other failure: `500` with a generic message.

**Acceptance criteria**

- [x] Valid registration signs the user in immediately.
- [x] Email is stored lowercase and is unique.
- [x] Password is never stored or returned in plain text.
- [x] Duplicate email and invalid fields produce readable errors.
- [x] Registering while signed in redirects to the dashboard.

### FR-AUTH-02 — Login

- Fields: `email`, `password`.
- Email is trimmed and lowercased; password must be non-empty.
- Comparison uses bcrypt against the stored hash.
- Invalid credentials return `401` with “Invalid email or password.” (no user
  enumeration).
- Success returns `200` with `{ id, name, email }` and sets the session cookie.
- The client redirects to `/dashboard` and refreshes server data.

**Acceptance criteria**

- [x] Correct credentials start a session.
- [x] Wrong password and unknown email produce the same generic error.
- [x] Signed-in users visiting `/login` are redirected to `/dashboard`.

### FR-AUTH-03 — Logout

- `POST /api/auth/logout` clears the `session` cookie by setting `maxAge: 0`.
- Returns `{ "ok": true }`.
- The client redirects to `/login` and refreshes data.

**Acceptance criteria**

- [x] After logout, `/api/auth/me` returns `401`.
- [x] `/dashboard` redirects to `/login`.

### FR-AUTH-04 — Session lifecycle

- Cookie name: `session`.
- Token: JWT, HS256, subject = user ID, issued at, expires in 7 days.
- Cookie flags: `httpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when
  `NODE_ENV=production`, `Max-Age=604800`.
- `JWT_SECRET` must be at least 32 characters; signing/verification fails fast
  otherwise.
- Invalid or expired tokens are treated as no session.
- The session cookie cannot be read by browser JavaScript.

**Acceptance criteria**

- [x] Session survives page reloads and server restarts.
- [x] Tampered/expired tokens are rejected.
- [x] Missing `JWT_SECRET` produces an explicit server error.

### FR-AUTH-05 — Route protection

- Protected pages check `getCurrentUser()` server-side before rendering.
- Private API handlers return `401` before touching user data.
- Auth pages redirect signed-in users away.

### FR-AUTH-06 — Current user API

- `GET /api/auth/me` returns
  `{ user: { id, name, email, createdAt } }` or `401`.
- Never returns the password hash.

---

## 7. Functional requirements — Accounts

### FR-ACC-01 — List accounts

- The dashboard loads all accounts owned by the current user, oldest first.
- Each card shows the account type badge, name, type label, currency, and
  current balance.
- Negative balances are displayed in red.
- Amounts are formatted with `Intl.NumberFormat("en-US")` and two decimals.

### FR-ACC-02 — Create account

The “Add account” dialog collects:

| Field | Rules |
| --- | --- |
| Name | Required, trimmed, 1–40 characters, unique per user |
| Type | `CASH`, `BANK`, `CREDIT_CARD`, `SAVINGS`, `WALLET`, `INVESTMENT`, `OTHER` |
| Currency | `USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `JPY` |
| Starting balance | Number from −1,000,000,000 to 1,000,000,000; stored to 2 decimals; defaults to 0 |

- Negative starting balances are allowed for credit card debt/overdrafts.
- Balance is rounded to two decimals server-side before storage.
- Duplicate names for the same user return `409` with “You already have an
  account with this name.”
- Success returns `201` and the dashboard refreshes.
- The dialog supports backdrop click and `Escape` to close (disabled while
  submitting), locks body scroll, and autofocuses the name field.

**Acceptance criteria**

- [x] Creating an account adds it to the grid immediately after refresh.
- [x] Type and currency are persisted and displayed.
- [x] Duplicate name is rejected per user, not globally.
- [x] Invalid type/currency/balance returns `400`.
- [x] Empty state invites the first account.

### FR-ACC-03 — Delete account

- A trash action appears on each account card (always visible on touch, on
  hover/focus on desktop).
- Confirmation warns that the account's transactions will also be deleted.
- `DELETE /api/accounts/:id` deletes only if the account belongs to the user.
- Returns `404` for missing/foreign accounts and `401` when unauthenticated.
- Transactions are removed via `onDelete: Cascade`.
- Deleting an account does not adjust any other account.

**Acceptance criteria**

- [x] Owned account is deleted and disappears after refresh.
- [x] Another user's account cannot be deleted.
- [x] Cascaded transactions are gone.

### FR-ACC-04 — Balance semantics

- `Account.balance` is the **current** balance, not a historical starting value.
- It is initialized with the starting balance provided at creation.
- Income increases it; expenses decrease it.
- Every change happens atomically with its transaction record.
- Direct database edits bypass these guarantees.

---

## 8. Functional requirements — Transactions

### FR-TXN-01 — Create transaction

The “Add transaction” dialog collects:

| Field | Rules |
| --- | --- |
| Type | `EXPENSE` (default) or `INCOME` |
| Amount | Required, 0.01–1,000,000,000, positive only; stored to 2 decimals |
| Account | Required; must belong to the current user |
| Category | Required, trimmed, 1–40 characters; free text with suggestions |
| Date | Required, `YYYY-MM-DD`; stored as UTC date |
| Description | Optional, ≤120 characters; blank becomes `null` |

- The account selector shows each account's name and currency.
- The dialog indicates which currency the amount will be recorded in.
- Category suggestions: Food & dining, Groceries, Transport, Housing,
  Utilities, Shopping, Health, Entertainment, Travel, Education, Salary,
  Freelance, Investments, Gifts, Other.
- Expenses are shown in rose with a minus sign; income in emerald with a plus.
- Success returns `201` and the dashboard refreshes.

**Acceptance criteria**

- [x] Expense and income can both be recorded.
- [x] Adding is disabled when the user has no accounts.
- [x] Date defaults to today.
- [x] Invalid amounts, categories, or dates produce readable errors.
- [x] Amount is rounded to two decimals.

### FR-TXN-02 — Ownership and validation

- The target account must exist and belong to the user; otherwise `404`
  “Choose one of your own accounts.”
- Validation failures return `400` with the first message.
- Unauthenticated requests return `401`.
- Amounts must be positive; the type carries the sign, so the API never accepts
  negative amounts.

### FR-TXN-03 — Atomic balance sync

On create, within one database transaction:

1. Insert the transaction.
2. `EXPENSE` → decrement the account balance by the amount.
3. `INCOME` → increment the account balance by the amount.

If either step fails, neither is committed. Concurrent writes use SQL
increment/decrement, avoiding lost updates.

**Acceptance criteria**

- [x] Expense of 10.00 reduced the account from 142.60 to 132.60.
- [x] Income of 50.00 raised it to 182.60.
- [x] No partial writes were observed.

### FR-TXN-04 — List transactions

- `GET /api/transactions` returns the user's transactions, newest first by
  `date` then `createdAt`.
- Default limit 50; query `?limit=` is clamped to 1–100.
- Each record includes its account's `id`, `name`, and `currency`.
- `amount` is serialized as a decimal string for precision.
- The dashboard shows the latest 8 and indicates when more exist.

### FR-TXN-05 — Delete transaction

- Confirmation is required in the UI.
- `DELETE /api/transactions/:id` verifies ownership.
- Within one database transaction: delete the row and reverse its balance
  effect (expense → increment, income → decrement).
- Returns `{ "ok": true }`, `404` when missing/foreign, `401` when
  unauthenticated, `500` on failure.

**Acceptance criteria**

- [x] Deleting an expense restores the account balance.
- [x] Deleting income subtracts it back out.
- [x] Another user's transaction cannot be deleted.
- [x] Dashboard count and lists update after refresh.

### FR-TXN-06 — Dashboard transaction metrics

- **Total balance**: sum of all account balances. If accounts use different
  currencies, shows `—`; otherwise formats in the first account's currency.
  With no accounts, shows zero in the fallback currency.
- **This month**: sum of `EXPENSE` transactions dated on/after the first day of
  the current UTC month. Mixed currencies show `—`. The hint shows the number
  of expenses.
- **Transactions**: all-time transaction count.
- **Recent activity**: latest 8 transactions with category, optional note,
  account name, date, signed amount, and delete action.

### FR-TXN-07 — Empty states

- No accounts: accounts panel invites the first account; transaction creation is
  disabled.
- No transactions: activity panel explains how to add the first one.
- Empty states disappear automatically after data is added.

---

## 9. Functional requirements — Platform

### FR-OPS-01 — Health check

- `GET /api/health` runs `SELECT 1` through Prisma.
- Healthy: `200 { "status": "ok" }`.
- Database unreachable: `503 { "status": "error", "message": "Database unavailable." }`.
- Used by the Docker Compose app healthcheck.

### FR-OPS-02 — Migrations

- Prisma migrations are committed under `prisma/migrations`.
- Docker Compose runs a dedicated `migrate` service before the app starts.
- The app starts only after migrations complete successfully.
- Seed data is optional and runs from the host.

### FR-OPS-03 — 404 handling

- Unknown routes render a styled “This page wandered off” page with a link back
  to safety.

---

## 10. User flows

### 10.1 Registration and first transaction

```mermaid
flowchart TD
  A["Open app"] --> B{"Signed in?"}
  B -- No --> C["/login or /register"]
  C --> D["Submit registration"]
  D --> E{"Valid?"}
  E -- No --> C
  E -- Yes --> F["Session cookie set"]
  F --> G["Dashboard"]
  G --> H{"Has account?"}
  H -- No --> I["Add account dialog"]
  I --> G
  H -- Yes --> J["Add transaction dialog"]
  J --> K["Insert transaction + update balance"]
  K --> G
  B -- Yes --> G
```

### 10.2 Logout

```mermaid
flowchart LR
  A["Dashboard"] --> B["Click sign out"]
  B --> C["POST /api/auth/logout"]
  C --> D["Cookie cleared"]
  D --> E["Redirect /login"]
```

---

## 11. Business rules

| ID | Rule |
| --- | --- |
| BR-01 | A user's email is unique and stored lowercase. |
| BR-02 | Passwords are hashed with bcrypt (cost 12); plaintext is never stored. |
| BR-03 | A session lasts 7 days and is signed with HS256. |
| BR-04 | Account names are unique per user. |
| BR-05 | Account balances are `Decimal(14,2)` and may be negative. |
| BR-06 | Transaction amounts are positive; type determines direction. |
| BR-07 | Every balance mutation is atomic with its transaction row. |
| BR-08 | Deleting a transaction reverses its balance effect. |
| BR-09 | Deleting an account cascades to its transactions. |
| BR-10 | Users can only read or modify their own rows. |
| BR-11 | Money totals are never converted across currencies; mixed totals show `—`. |
| BR-12 | Dates are stored as calendar dates at UTC midnight and displayed in UTC. |
| BR-13 | The current month starts at 00:00 UTC on day 1. |
| BR-14 | Seed transactions are inserted only when none of the fixed demo IDs exist. |

---

## 12. API specification

All JSON APIs use `Content-Type: application/json`. Errors have the shape:

```json
{ "error": "Human-readable message." }
```

Only the first validation issue is returned.

### 12.1 Authentication

#### `POST /api/auth/register`

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "correct-horse-battery"
}
```

`201 Created`

```json
{
  "user": {
    "id": "cmx...",
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "createdAt": "2026-12-12T12:00:00.000Z"
  }
}
```

Also sets the `session` cookie. Errors: `400`, `409`, `500`.

#### `POST /api/auth/login`

```json
{ "email": "ada@example.com", "password": "correct-horse-battery" }
```

`200 OK` → `{ "user": { "id", "name", "email" } }` + cookie.
Errors: `400`, `401`, `500`.

#### `POST /api/auth/logout`

`200 OK` → `{ "ok": true }` and clears the cookie.

#### `GET /api/auth/me`

`200 OK` → `{ "user": { "id", "name", "email", "createdAt" } }`.
`401` when not authenticated.

### 12.2 Accounts

#### `GET /api/accounts`

```json
{
  "accounts": [
    {
      "id": "cmx...",
      "name": "Everyday Checking",
      "type": "BANK",
      "currency": "USD",
      "balance": "2450",
      "createdAt": "2026-12-12T12:00:00.000Z"
    }
  ]
}
```

#### `POST /api/accounts`

```json
{
  "name": "Travel Savings",
  "type": "SAVINGS",
  "currency": "EUR",
  "balance": 1234.56
}
```

`201 Created` → `{ "account": { ...balance: "1234.56" } }`.
Errors: `400`, `401`, `409`, `500`.

#### `DELETE /api/accounts/:id`

`200 OK` → `{ "ok": true }`.
Errors: `401`, `404`, `500`.

### 12.3 Transactions

#### `GET /api/transactions?limit=50`

```json
{
  "transactions": [
    {
      "id": "cmx...",
      "type": "EXPENSE",
      "amount": "84.32",
      "category": "Groceries",
      "description": "Weekly groceries",
      "date": "2026-12-08T00:00:00.000Z",
      "createdAt": "2026-12-12T12:00:00.000Z",
      "account": { "id": "cmx...", "name": "Everyday Checking", "currency": "USD" }
    }
  ]
}
```

#### `POST /api/transactions`

```json
{
  "accountId": "cmx...",
  "type": "EXPENSE",
  "amount": 42.5,
  "category": "Groceries",
  "description": "Weekly shop",
  "date": "2026-12-12"
}
```

`201 Created` → `{ "transaction": { ... } }`.
Errors: `400`, `401`, `404`, `500`.

#### `DELETE /api/transactions/:id`

`200 OK` → `{ "ok": true }`.
Errors: `401`, `404`, `500`.

### 12.4 Health

#### `GET /api/health`

`200 OK` → `{ "status": "ok" }`.
`503` → `{ "status": "error", "message": "Database unavailable." }`.

### 12.5 Status codes

| Code | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Created |
| 400 | Validation error or malformed JSON |
| 401 | Missing/invalid session |
| 404 | Not found or not owned by the user |
| 409 | Unique constraint (email or account name) |
| 500 | Unexpected server/database failure |
| 503 | Health check: database unavailable |

---

## 13. Data model

```mermaid
erDiagram
  User ||--o{ Account : owns
  User ||--o{ Transaction : records
  Account ||--o{ Transaction : contains

  User {
    string id PK
    string email UK
    string name
    string password
    datetime createdAt
    datetime updatedAt
  }

  Account {
    string id PK
    string userId FK
    string name
    enum type
    char currency
    decimal balance
    datetime createdAt
    datetime updatedAt
  }

  Transaction {
    string id PK
    string userId FK
    string accountId FK
    enum type
    decimal amount
    string category
    string description
    date date
    datetime createdAt
    datetime updatedAt
  }
```

### 13.1 Tables

**users**

| Column | Type | Constraints |
| --- | --- | --- |
| id | text | PK, cuid |
| email | text | unique, not null |
| name | text | not null |
| password | text | not null, bcrypt hash |
| createdAt | timestamp | default now |
| updatedAt | timestamp | auto-updated |

**accounts**

| Column | Type | Constraints |
| --- | --- | --- |
| id | text | PK, cuid |
| userId | text | FK → users.id, cascade delete |
| name | text | not null, unique with userId |
| type | `AccountType` | default `CASH` |
| currency | char(3) | default `USD` |
| balance | numeric(14,2) | default 0 |
| createdAt | timestamp | default now |
| updatedAt | timestamp | auto-updated |

Indexes: `(userId)`, unique `(userId, name)`.

**transactions**

| Column | Type | Constraints |
| --- | --- | --- |
| id | text | PK, cuid |
| userId | text | FK → users.id, cascade delete |
| accountId | text | FK → accounts.id, cascade delete |
| type | `TransactionType` | `INCOME` or `EXPENSE` |
| amount | numeric(14,2) | positive by application rule |
| category | text | not null |
| description | text | nullable |
| date | date | not null |
| createdAt | timestamp | default now |
| updatedAt | timestamp | auto-updated |

Indexes: `(userId, date)`, `(accountId)`.

### 13.2 Enumerations

- `AccountType`: `CASH`, `BANK`, `CREDIT_CARD`, `SAVINGS`, `WALLET`, `INVESTMENT`, `OTHER`
- `TransactionType`: `INCOME`, `EXPENSE`
- Currency (validated, not a DB enum): `USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `JPY`

---

## 14. Validation summary

| Scope | Field | Rule | Error behavior |
| --- | --- | --- | --- |
| Auth | name | 2–60 chars, trimmed | `400` |
| Auth | email | valid, ≤254, trimmed, lowercased | `400` |
| Auth | password (register) | 8–72 chars | `400` |
| Auth | password (login) | non-empty | `400` |
| Account | name | 1–40, trimmed, unique per user | `400` / `409` |
| Account | type | enum | `400` |
| Account | currency | enum | `400` |
| Account | balance | finite, ±1e9, 2-decimal storage | `400` |
| Transaction | accountId | non-empty, owned | `400` / `404` |
| Transaction | type | `INCOME` / `EXPENSE` | `400` |
| Transaction | amount | 0.01–1e9, 2-decimal storage | `400` |
| Transaction | category | 1–40, trimmed | `400` |
| Transaction | description | ≤120, optional | `400` |
| Transaction | date | `YYYY-MM-DD` | `400` |

Server-side checks are authoritative. Client-side checks improve UX only.

---

## 15. Security and privacy

| Control | Implementation |
| --- | --- |
| Password storage | bcrypt, cost 12 |
| Session transport | httpOnly, SameSite=Lax cookie; Secure in production |
| Session integrity | HS256 JWT with 32+ character secret |
| Authorization | Every query/write filtered by `userId`; foreign records return 404 |
| Injection | Prisma parameterizes queries; React escapes rendered text |
| Balance integrity | Prisma transactions + atomic increment/decrement |
| Secret management | `.env` gitignored; `.env.example` has placeholders only |
| Container | Runtime runs as non-root `nextjs` user |
| Data exposure | Password hashes never returned by APIs |
| CSRF | SameSite=Lax + JSON APIs; no dedicated token (see limitations) |

Threat notes:

- Login responses do not reveal whether an email exists.
- Registration does reveal existing emails via `409` (accepted trade-off).
- Logout clears the cookie but cannot revoke an already-copied JWT; there is no
  server-side session table.

---

## 16. Non-functional requirements

### 16.1 Usability and accessibility

- Dark, responsive UI; usable from 320 px upward.
- Every input has a visible label.
- Dialogs use `role="dialog"`, `aria-modal`, labelled titles, and close buttons.
- `Escape` and backdrop clicks close dialogs (except while submitting).
- Body scroll is locked while a dialog is open.
- Focus rings are visible; destructive actions have confirmations.
- Delete actions are visible on touch devices.
- Password fields can be shown/hidden.
- Submit buttons disable and show progress while pending.
- Gaps: no full focus trap in dialogs; no skip link.

### 16.2 Performance

- Dashboard performs four small queries per request (accounts, recent
  transactions, count, monthly expenses).
- Indexes support user-scoped account and transaction reads.
- API list is capped at 100; dashboard shows 8 recent items.
- No caching layer beyond per-request React `cache`.
- Suitable for small personal datasets; no pagination UI yet.

### 16.3 Reliability

- Health endpoint verifies the database.
- Compose healthchecks gate startup.
- Migrations run before the app.
- Failed multi-step writes roll back entirely.

### 16.4 Observability

- Unexpected failures are logged with `console.error` and a module tag.
- No structured logging, metrics, or tracing yet.

### 16.5 Localization and time

- UI copy is English.
- Formatting uses `en-US`.
- Dates are stored and displayed in UTC; the current month is UTC-based.
- No per-user timezone or locale preference yet.

### 16.6 Browser support

- Modern evergreen browsers with ES2020+, `Intl`, CSS `svh`, and backdrop blur.
- No Internet Explorer support.

---

## 17. Deployment and configuration

### 17.1 Docker services

| Service | Image / build | Purpose |
| --- | --- | --- |
| `db` | `postgres:17-alpine` | Persistent database, healthchecked |
| `migrate` | Dockerfile target `migrator` | Runs `prisma migrate deploy`, exits |
| `app` | Dockerfile target `runner` | Next.js standalone server, healthchecked |

- App port: `${APP_PORT:-3000}` → container `3000`.
- Database port: `${POSTGRES_PORT:-5432}` → container `5432`.
- Persistent volume: `db_data`.
- App waits for `db` healthy and `migrate` completed successfully.
- Runtime container runs as UID/GID 1001 (`nextjs`) and uses the standalone
  Next.js output.

### 17.2 Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Session signing key, ≥32 characters |
| `POSTGRES_DB` | No | Database name (default `expense_tracker`) |
| `POSTGRES_USER` | No | Database user (default `postgres`) |
| `POSTGRES_PASSWORD` | No | Database password (default `postgres`) |
| `POSTGRES_PORT` | No | Host database port (default `5432`) |
| `APP_PORT` | No | Host app port (default `3000`) |

`JWT_SECRET` is required by Compose interpolation; the stack refuses to start
without it.

### 17.3 Commands

```bash
# Full stack
docker compose up --build

# Local app development
docker compose up -d db
npm install
npx prisma migrate dev
npm run dev
```

### 17.4 Migrations

Committed migrations:

1. `20261207025907_init` — users
2. `20261207032359_add_accounts` — accounts + enum
3. `20261212130751_add_transactions` — transactions + enum

---

## 18. Seed data

`npm run db:seed` (requires a reachable database) creates:

- User: `demo@ledgerly.app` / `password123`
- Accounts:
  - Everyday Checking — BANK, USD, starting 2,450.00
  - Cash Wallet — CASH, USD, starting 180.00
- Five transactions dated relative to seed time:
  - Salary +3,200.00 (Checking)
  - Groceries −84.32 (Checking)
  - Utilities −76.20 (Checking)
  - Coffee −5.40 (Cash)
  - Movie tickets −32.00 (Cash)
- Resulting balances:
  - Everyday Checking: **5,489.48**
  - Cash Wallet: **142.60**

Idempotency:

- User and accounts are upserted.
- Existing account balances are preserved on re-seed.
- Seed transactions use fixed IDs and are created only when none of those IDs
  exist.

---

## 19. Known limitations / out of scope

| Area | Limitation |
| --- | --- |
| Editing | Transactions and accounts cannot be edited; delete and recreate |
| Transfers | No transfer type between accounts |
| Views | No dedicated transactions page, search, filters, or date ranges |
| Pagination | Dashboard shows 8; API caps at 100; no cursor/page UI |
| Currencies | No FX conversion; mixed-currency totals show `—` |
| Categories | Free text, no category table or management screen |
| Budgets | No budgets, charts, or reports |
| Auth | No password reset, email verification, 2FA, or session revocation |
| Abuse prevention | No rate limiting, lockout, or CAPTCHA |
| CSRF | Relies on SameSite=Lax; no explicit CSRF tokens |
| Enumeration | Registration reveals whether an email is registered |
| Deletion | Hard deletes only; no soft delete, archive, or audit trail |
| Time | UTC only; no user timezone/locale settings |
| Integrity | Balances depend on the app; direct SQL edits can desynchronize them |
| Testing | No automated test suite yet; manual verification only |
| Observability | Console logs only; no metrics/tracing |

---

## 20. Roadmap

| Milestone | Scope |
| --- | --- |
| 4 | Edit transactions, transfers between accounts, dedicated transactions page with filters |
| 5 | Category entity, budgets, monthly charts and reports |
| 6 | Password reset, email verification, rate limiting, automated tests |
| 7 | Multi-currency conversion, recurring transactions, CSV export, audit log |

---

## 21. Acceptance checklist

### Authentication

- [ ] Register with valid data → dashboard, session cookie present.
- [ ] Register duplicate email → `409`.
- [ ] Register weak/short password → `400`.
- [ ] Login valid → dashboard.
- [ ] Login invalid → generic `401`.
- [ ] Visit `/dashboard` anonymously → redirect to `/login`.
- [ ] Visit `/login` while signed in → redirect to `/dashboard`.
- [ ] Logout → cookie cleared, dashboard redirects.
- [ ] Tampered cookie → treated as signed out.

### Accounts

- [ ] Add account with each type and currency.
- [ ] Add account with negative balance → stored and shown in red.
- [ ] Duplicate name for same user → `409`.
- [ ] Same name for different users → allowed.
- [ ] Delete account → removed, owned transactions removed.
- [ ] Cannot delete another user's account → `404`.
- [ ] Empty state appears for new users.

### Transactions

- [ ] Add expense → balance decreases, activity shows rose negative amount.
- [ ] Add income → balance increases, activity shows emerald positive amount.
- [ ] Amount > account balance → allowed (negative balance).
- [ ] Delete expense → balance restored.
- [ ] Delete income → balance restored downward.
- [ ] Transaction on another user's account → `404`.
- [ ] Amount 0 or negative → `400`.
- [ ] Missing category or invalid date → `400`.
- [ ] Dashboard shows latest 8 and “Showing the latest…” when more exist.
- [ ] Monthly stat counts only current UTC month's expenses.
- [ ] Mixed-currency account totals show `—`.

### Platform

- [ ] Fresh Docker stack applies all migrations and becomes healthy.
- [ ] `/api/health` returns `200` with database up and `503` with it down.
- [ ] Seed creates demo user, accounts, and five transactions.
- [ ] Seed can run twice without duplicating transactions.
- [ ] Unknown route renders the custom 404 page.

---

## 22. Glossary

| Term | Meaning |
| --- | --- |
| Account | A financial container (cash, bank, card, etc.) with a currency and balance |
| Transaction | A single income or expense recorded against an account |
| Current balance | Account balance after all applied transactions |
| Starting balance | Balance supplied when the account is created |
| FSD | Functional Specification Document |
| Mixed currencies | Accounts with more than one currency; totals are not converted |
