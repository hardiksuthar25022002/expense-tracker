# FSD — Transactions

## 1. Purpose and scope

Covers recording income and expenses against an account, listing recent
transactions, deleting transactions, and synchronizing account balances.
Dashboard metrics and activity presentation are documented in the
[dashboard FSD](./004-dashboard.md).

| Field | Value |
| --- | --- |
| Feature | Transactions |
| Requirements | FR-TXN-01 … FR-TXN-06 |
| Related | [Accounts](./002-accounts.md) · [Dashboard](./004-dashboard.md) · [Data Model](./006-data-model.md) |
| Design | [SDD 003 — Transactions](../sdd/003-transactions.md) |

---

## 2. Functional requirements

### FR-TXN-01 — Create transaction

The “Add transaction” dialog collects:

| Field | Rules |
| --- | --- |
| Type | `EXPENSE` (default) or `INCOME` |
| Amount | Required, 0.01–1,000,000,000, positive only; two-decimal storage |
| Account | Required; must belong to the current user |
| Category | Required, trimmed, 1–40 characters; selected from the user's category list; defaults to `Other` |
| Date | Required, `YYYY-MM-DD`; stored as a UTC calendar date |
| Description | Optional, ≤120 characters; blank becomes `null` |

Behavior:

- The account selector shows name and currency.
- The dialog indicates the currency the amount will be recorded in.
- Built-in categories: Food & dining, Groceries, Transport, Housing, Utilities,
  Shopping, Health, Entertainment, Travel, Education, Salary, Freelance,
  Investments, Gifts, Other.
- The category select combines built-in categories with the user's persisted
  custom categories and defaults to **Other**.
- A **+ Add category** action opens an inline input; a successful add persists
  the category and selects it immediately.
- Date defaults to today.
- Expenses render in rose with a minus sign; income in emerald with a plus.
- Success returns `201`; the dashboard refreshes.
- Adding is disabled when the user has no accounts.

**Acceptance criteria**

- [x] Expense and income can both be recorded.
- [x] Adding is disabled without accounts.
- [x] Date defaults to today.
- [x] Invalid amount/category/date produce readable errors.
- [x] Amount is rounded to two decimals.
- [x] Category defaults to Other.
- [x] A custom category can be added inline and is selected immediately.

### FR-TXN-02 — Ownership and validation

- The target account must exist and belong to the user; otherwise `404`
  “Choose one of your own accounts.”
- Validation failures return `400` with the first message.
- Unauthenticated requests return `401`.
- Amounts must be positive; type carries the sign.
- Invalid JSON body returns `400`.

### FR-TXN-03 — Atomic balance synchronization

On create, within one database transaction:

1. Insert the transaction.
2. `EXPENSE` → decrement the account balance.
3. `INCOME` → increment the account balance.

If either step fails, neither commits. Concurrent writes use SQL
increment/decrement, preventing lost updates.

Example (verified):

| Step | Cash Wallet balance |
| --- | --- |
| Initial | 142.60 |
| Add expense 10.00 | 132.60 |
| Add income 50.00 | 182.60 |
| Delete both | 142.60 |

**Acceptance criteria**

- [x] Expense decreases the balance.
- [x] Income increases the balance.
- [x] Failed writes leave no partial state.
- [x] Concurrent balance changes do not overwrite each other.

### FR-TXN-04 — List transactions

- `GET /api/transactions` returns the user's transactions newest first by
  `date`, then `createdAt`.
- Default limit 50; `?limit=` is clamped to 1–100.
- Each record includes its account's `id`, `name`, and `currency`.
- `amount` is a decimal string for precision.
- The dashboard shows the latest 8 and indicates when more exist.

### FR-TXN-05 — Delete transaction

- UI confirmation required.
- `DELETE /api/transactions/:id` verifies ownership.
- Within one database transaction: delete the row and reverse the balance
  effect (expense → increment, income → decrement).
- Returns `{ "ok": true }`; `404` missing/foreign; `401` unauthenticated;
  `500` on failure.

**Acceptance criteria**

- [x] Deleting an expense restores the balance.
- [x] Deleting income subtracts it back out.
- [x] Another user's transaction cannot be deleted.
- [x] Dashboard lists and counts refresh.

### FR-TXN-06 — Category options and custom categories

- Built-in categories are available to every user and do not need seeding.
- A user may add custom categories; each is persisted per user and remains
  available in future transaction dialogs.
- Names are trimmed, 1–40 characters, and unique per user case-insensitively.
- Adding a name that already exists as a built-in or custom category returns
  `409` with a readable message.
- `GET /api/categories` returns built-in categories followed by the user's
  custom categories, alphabetically, with case-insensitive duplicates removed.
- `POST /api/categories` creates a custom category and returns `201`.
- The transaction dialog defaults to `Other` and can add a category inline
  without leaving the dialog.
