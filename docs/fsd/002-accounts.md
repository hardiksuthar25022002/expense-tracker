# FSD — Accounts

## 1. Purpose and scope

Covers the financial accounts a user spends from: creation, listing, display,
deletion, and balance semantics. Transactions are documented separately.

| Field | Value |
| --- | --- |
| Feature | Accounts |
| Requirements | FR-ACC-01 … FR-ACC-04 |
| Related | [Transactions](./003-transactions.md) · [Dashboard](./004-dashboard.md) · [Data Model](./006-data-model.md) |
| Design | [SDD 002 — Accounts](../sdd/002-accounts.md) |

---

## 2. Functional requirements

### FR-ACC-01 — List accounts

- The dashboard loads all accounts owned by the current user, oldest first.
- Each card shows:
  - Type badge (two-letter abbreviation) with type-specific color.
  - Account name.
  - Type label.
  - Currency code.
  - Current balance.
- Negative balances are shown in red.
- Amounts use `Intl.NumberFormat("en-US")` with two decimals.

**Acceptance criteria**

- [x] Only the signed-in user's accounts appear.
- [x] Cards show name, type, currency, and balance.
- [x] Negative balances are visually distinct.

### FR-ACC-02 — Create account

The “Add account” dialog collects:

| Field | Rules |
| --- | --- |
| Name | Required, trimmed, 1–40 characters, unique per user |
| Type | `CASH`, `BANK`, `CREDIT_CARD`, `SAVINGS`, `WALLET`, `INVESTMENT`, `OTHER` |
| Currency | `USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `JPY` |
| Starting balance | Number from −1,000,000,000 to 1,000,000,000; two-decimal storage; defaults to 0 |

Behavior:

- Negative starting balances are allowed (credit card debt, overdrafts).
- Server rounds to two decimals before storing.
- Duplicate name for the same user returns `409`.
- Success returns `201`; the dashboard refreshes.
- The dialog supports backdrop click and `Escape` to close (disabled while
  submitting), locks body scroll, and autofocuses the name field.
- If no accounts exist, an empty state offers “Add your first account.”

**Acceptance criteria**

- [x] New accounts appear immediately after refresh.
- [x] Type and currency persist and display correctly.
- [x] Duplicate names are rejected per user, not globally.
- [x] Invalid type/currency/balance returns `400`.
- [x] Negative balance is accepted and displayed in red.
- [x] Same account name is allowed for a different user.

### FR-ACC-03 — Delete account

- Trash action on each account card (always visible on touch; hover/focus on
  desktop).
- Confirmation: “Delete "<name>"? Its transactions will be deleted too.”
- `DELETE /api/accounts/:id` deletes only owned accounts.
- Missing/foreign account → `404`; unauthenticated → `401`.
- Related transactions are removed by `onDelete: Cascade`.
- No other account is adjusted.

**Acceptance criteria**

- [x] Owned account is deleted and disappears after refresh.
- [x] Another user's account cannot be deleted.
- [x] Cascaded transactions are gone.

### FR-ACC-04 — Balance semantics

- `Account.balance` is the **current** balance, not the original starting value.
- Initialize with the starting balance entered at creation.
- Income increases the balance; expenses decrease it (see transactions FSD).
- Changes are atomic with their transaction rows.
- Direct SQL edits bypass these guarantees and can desynchronize the ledger.

---

## 3. Account types

| Value | Label | Badge |
| --- | --- | --- |
| `CASH` | Cash | CA |
| `BANK` | Bank account | BK |
| `CREDIT_CARD` | Credit card | CC |
| `SAVINGS` | Savings | SV |
| `WALLET` | Digital wallet | WL |
| `INVESTMENT` | Investment | IV |
| `OTHER` | Other | OT |

## 4. Supported currencies

`USD`, `EUR`, `GBP`, `INR`, `CAD`, `AUD`, `JPY`.

No currency conversion is performed. If accounts use different currencies, the
dashboard's aggregate balance shows `—`; each card still shows its own amount.

---

## 5. API reference

### `GET /api/accounts`

`200 OK`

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

Errors: `401`.

### `POST /api/accounts`

```json
{
  "name": "Travel Savings",
  "type": "SAVINGS",
  "currency": "EUR",
  "balance": 1234.56
}
```

`201 Created`

```json
{
  "account": {
    "id": "cmx...",
    "name": "Travel Savings",
    "type": "SAVINGS",
    "currency": "EUR",
    "balance": "1234.56",
    "createdAt": "2026-12-12T12:00:00.000Z"
  }
}
```

Errors: `400` invalid input, `401`, `409` duplicate name, `500`.

### `DELETE /api/accounts/:id`

`200 OK` → `{ "ok": true }`.
Errors: `401`, `404` (missing or foreign), `500`.

---

## 6. Validation and errors

| Field | Rule | Failure |
| --- | --- | --- |
| name | trimmed, 1–40 | `400` “Account name is required.” / length message |
| type | enum | `400` “Choose a valid account type.” |
| currency | enum | `400` “Choose a valid currency.” |
| balance | finite, ±1e9 | `400` “Enter a valid starting balance.” / range message |
| duplicate name | unique `(userId, name)` | `409` “You already have an account with this name.” |
| not authenticated | — | `401` |
| foreign/missing id | — | `404` “Account not found.” |

---

## 7. UI behavior

- Header action: **Add account** (outline style).
- Empty state: dashed panel with “No accounts yet” and a primary CTA.
- Account grid: 1 column mobile, 2 on small screens, 3 on large.
- Delete control appears on hover/focus on desktop and is always visible on
  touch.
- Balance formatting includes the currency symbol.

---

## 8. Acceptance checklist

- [ ] Create an account for each type and currency.
- [ ] Create an account with a negative balance → red display.
- [ ] Duplicate name for the same user → `409`.
- [ ] Same name for a different user → allowed.
- [ ] Missing name / invalid type / invalid currency / out-of-range balance → `400`.
- [ ] Delete an owned account → removed.
- [ ] Delete an account with transactions → transactions removed.
- [ ] Another user's account cannot be listed or deleted.
- [ ] New user sees the accounts empty state.

---

## 9. Limitations

- Accounts cannot be edited or renamed (name uniqueness applies to creation).
- Accounts cannot be archived; deletion is permanent and cascades to
  transactions.
- No opening-balance history or reconciliation.
- No per-account currency conversion.
