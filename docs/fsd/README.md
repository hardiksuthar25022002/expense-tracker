# Ledgerly — FSD Index & System Overview

## 1. Document control

| Field | Value |
| --- | --- |
| Product | Ledgerly — personal expense tracker |
| Document | Feature-wise Functional Specification |
| Version | 1.3 |
| Date | December 13, 2026 |
| Status | Implemented — milestones 1–3 |
| Design | [Feature-wise SDD](../sdd/README.md) |
| Process | [FSD → SDD → code → tests → commit & push](../PROCESS.md) |
| Supersedes | `docs/FSD.md` v1.0 (single-document FSD) |

The FSD is split by feature so product, engineering, and QA can work from a
focused document. Shared concepts (roles, routes, business rules, NFRs) live on
this page; cross-cutting reference material lives in the linked documents.
Feature documents are numbered **001–007** in reading order.

### 1.1 Document map

| Document | Scope |
| --- | --- |
| [Authentication](./001-authentication.md) | Registration, login, logout, sessions, route protection |
| [Accounts](./002-accounts.md) | Financial accounts, types, currencies, balances, deletion |
| [Transactions](./003-transactions.md) | Income/expense entry, categories, validation, balance synchronization, deletion |
| [Dashboard](./004-dashboard.md) | Summary metrics, recent activity, account cards, empty states |
| [Platform & Operations](./005-platform.md) | Health check, migrations, 404, Docker, environment, seed data |
| [Data Model](./006-data-model.md) | ERD, tables, enums, constraints, indexes |
| [Security & Privacy](./007-security.md) | Session security, authorization, threat notes, gaps |

Design counterparts live in the [SDD index](../sdd/README.md). Root docs:
[Documentation index](../README.md) · [Project README](../../README.md) ·
[Engineering process](../PROCESS.md).

---

## 2. Product overview

Ledgerly is a private, responsive personal finance tracker. A user registers,
adds the financial accounts they spend from, and records income and expenses.
Account balances update automatically with every transaction.

### 2.1 Goals

- One calm place to see balances and recent spending.
- A consistent ledger: a transaction and its balance change commit together or
  not at all.
- Minimal setup — add an account and start recording.
- Deployable as a single Docker Compose stack.

### 2.2 In scope

1. Email/password registration and login with cookie sessions.
2. Logout and server-side protection of private pages and APIs.
3. Multiple accounts per user with type, currency, and balance.
4. Income and expense transactions linked to an account, with built-in and
   per-user custom categories.
5. Automatic balance updates on transaction create/delete.
6. Dashboard metrics, account cards, and recent activity.
7. Demo seed data.
8. PostgreSQL persistence, Prisma migrations, Dockerized runtime.

### 2.3 Out of scope

