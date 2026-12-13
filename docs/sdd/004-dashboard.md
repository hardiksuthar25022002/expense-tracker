# SDD 004 — Dashboard

## 1. Scope and references

Implements [FSD 004](../fsd/004-dashboard.md). The FSD uses section-level
requirements rather than `FR-` IDs; traceability is mapped in §8.

| Concern | Decision |
| --- | --- |
| Rendering | React Server Component, `dynamic = "force-dynamic"` |
| Data access | Five parallel Prisma queries in the page module |
| Client islands | Add-account dialog, add-transaction dialog, delete buttons |
| Refresh | `router.refresh()` after successful mutations |
| Aggregation | In-page calculation; no database aggregate queries |
| Currency policy | Never converts; shows `—` for mixed currencies |
| Time zone | UTC for month boundaries and dates |

---

## 2. Component tree

```mermaid
flowchart TD
  Layout["dashboard/layout.tsx<br/>(auth guard, header)"] --> Page["dashboard/page.tsx<br/>(server data + layout)"]
  Page --> Stats["Summary stat cards"]
  Page --> Accounts["Accounts section"]
  Page --> Activity["Recent activity"]
  Page --> Details["Account details"]
  Accounts --> AddAccount["AddAccountDialog (client)"]
  Accounts --> AccountCard["Account card + DeleteAccountButton"]
  Activity --> AddTxn["AddTransactionDialog (client)"]
  Activity --> Rows["Transaction rows + DeleteTransactionButton"]
```

| File | Responsibility |
| --- | --- |
| `src/app/dashboard/layout.tsx` | Session guard; header/nav/user menu |
| `src/app/dashboard/page.tsx` | Queries, derived metrics, page markup |
| `src/components/add-account-dialog.tsx` | Account creation client island |
| `src/components/add-transaction-dialog.tsx` | Transaction creation client island |
| `src/components/delete-account-button.tsx` | Account deletion client action |
| `src/components/delete-transaction-button.tsx` | Transaction deletion client action |
| `src/lib/accounts.ts` | Type metadata, currency formatting |
| `src/lib/transactions.ts` | Categories, date formatting |

---

## 3. Data loading

The page calls `getCurrentUser()` again (cached per request) and returns `null`
if absent; the layout guard normally prevents this path.

```ts
const [accounts, recentTransactions, transactionCount, monthExpenses] =
  await Promise.all([
    prisma.account.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, select: {...} }),
    prisma.transaction.findMany({ where: { userId }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 8, select: {...} }),
    prisma.transaction.count({ where: { userId } }),
    prisma.transaction.findMany({ where: { userId, type: "EXPENSE", date: { gte: monthStart } }, select: {...} }),
    prisma.category.findMany({ where: { userId }, orderBy: { name: "asc" }, select: { name: true } }),
  ]);
```

| Query | Fields | Index used |
| --- | --- | --- |
| Accounts | id, name, type, currency, balance | `accounts_userId_idx` |
| Recent activity | txn fields + account name/currency | `transactions_userId_date_idx` |
| Count | `COUNT(*)` | `transactions_userId_date_idx` |
| Month expenses | amount + account currency | `transactions_userId_date_idx` |
| Categories | custom category names | `categories_userId_idx` |

`monthStart = new Date(Date.UTC(year, month, 1))`; the transaction date column
is `@db.Date`, so the comparison is a calendar-date boundary.

The queries intentionally run in parallel; there is no single SQL aggregate.
This keeps the code simple at current data volumes but means the page performs
five round trips.

---

## 4. Derived metrics

### 4.1 Total balance

```ts
const totalBalance = accounts.reduce((sum, a) => sum + Number(a.balance), 0);
const currencies = new Set(accounts.map((a) => a.currency));
```

| Condition | Value | Hint |
| --- | --- | --- |
| 0 accounts | `formatMoney(0, "USD")` | Add an account to get started |
| 1 currency | `formatMoney(total, currency)` | Across N account(s) |
| >1 currency | `—` | Accounts use different currencies |

### 4.2 This month

- Filter: `EXPENSE` and `date >= monthStart` (UTC).
- Group amounts by `account.currency` in a `Map`.
- 0 expenses → zero in first account currency (or USD).
- 1 currency → formatted sum.
- >1 currency → `—`.
- Hint: count / no expenses / multiple currencies.

### 4.3 Transactions