- Transactions continue to store the category name as a snapshot; adding or
  renaming categories does not rewrite historical transactions.

**Acceptance criteria**

- [x] The category select has a default value.
- [x] Built-in category options are always available.
- [x] A custom category can be added and persists across dialog reopen/reload.
- [x] Duplicate names (including built-in names) are rejected.
- [x] Another user cannot see or create categories for a different account.
- [x] Unauthenticated category requests return `401`.

---

## 3. Data semantics

### 3.1 Amounts

- Stored as `Decimal(14,2)`; rounded with `Math.round(amount * 100) / 100`.
- API serializes amounts as strings and may omit trailing zeros
  (`"2450"`, `"1234.56"`).
- UI formats to two decimals with the account currency.

### 3.2 Dates

- Input: `YYYY-MM-DD`.
- Stored: `@db.Date` at `T00:00:00.000Z`.
- Displayed in UTC with month/day/year.
- “This month” uses the first day of the current UTC month.
- Future dates are accepted.

### 3.3 Categories

- Built-in category names live in `src/lib/categories.ts`.
- Custom categories are stored in the `categories` table, scoped to the user.
- The transaction form selects from the merged list; `Other` is the default.
- Transaction rows store the category name as a string snapshot. There is no
  foreign key, so deleting/renaming a category does not alter history.
- Names are unique per user case-insensitively; built-ins are reserved.
- Custom categories can be added but not renamed or deleted in the current UI.
- The UI restricts new entries to the merged list; the transaction API still
  accepts any trimmed 1–40 character category string for backward
  compatibility.

### 3.4 Deletion cascade

- Deleting an account deletes its transactions (no balance adjustment on other
  accounts).
- Deleting a transaction adjusts its account balance.

---

## 4. API reference

### `GET /api/transactions?limit=50`

`200 OK`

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
      "account": {
        "id": "cmx...",
        "name": "Everyday Checking",
        "currency": "USD"
      }
    }
  ]
}
```

Errors: `401`.

### `POST /api/transactions`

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

`201 Created` → `{ "transaction": { ... } }` with the nested account.
Errors: `400`, `401`, `404`, `500`.

### `DELETE /api/transactions/:id`

`200 OK` → `{ "ok": true }`.
Errors: `401`, `404`, `500`.

### `GET /api/categories`

`200 OK`

```json
{
  "categories": ["Food & dining", "Groceries", "Other", "Coffee"]
}
```

Built-ins come first in the documented order, followed by custom categories in
alphabetical order. Duplicates are removed case-insensitively.

Errors: `401`.

### `POST /api/categories`

```json
{ "name": "Coffee" }
```

`201 Created` → `{ "category": { "id": "cmx...", "name": "Coffee", "createdAt": "..." } }`.

Errors: `400` invalid name, `401` unauthenticated, `409` duplicate/reserved
name, `500` unexpected failure.

---

## 5. Validation and errors

| Field | Rule | Failure |
| --- | --- | --- |
| accountId | required, owned | `400` / `404` |
| type | `INCOME` / `EXPENSE` | `400` |
| amount | finite, 0.01–1e9 | `400` |
| category | trimmed, 1–40 | `400` |
| category option | trimmed, 1–40, unique per user; built-ins reserved | `400` / `409` |
| description | ≤120, optional | `400` |
| date | `YYYY-MM-DD` | `400` |
| not authenticated | — | `401` |
| malformed JSON | — | `400` |

UI behavior:

- Expense/income toggle with `aria-pressed`.
- Inline `role="alert"` error box.
- Submit disabled with spinner while pending.
- Network failure message.
- Dialog closes on success and refreshes server data.

---

## 6. Acceptance checklist

- [ ] Add expense → balance decreases, activity shows rose negative amount.
- [ ] Add income → balance increases, activity shows emerald positive amount.
- [ ] Amount greater than the balance → allowed (negative balance).
- [ ] Delete expense → balance restored.
- [ ] Delete income → balance restored downward.
- [ ] Transaction using another user's account → `404`.
- [ ] Amount 0 or negative → `400`.
- [ ] Missing category or invalid date → `400`.
- [ ] Category defaults to Other.
- [ ] Add a custom category → persists and is selected.
- [ ] Duplicate/built-in category name → `409`.
- [ ] Category list is per user; no cross-user leakage.
- [ ] Deleting an account removes its transactions.
- [ ] Dashboard shows latest 8 with a “showing latest” note when more exist.
- [ ] Monthly metric counts only current UTC month's expenses.

---

## 7. Limitations

- No edit/update transaction flow.
- No transfers between accounts.
- No search, filters, date ranges, or pagination UI.
- No recurring transactions.
- Categories can be added but not renamed or deleted.
- No category management screen; additions happen inside the transaction dialog.
- No attachment/receipt support.
- UTC-only dates; no user timezone.
- API list capped at 100.
