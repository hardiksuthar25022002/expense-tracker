# SDD 003 — Transactions

## 1. Scope and references

Implements [FSD 003](../fsd/003-transactions.md), requirements
`FR-TXN-01` … `FR-TXN-05`.

| Concern | Decision |
| --- | --- |
| Amount | `numeric(14,2)`, positive, rounded to 2 decimals |
| Direction | `TransactionType`: `INCOME` or `EXPENSE` |
| Ownership | Filter by both `userId` and account ownership |
| Balance update | Prisma `$transaction`: insert + atomic increment/decrement |
| Delete | Prisma `$transaction`: delete + reverse balance |
| Dates | `@db.Date`, input `YYYY-MM-DD`, UTC midnight |
| Categories | Free text with client-side suggestions |

---

## 2. Components

| File | Responsibility |
| --- | --- |
| `prisma/schema.prisma` | `Transaction` model, enum, relations, indexes |
| `src/lib/transactions.ts` | Type constants, categories, date formatting |
| `src/lib/validation.ts` | `transactionSchema` |
| `src/app/api/transactions/route.ts` | `GET` list, `POST` create |
| `src/app/api/transactions/[id]/route.ts` | `DELETE` owned transaction |
| `src/components/add-transaction-dialog.tsx` | Entry form, type toggle, account select |
| `src/components/delete-transaction-button.tsx` | Confirmation + DELETE |
| `src/app/dashboard/page.tsx` | Recent activity list and metrics |

---

## 3. Data access

### 3.1 List

```ts
prisma.transaction.findMany({
  where: { userId },
  orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  take: limit, // default 50, clamped 1..100
  select: { ..., account: { select: { id, name, currency } } },
});
```

### 3.2 Create

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as POST /api/transactions
  participant DB as PostgreSQL
  B->>A: accountId, type, amount, category, date
  A->>A: auth + Zod
  A->>DB: findFirst(account, { id, userId })
  DB-->>A: account or null
  alt account missing
    A-->>B: 404
  else owned
    A->>DB: BEGIN
    A->>DB: INSERT transaction
    A->>DB: UPDATE account balance ± amount
    A->>DB: COMMIT
    A-->>B: 201 { transaction }
  end
```

Implementation:

- Ownership is verified before the write with
  `account.findFirst({ where: { id: accountId, userId } })`.
- The write uses `prisma.$transaction([create, update])` so both commit or
  neither.
- Expense uses `{ decrement: normalizedAmount }`; income uses
  `{ increment: normalizedAmount }`.
- Amount normalization: `(Math.round(amount * 100) / 100).toFixed(2)`.
- Date: `new Date(`${date}T00:00:00.000Z`)`.

### 3.3 Delete

1. Authenticate.
2. `findFirst({ where: { id, userId } })` selecting `accountId`, `type`,
   `amount`.
3. Missing → `404`.
4. `$transaction([delete transaction, update account])`:
   - Expense → `increment` (reverse the subtraction).
   - Income → `decrement` (reverse the addition).
5. Prisma `P2025` mapped to `404`.
6. Return `{ ok: true }`.

### 3.4 Concurrency

Balance changes use SQL increments/decrements rather than read-modify-write, so
two concurrent transactions cannot overwrite each other. The row lock is held
for the duration of the database transaction.

---

## 4. Validation

`transactionSchema`:

| Field | Rule |
| --- | --- |
| accountId | non-empty string |
| type | `INCOME` / `EXPENSE` |
| amount | coerce number, finite, ≥0.01, ≤1,000,000,000 |
| category | trim, 1–40 |
| description | trim, ≤120, optional → `undefined` when blank |
| date | regex `^\d{4}-\d{2}-\d{2}$` |

Ownership is a separate server check (`404`). JSON parse failure → `400`.

---

## 5. UI design

### Add dialog

- State: open, pending, error, type (`EXPENSE` default), accountId.
- Type toggle uses two buttons with `aria-pressed` and a hidden input for the
  submitted value.
- Account select is controlled; the currency hint updates from the selected
  account.
- Category input uses a `<datalist>` sourced from
  `TRANSACTION_CATEGORIES`.
- Date defaults to today (`toISOString().slice(0, 10)`).
- Amount is a number input (`step=0.01`, `min=0.01`).
- Client pre-checks amount > 0, category non-empty, date present.
- On success: close + `router.refresh()`.
- Adding is disabled when the account list is empty.
- Dialog supports Escape/backdrop close, focus on amount, scroll lock.

### Activity rows

- Direction icon and color derive from `type`.
- Amount prefix `−` for expense, `+` for income.
- Category is the title; note · account · date is the subtitle.
- Delete action confirms and refreshes.
- Rows are truncated with `min-w-0`/`truncate` to handle long notes.

---

## 6. Time and money handling

- Transaction `date` is a calendar date, not a timestamp; UTC is used
  consistently for storage, display, and monthly aggregation.
- The current month starts at `Date.UTC(year, month, 1)`.
- Amounts are never converted across currencies.
- API responses serialize `Decimal` as strings; the UI formats with the
  account's currency.
- Two-decimal rounding is performed before persistence.

---

## 7. Testing plan

### Unit

- `transactionSchema`: amount boundaries (0, 0.001, 0.01, 1e9), category,
  description normalization, date format, enum errors.
- Date helpers: UTC storage/formatting.
- Amount normalization/rounding.

### Integration (API + test database)

- Create expense: transaction row + balance decreased by exact amount.
- Create income: balance increased.
- Fractional amount (e.g. 0.1 + 0.2 cases) stored as `0.30`.
- Ownership: another user's account → 404; no partial writes.
- Invalid amount/category/date/type → 400.
- Delete owned expense/income → reversal exact.
- Delete foreign/missing → 404; unauthenticated → 401.
- Atomicity: forced failure after insert leaves no transaction or balance
  change.
- Concurrent creates: final balance equals initial + Σ effects.
- Account deletion cascades transactions.

### E2E

- Add expense and income through the dialog; verify cards and activity.
- Delete a transaction; verify balance and count.
- Verify add is disabled with no accounts.

### Current status

Manual verification only; automated coverage is a process backlog item.

---

## 8. Traceability

| Requirement | Implementation | Planned tests |
| --- | --- | --- |
| FR-TXN-01 create | `transactions/route.ts`, dialog, schema | unit + integration + E2E |
| FR-TXN-02 ownership | route handler account lookup | integration |
| FR-TXN-03 balance sync | `$transaction`, increment/decrement | integration + concurrency |
| FR-TXN-04 list | GET handler, dashboard activity | integration |
| FR-TXN-05 delete | `[id]/route.ts`, delete button | integration + E2E |

## 9. Risks and future work

- No edit/update, transfers, or reversal/refund concept.
- No category FK; free-text values can fragment reporting.
- No idempotency key for retried POSTs.
- UTC-only dates.
- No pagination or filtering.
- API list capped at 100; dashboard shows 8.