`transactionCount` is the all-time count for the user and is displayed as a
plain integer.

### 4.4 Formatting

- `formatMoney` uses `Intl.NumberFormat("en-US", { style: "currency" })` with
  exactly two fraction digits and a fallback for invalid currency codes.
- Negative balances use rose text.
- Transaction dates use `Intl.DateTimeFormat("en-US", { timeZone: "UTC" })`.
- The greeting uses the first whitespace-delimited token of the user's name.
- Member-since uses `en-US` month/day/year.

---

## 5. Rendering and interaction

### Sections

1. Greeting: “Welcome back”, personalized heading, description.
2. Three-up stat grid (`aria-label="Summary"`).
3. Accounts: header + add action; 1/2/3-column grid or empty state.
4. Recent activity: header + add action; rows or empty state; truncation footer.
5. Account details: name, email, member since, user ID.
6. Footer note.

### Empty states

- No accounts: dashed card + “Add your first account”.
- No transactions, no accounts: instructs to add an account first.
- No transactions, accounts exist: prompts first expense/income.
- Add-transaction buttons are rendered but disabled by the dialog when no
  accounts exist (see SDD 003).

### Client islands

- Dialogs handle their own pending/error state and call `router.refresh()`.
- Add-transaction dialogs receive the merged category list from the server.
- Delete buttons confirm, call the API, and refresh.
- Because the page is dynamic, refresh re-runs all five queries.

### Accessibility

- Section labels, heading hierarchy, `aria-label` on summary.
- Icon-only controls carry accessible labels through their components.
- Responsive from 320 px; account grid and two-column lower layout collapse.

---

## 6. Performance and caching

- `force-dynamic` prevents stale financial data.
- Five parallel queries keep latency close to the slowest query.
- Recent activity is capped at 8; the count query avoids loading all rows.
- Month expenses are loaded in full and aggregated in JS; acceptable for
  personal-scale data, but a `groupBy` would scale better.
- No pagination or streaming/suspense boundaries.
- `router.refresh()` re-renders the server tree and preserves client state.

---

## 7. Testing plan

### Unit

The metric logic currently lives in the page module. Before automated coverage,
extract pure helpers (suggested `src/lib/dashboard.ts`) so these can be tested:

- Total balance: empty, single currency, mixed currencies, negative balances.
- Monthly expenses: empty, single currency, multiple currencies, month boundary
  in UTC, income excluded.
- Hints and pluralization.
- Fallback currency selection.
- First-name extraction (single name, multiple names, extra whitespace).
- Formatting behavior for unknown currency.

### Integration

- Dashboard HTML requires a session; anonymous requests redirect.
- Renders only the current user's accounts/transactions.
- Latest 8 ordering and truncation footer.
- Stats equal seeded data.
- After adding/deleting via API, re-fetch shows updated values.

### E2E

- New user sees zeroed stats and both empty states.
- Add account → stats/cards update.
- Add income and expense → total, monthly, count, and activity update.
- Delete transaction → all values reverse.
- Mixed-currency accounts → total/monthly show `—`.
- Mobile viewport shows usable layout.

### Current status

Manual verification only; automated coverage is a process backlog item. The
recommended first step is extracting pure calculation helpers to make unit tests
straightforward.

---

## 8. Traceability

| FSD section | Implementation | Planned tests |
| --- | --- | --- |
| §3 Data loading | `dashboard/page.tsx` queries | integration |
| §3 Categories | custom category query + dialog prop | unit + integration |
| §4.1 Total balance | page calculation | unit + E2E |
| §4.2 This month | month filter + currency map | unit + E2E |
| §4.3 Transactions | `count` query | integration |
| §4.4 Formatting | `formatMoney`, date formatter | unit |
| §5 Accounts section | grid, empty state, cards | E2E |
| §6 Recent activity | latest-8 query + rows | integration + E2E |
| §7 Account details | user fields | E2E |
| §8 Responsive/a11y | Tailwind layout + ARIA | E2E/axe |
| §9 Acceptance | end-to-end flows | E2E |

## 9. Risks and future work

- In-page aggregation is not reusable or unit-testable; extract helpers.
- Five queries per render; consider `groupBy` or a single SQL view later.
- No charts, date filters, pagination, or “view all” page.
- Mixed currencies are blocked rather than converted.
- No loading skeletons; slow queries block navigation.
- `router.refresh()` re-queries everything after each mutation.
