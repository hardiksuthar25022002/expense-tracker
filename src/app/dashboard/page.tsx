import type { Metadata } from "next";

import { AddAccountDialog } from "@/components/add-account-dialog";
import { AddTransactionDialog } from "@/components/add-transaction-dialog";
import { DeleteAccountButton } from "@/components/delete-account-button";
import { DeleteTransactionButton } from "@/components/delete-transaction-button";
import { accountTypeMeta, formatMoney } from "@/lib/accounts";
import { getCurrentUser } from "@/lib/auth";
import { mergeCategoryNames } from "@/lib/categories";
import { prisma } from "@/lib/prisma";
import { formatTransactionDate } from "@/lib/transactions";

export const metadata: Metadata = {
  title: "Overview",
};

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (!user) {
    return null;
  }

  const now = new Date();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );

  const [
    accounts,
    recentTransactions,
    transactionCount,
    monthExpenses,
    customCategories,
  ] = await Promise.all([
    prisma.account.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        type: true,
        currency: true,
        balance: true,
      },
    }),
    prisma.transaction.findMany({
      where: { userId: user.id },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 8,
      select: {
        id: true,
        type: true,
        amount: true,
        category: true,
        description: true,
        date: true,
        account: {
          select: { name: true, currency: true },
        },
      },
    }),
    prisma.transaction.count({ where: { userId: user.id } }),
    prisma.transaction.findMany({
      where: {
        userId: user.id,
        type: "EXPENSE",
        date: { gte: monthStart },
      },
      select: {
        amount: true,
        account: { select: { currency: true } },
      },
    }),
    prisma.category.findMany({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { name: true },
    }),
  ]);

  const firstName = user.name.split(/\s+/)[0];
  const memberSince = new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(user.createdAt);

  const fallbackCurrency = accounts[0]?.currency ?? "USD";
  const accountCurrencies = new Set(
    accounts.map((account) => account.currency),
  );
  const totalBalance = accounts.reduce(
    (sum, account) => sum + Number(account.balance),
    0,
  );
  const hasMixedAccountCurrencies = accountCurrencies.size > 1;
  const totalLabel =
    accounts.length === 0
      ? formatMoney(0, fallbackCurrency)
      : hasMixedAccountCurrencies
        ? "—"
        : formatMoney(totalBalance, accounts[0].currency);
  const totalHint =
    accounts.length === 0
      ? "Add an account to get started"
      : hasMixedAccountCurrencies
        ? "Accounts use different currencies"
        : `Across ${accounts.length} account${accounts.length === 1 ? "" : "s"}`;

  const monthlyTotals = new Map<string, number>();
  for (const expense of monthExpenses) {
    const currency = expense.account.currency;
    monthlyTotals.set(
      currency,
      (monthlyTotals.get(currency) ?? 0) + Number(expense.amount),
    );
  }
  const monthlyCurrencies = [...monthlyTotals.keys()];
  const monthlyLabel =
    monthlyCurrencies.length === 0
      ? formatMoney(0, fallbackCurrency)
      : monthlyCurrencies.length > 1
        ? "—"
        : formatMoney(
            monthlyTotals.get(monthlyCurrencies[0]) ?? 0,
            monthlyCurrencies[0],
          );
  const monthlyHint =
    monthExpenses.length === 0
      ? "No expenses this month"
      : monthlyCurrencies.length > 1
        ? "Expenses in multiple currencies"
        : `${monthExpenses.length} expense${monthExpenses.length === 1 ? "" : "s"} this month`;

  const stats = [
    { label: "Total balance", value: totalLabel, hint: totalHint },
    { label: "This month", value: monthlyLabel, hint: monthlyHint },
    {
      label: "Transactions",
      value: String(transactionCount),
      hint: "Income & expenses logged",
    },
  ];

  const accountOptions = accounts.map((account) => ({
    id: account.id,
    name: account.name,
    currency: account.currency,
  }));
  const categoryOptions = mergeCategoryNames(
    customCategories.map((category) => category.name),
  );

  return (
    <div className="space-y-8">
      <section>
        <p className="text-sm font-medium text-emerald-300">Welcome back</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
          Hey {firstName}, your ledger is ready.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
          Log spending and income against your accounts to keep your balances
          current. Categories and richer monthly breakdowns are coming next.
        </p>
      </section>

      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {stat.label}
            </p>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
              {stat.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{stat.hint}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-white">
              Accounts
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Cash, bank accounts, cards, and wallets.
            </p>
          </div>
          <AddAccountDialog variant="outline" />
        </div>

        {accounts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6"
                aria-hidden="true"
              >
                <path d="M3 10h18" />
                <path d="M5 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
                <path d="M7 15h4" />
              </svg>
            </span>
            <h3 className="mt-4 text-base font-semibold text-white">
              No accounts yet
            </h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
              Start with your main checking account, a savings account, or the
              cash in your wallet.
            </p>
            <div className="mt-5">
              <AddAccountDialog buttonLabel="Add your first account" />
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {accounts.map((account) => {
              const meta = accountTypeMeta(account.type);
              const balance = Number(account.balance);

              return (
                <article
                  key={account.id}
                  className="group relative rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-white/20 hover:bg-white/[0.045]"
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={`grid size-10 place-items-center rounded-xl border text-xs font-semibold tracking-wide ${meta.tone}`}
                      aria-hidden="true"
                    >
                      {meta.short}
                    </span>
                    <DeleteAccountButton
                      id={account.id}
                      name={account.name}
                    />
                  </div>

                  <p className="mt-5 truncate text-sm font-medium text-white">
                    {account.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {meta.label} · {account.currency}
                  </p>
                  <p
                    className={`mt-4 text-2xl font-semibold tracking-tight ${
                      balance < 0 ? "text-rose-300" : "text-white"
                    }`}
                  >
                    {formatMoney(balance, account.currency)}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5 lg:items-start">
        <section className="space-y-4 lg:col-span-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-white">
                Recent activity
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Income and expenses across your accounts.
              </p>
            </div>
            <AddTransactionDialog
              accounts={accountOptions}
              categories={categoryOptions}
            />
          </div>

          {recentTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-7"
                  aria-hidden="true"
                >
                  <path d="M4 7V5a1 1 0 0 1 1-1h13a2 2 0 0 1 2 2v2" />
                  <path d="M4 7h15a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
                  <path d="M16 12h.01" />
                </svg>
              </span>
              <h2 className="mt-5 text-lg font-semibold text-white">
                No transactions yet
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">
                {accounts.length === 0
                  ? "Add an account first, then log your first expense or income against it."
                  : "Log your first expense or income and it will show up here instantly."}
              </p>
              <div className="mt-6">
                <AddTransactionDialog
                  accounts={accountOptions}
                  categories={categoryOptions}
                  buttonLabel="Add your first transaction"
                />
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
              <ul className="divide-y divide-white/[0.06]">
                {recentTransactions.map((transaction) => {
                  const isExpense = transaction.type === "EXPENSE";

                  return (
                    <li
                      key={transaction.id}
                      className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[0.02] sm:px-5"
                    >
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full ${
                          isExpense
                            ? "bg-rose-500/10 text-rose-300"
                            : "bg-emerald-400/10 text-emerald-300"
                        }`}
                        aria-hidden="true"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="size-4"
                        >
                          {isExpense ? (
                            <>
                              <path d="M7 17 17 7" />
                              <path d="M8 7h9v9" />
                            </>
                          ) : (
                            <>
                              <path d="M17 7 7 17" />
                              <path d="M16 17H7V8" />
                            </>
                          )}
                        </svg>
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">
                          {transaction.category}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {transaction.description
                            ? `${transaction.description} · `
                            : ""}
                          {transaction.account.name} ·{" "}
                          {formatTransactionDate(transaction.date)}
                        </p>
                      </div>

                      <p
                        className={`shrink-0 text-sm font-semibold tabular-nums ${
                          isExpense ? "text-rose-300" : "text-emerald-300"
                        }`}
                      >
                        {isExpense ? "−" : "+"}
                        {formatMoney(
                          Number(transaction.amount),
                          transaction.account.currency,
                        )}
                      </p>

                      <DeleteTransactionButton
                        id={transaction.id}
                        label={`${transaction.category} transaction`}
                      />
                    </li>
                  );
                })}
              </ul>

              {transactionCount > recentTransactions.length ? (
                <p className="border-t border-white/[0.06] px-5 py-3 text-center text-xs text-slate-500">
                  Showing the latest {recentTransactions.length} of{" "}
                  {transactionCount} transactions
                </p>
              ) : null}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 lg:col-span-2">
          <h2 className="text-sm font-semibold text-white">Account details</h2>
          <dl className="mt-5 space-y-4">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Name
              </dt>
              <dd className="mt-1 text-sm text-slate-200">{user.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Email
              </dt>
              <dd className="mt-1 break-all text-sm text-slate-200">
                {user.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Member since
              </dt>
              <dd className="mt-1 text-sm text-slate-200">{memberSince}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Account ID
              </dt>
              <dd
                className="mt-1 truncate font-mono text-xs text-slate-400"
                title={user.id}
              >
                {user.id}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <p className="pb-4 text-center text-xs text-slate-600">
        Session secured with an httpOnly JWT cookie · Next.js · Prisma ·
        PostgreSQL
      </p>
    </div>
  );
}