Editing records, transfers, budgets, charts, recurring transactions, password
reset, email verification, 2FA, rate limiting, and auditing. See
[section 7](#7-known-limitations) for current limitations, including the test
backfill.

### 2.4 Personas

| Persona | Description | Needs |
| --- | --- | --- |
| Individual user | Tracks personal spending | Quick entry, current balances, recent history |
| Demo user | Reviewer exploring the app | Ready-made accounts and transactions |

There is no administrator role. Users can only access their own data.

---

## 3. Architecture

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 App Router (React 19, Server Components) |
| Language | TypeScript (strict) |
| Database | PostgreSQL 17 |
| ORM | Prisma 6 (`prisma-client-js`) |
| Auth | `bcryptjs` hashing, `jose` HS256 JWT |
| Validation | Zod 4 |
| Styling | Tailwind CSS v4 |
| Runtime | Node.js 24 standalone server in Docker |

```mermaid
flowchart LR
  Browser["Browser"] -->|"HTTP(S)"| App["Next.js app\n(App Router + API routes)"]
  App -->|"Prisma"| DB[("PostgreSQL 17")]
  Migrate["migrate service\n(prisma migrate deploy)"] --> DB
  Health["Docker healthcheck"] -->|"GET /api/health"| App
```

### 3.1 Design notes

- The dashboard is a Server Component that queries the database per request.
- Interactive UI (auth forms, dialogs, delete buttons) uses Client Components
  calling JSON APIs.
- Sessions are stateless JWTs in an httpOnly cookie. `getCurrentUser()` resolves
  the user from the database and is wrapped in React `cache` per request.
- Balance mutations run inside a Prisma transaction.
- Built-in categories are code constants; custom categories are per-user rows.
- The app is stateless; PostgreSQL is the only persistent store.

---

## 4. Roles and access model

| Actor | Access |
| --- | --- |
| Anonymous visitor | `/login`, `/register`, `/api/auth/*`, `/api/health` |
| Authenticated user | `/dashboard`, `/api/accounts*`, `/api/transactions*`, `/api/categories` |
| Other users' data | Never accessible; all queries filtered by `userId` |

Rules:

- `/` redirects to `/dashboard` when signed in, otherwise `/login`.
- `/login` and `/register` redirect signed-in users to `/dashboard`.
- `/dashboard` redirects anonymous users to `/login`.
- Private APIs return `401` without a valid session.
- Foreign account/transaction IDs return `404`, not `403`, to avoid leaking
  existence.

---

## 5. Routes and pages

| Route | Access | Behavior |
| --- | --- | --- |
| `/` | Public | Session-based redirect |
| `/login` | Public | Sign in; redirects if signed in |
| `/register` | Public | Register; redirects if signed in |
| `/dashboard` | Private | Overview page |
| `/api/auth/register` | Public | Create user + session |
| `/api/auth/login` | Public | Authenticate + session |
| `/api/auth/logout` | Public | Clear session cookie |
| `/api/auth/me` | Private | Current user |
| `/api/accounts` | Private | List / create accounts |
| `/api/accounts/:id` | Private | Delete owned account |
| `/api/transactions` | Private | List / create transactions |
| `/api/transactions/:id` | Private | Delete owned transaction |
| `/api/categories` | Private | List merged categories / add a custom category |
| `/api/health` | Public | Database health probe |
| unknown | Public | Custom 404 page |

---

## 6. Shared conventions and business rules

### 6.1 API conventions

- JSON request/response; `Content-Type: application/json`.
- Error body: `{ "error": "Human-readable message." }`.
- Only the first Zod validation issue is returned.
- Decimal money values are serialized as strings in API responses.
- Dates are ISO strings in responses; transaction input uses `YYYY-MM-DD`.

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

### 6.2 Business rules

| ID | Rule |
| --- | --- |
| BR-01 | A user's email is unique and stored lowercase. |
| BR-02 | Passwords are bcrypt-hashed (cost 12); plaintext is never stored. |
| BR-03 | Sessions last 7 days and are signed with HS256. |
| BR-04 | Account names are unique per user. |
| BR-05 | Account balances are `Decimal(14,2)` and may be negative. |
| BR-06 | Transaction amounts are positive; type determines direction. |
| BR-07 | Every balance mutation is atomic with its transaction row. |
| BR-08 | Deleting a transaction reverses its balance effect. |
| BR-09 | Deleting an account cascades to its transactions. |
| BR-10 | Users can only read or modify their own rows. |
| BR-11 | Money totals are never converted across currencies; mixed totals show `—`. |
| BR-12 | Dates are stored at UTC midnight and displayed in UTC. |
| BR-13 | Category names are unique per user; built-in names are reserved. |
| BR-14 | Transactions store the category name as a snapshot, not a foreign key. |
| BR-13 | The current month starts at 00:00 UTC on day 1. |
| BR-14 | Seed transactions insert only when none of the fixed demo IDs exist. |

---

## 7. Known limitations

| Area | Limitation |
| --- | --- |
| Editing | Accounts and transactions cannot be edited; delete and recreate |
| Transfers | No transfer type between accounts |
| Views | No dedicated transactions page, search, filters, or date ranges |
| Pagination | Dashboard shows 8; API caps at 100; no paging UI |
| Currencies | No FX conversion; mixed-currency totals show `—` |
| Categories | Custom categories can be added; no rename/delete or management screen |
| Budgets | No budgets, charts, or reports |
| Auth | No password reset, email verification, 2FA, or session revocation |
| Abuse prevention | No rate limiting, lockout, or CAPTCHA |
| CSRF | Relies on SameSite=Lax; no explicit CSRF tokens |
| Enumeration | Registration reveals whether an email is registered |
| Deletion | Hard deletes only; no soft delete, archive, or audit trail |
| Time | UTC only; no user timezone/locale settings |
| Integrity | Balances depend on the app; direct SQL edits can desynchronize them |
| Testing | Vitest unit/route tests exist; integration, E2E, and broader backfill are in progress |
| Observability | Console logs only; no metrics/tracing |

---

## 8. Non-functional requirements

### 8.1 Usability and accessibility

- Dark responsive UI usable from 320 px upward.
- Visible labels, `role="dialog"` with `aria-modal` and labelled titles.
- `Escape` and backdrop clicks close dialogs (except while submitting).
- Body scroll locked while dialogs are open.
- Visible focus rings; destructive actions confirmed.
- Delete actions visible on touch devices.
- Password show/hide; pending buttons disabled with progress indicators.
- Gaps: no full focus trap; no skip link.

### 8.2 Performance

- Dashboard issues four small user-scoped queries per request.
- Indexes cover account and transaction reads.
- API list capped at 100; dashboard shows 8 recent items.
- No shared cache beyond per-request React cache.
- No pagination UI yet.

### 8.3 Reliability

- Health endpoint verifies the database.
- Compose healthchecks gate startup; migrations run before the app.
- Multi-step writes roll back on failure.

### 8.4 Observability and localization

- Failures logged with `console.error` and a module tag; no metrics/tracing.
- UI copy is English; formatting is `en-US`; dates are UTC.
- Modern evergreen browsers only (ES2020+, `Intl`, CSS `svh`).

---

## 9. Roadmap

| Milestone | Scope |
| --- | --- |
| 4 | Edit transactions, transfers, dedicated transactions page with filters |
| 5 | Category entity, budgets, monthly charts and reports |
| 6 | Password reset, email verification, rate limiting, automated test backfill |
| 7 | Multi-currency conversion, recurring transactions, CSV export, audit log |

---

## 10. Glossary

| Term | Meaning |
| --- | --- |
| Account | A financial container (cash, bank, card, etc.) with a currency and balance |
| Transaction | A single income or expense recorded against an account |
| Category | A label for a transaction; built-ins plus user-defined custom names |
| Current balance | Account balance after all applied transactions |
| Starting balance | Balance supplied when the account is created |
| FSD | Functional Specification Document |
| Mixed currencies | Accounts with more than one currency; totals are not converted |
