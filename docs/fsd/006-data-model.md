# FSD — Data Model

## 1. Purpose and scope

Defines the PostgreSQL schema used by authentication, accounts, transactions,
and per-user categories: tables, enums, constraints, indexes, and integrity
rules.

| Field | Value |
| --- | --- |
| Feature | Persistence model |
| Source | [`prisma/schema.prisma`](../../prisma/schema.prisma) |
| Related | [Authentication](./001-authentication.md) · [Accounts](./002-accounts.md) · [Transactions](./003-transactions.md) |
| Design | [SDD 006 — Persistence](../sdd/006-persistence.md) |

---

## 2. Entity relationship diagram

```mermaid
erDiagram
  User ||--o{ Account : owns
  User ||--o{ Transaction : records
  User ||--o{ Category : defines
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

  Category {
    string id PK
    string userId FK
    string name
    datetime createdAt
    datetime updatedAt
  }
```

Relationships:

- A user has many accounts.
- A user has many transactions.
- A user has many custom categories.
- An account has many transactions.
- Transactions carry both `userId` and `accountId`; both must belong to the
  same user (enforced by application logic).
- Transactions store a category name snapshot and do not reference the
  `categories` table; built-in categories are code constants.

---

## 3. Tables

### 3.1 `users`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | text | Primary key, cuid |
| `email` | text | Unique, not null, lowercase by app |
| `name` | text | Not null |
| `password` | text | Not null, bcrypt hash |
| `createdAt` | timestamp | Default now |
| `updatedAt` | timestamp | Auto-updated |

### 3.2 `accounts`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | text | Primary key, cuid |
| `userId` | text | FK → `users.id`, cascade delete |
| `name` | text | Not null |
| `type` | `AccountType` | Default `CASH` |
| `currency` | char(3) | Default `USD` |
| `balance` | numeric(14,2) | Default 0, may be negative |
| `createdAt` | timestamp | Default now |
| `updatedAt` | timestamp | Auto-updated |

Constraints and indexes:

- Unique `(userId, name)` — account names unique per user.
- Index `(userId)`.
- Cascade: deleting a user removes accounts.

### 3.3 `transactions`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | text | Primary key, cuid |
| `userId` | text | FK → `users.id`, cascade delete |
| `accountId` | text | FK → `accounts.id`, cascade delete |
| `type` | `TransactionType` | `INCOME` or `EXPENSE` |
| `amount` | numeric(14,2) | Positive by application rule |
| `category` | text | Not null |
| `description` | text | Nullable |
| `date` | date | Not null |
| `createdAt` | timestamp | Default now |
| `updatedAt` | timestamp | Auto-updated |

Indexes:

- `(userId, date)` — dashboard/recent queries.
- `(accountId)` — account-scoped lookups.

Cascade: deleting a user or account removes related transactions.

### 3.4 `categories`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | text | Primary key, cuid |
| `userId` | text | FK → `users.id`, cascade delete |
| `name` | text | Not null, trimmed, 1–40 chars |
| `createdAt` | timestamp | Default now |
| `updatedAt` | timestamp | Auto-updated |

Constraints and indexes:

- Unique `(userId, name)` — custom category names unique per user.
- Index `(userId)`.
- Cascade: deleting a user removes custom categories.
- Built-in category names are application constants and reserved; they are not
  stored in this table.

---

## 4. Enumerations

### `AccountType`

`CASH`, `BANK`, `CREDIT_CARD`, `SAVINGS`, `WALLET`, `INVESTMENT`, `OTHER`

### `TransactionType`

`INCOME`, `EXPENSE`

### Currency

Validated in the app, not a database enum:

`USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `JPY`

Stored as `char(3)`.

---

## 5. Integrity rules

| Rule | Enforced by |
| --- | --- |
| Email unique | Database unique constraint + API `409` |
| Account name unique per user | Database unique `(userId, name)` + API `409` |
| Category name unique per user | Database unique `(userId, name)` + API `409` |
| Built-in category names reserved | Application check before insert |
| Transaction category is a snapshot | No foreign key; name stored on transaction |
| Passwords hashed | Application (bcrypt, cost 12) |
| Rows scoped to owner | Application queries filter on `userId` |
| Account/transaction ownership matches | Application checks account before insert |
| Balance changes atomic | Prisma transaction |
| Deleting account removes transactions | Database `onDelete: Cascade` |
| Deleting transaction reverses balance | Application + Prisma transaction |
| Decimal precision | PostgreSQL `numeric(14,2)` |

### 5.1 Balance invariant

For every account:

```
current balance = starting balance
                + Σ income amounts
                - Σ expense amounts
```

The app maintains this incrementally. Direct SQL changes (including deleting
transactions without reversing balances) can break the invariant; there is no
reconciliation job.

### 5.2 Serialization

- Prisma `Decimal` is serialized to string in API responses.
- Prisma `Date`/`DateTime` values are serialized as ISO strings.
- Transaction `date` is stored as a calendar date at UTC midnight.

---

## 6. Data lifecycle

| Action | Effect |
| --- | --- |
| Register | Insert user |
| Add account | Insert account with starting balance |
| Add transaction | Insert transaction + adjust account balance |
| Add category | Insert custom category for the user |
| Delete transaction | Delete transaction + reverse balance effect |
| Delete account | Delete account + cascade its transactions |
| Delete user | Not exposed by UI; would cascade accounts/transactions/categories |

No soft deletes, archives, or audit history exist.
