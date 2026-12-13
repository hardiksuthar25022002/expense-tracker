# FSD — Dashboard

## 1. Purpose and scope

The dashboard is the signed-in home page. It summarizes balances and spending,
shows account cards, lists recent activity, and exposes account/transaction
actions. It is a server-rendered page backed by direct Prisma queries.

| Field | Value |
| --- | --- |
| Feature | Dashboard / Overview |
| Route | `/dashboard` |
| Related | [Accounts](./002-accounts.md) · [Transactions](./003-transactions.md) · [Data Model](./006-data-model.md) |
| Design | [SDD 004 — Dashboard](../sdd/004-dashboard.md) |

---

## 2. Page structure

| Section | Content |
| --- | --- |
| Header (layout) | Logo, nav (Overview active, Transactions/Settings “Soon”), user name/email, avatar initials, logout |
| Greeting | “Welcome back” + personalized heading and short description |
| Summary | Three stat cards: Total balance, This month, Transactions |
| Accounts | Header + **Add account**; account grid or empty state |
| Recent activity | Header + **Add transaction**; latest 8 transactions or empty state |
| Account details | Name, email, member since, account (user) ID |
| Footer note | Session/security/stack summary |

---

## 3. Data loading

The page resolves the current user, then runs five queries in parallel:

1. All owned accounts (oldest first): `id`, `name`, `type`, `currency`, `balance`.
2. Latest 8 transactions (`date` desc, `createdAt` desc) with account name and
   currency.
3. Count of all owned transactions.
4. All expenses dated on/after the first day of the current UTC month, with the
   account currency.
5. The user's custom category names, merged with built-in categories for the
   transaction dialog.

The whole page is dynamic (`force-dynamic`) and refreshes after any
account/transaction mutation via `router.refresh()`.

---

## 4. Summary metrics

Let `accounts[]` be the user's accounts.

### 4.1 Total balance

```
total = Σ account.balance
```

| Condition | Display | Hint |
| --- | --- | --- |
| No accounts | zero in `USD` | “Add an account to get started” |
| One currency | formatted total in that currency | “Across N account(s)” |
| Multiple currencies | `—` | “Accounts use different currencies” |

No currency conversion is performed.

### 4.2 This month

- Scope: `EXPENSE` transactions with `date ≥ first day of current month (UTC)`.
- Amounts grouped by account currency.
- No expenses: zero in the fallback currency (first account's currency, else USD).
- One currency: formatted sum.
- Multiple currencies: `—`.
- Hint: number of expenses, “No expenses this month”, or “Expenses in multiple
  currencies”.

### 4.3 Transactions

- All-time count for the user.
- Hint: “Income & expenses logged”.

### 4.4 Formatting

- `Intl.NumberFormat("en-US", { style: "currency", ... })`.
- Two fraction digits.
- Negative balances are red.
- Dates use `en-US` month/day/year in UTC.

---

## 5. Accounts section

- Grid: 1 column mobile, 2 small, 3 large.
- Card: type badge, delete action, name, type label · currency, current balance.
- Empty state: “No accounts yet” with **Add your first account**.
- Full behavior: [Accounts FSD](./002-accounts.md).

## 6. Recent activity

- Latest 8 transactions, newest by date then creation time.
- Each row: direction icon, category, optional note · account · date, signed
  amount, delete action.
- Expense: rose, `−` prefix. Income: emerald, `+` prefix.
- When more than 8 exist, footer: “Showing the latest 8 of N transactions.”
- Empty state adapts:
  - No accounts: prompt to add an account first.
  - Accounts exist: prompt to add the first transaction.
- Delete action confirms and refreshes. Full behavior:
  [Transactions FSD](./003-transactions.md).

## 7. Account details card

Displays, read-only:

- User name.
- Email.
- Member since (formatted user `createdAt`).
- User/account ID (monospace, truncated with full value in `title`).

---

## 8. Responsive and accessible behavior

- Header collapses nav and email on small screens; avatar and logout remain.
- Dialogs lock body scroll, close on `Escape`/backdrop (except while pending),
  and show inline errors.
- Delete actions are visible on touch devices and hover/focus on desktop.
- All form inputs have labels; dialogs use `role="dialog"` and `aria-modal`.
- Page is usable from 320 px upward.

---

## 9. Acceptance checklist

- [ ] Anonymous visit → redirect to `/login`.
- [ ] Signed-in visit → dashboard renders with the correct user.
- [ ] Total balance equals the sum of account balances.
- [ ] Mixed-currency accounts → `—` with explanation.
- [ ] New user with no accounts → zero balance and account empty state.
- [ ] This month counts only current UTC month's expenses.
- [ ] Transactions stat matches the all-time count.
- [ ] Latest 8 shown; footer appears when more exist.
- [ ] Adding an account/transaction updates the page after refresh.
- [ ] Deleting a transaction updates balance, count, and list.
- [ ] Logout returns to `/login`.

---

## 10. Limitations

- Recent activity is fixed at 8; no “view all” page yet.
- No charts, trends, category breakdown, or budget progress.
- No date-range selector or filters.
- No currency conversion for aggregate totals.
- No skeleton/loading UI; navigation blocks on the server render.
