"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { TRANSACTION_CATEGORIES } from "@/lib/transactions";

type AccountOption = {
  id: string;
  name: string;
  currency: string;
};

type AddTransactionDialogProps = {
  accounts: AccountOption[];
  buttonLabel?: string;
  variant?: "primary" | "outline";
};

const inputClasses =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400/60 focus:bg-white/[0.06] focus:ring-2 focus:ring-emerald-400/20";

const labelClasses =
  "text-xs font-medium uppercase tracking-wide text-slate-400";

const selectClasses = `${inputClasses} appearance-none pr-10`;

export function AddTransactionDialog({
  accounts,
  buttonLabel = "Add transaction",
  variant = "primary",
}: AddTransactionDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const categoryListId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");

  const selectedAccount = accounts.find((account) => account.id === accountId);
  const hasAccounts = accounts.length > 0;

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) {
        setOpen(false);
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, pending]);

  function openDialog() {
    setError(null);
    setType("EXPENSE");
    setAccountId(accounts[0]?.id ?? "");
    setOpen(true);
  }

  function closeDialog() {
    if (!pending) {
      setOpen(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || !hasAccounts) return;

    const formData = new FormData(event.currentTarget);
    const amount = Number(formData.get("amount") ?? 0);
    const category = String(formData.get("category") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const date = String(formData.get("date") ?? "");

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }

    if (!category) {
      setError("Choose or enter a category.");
      return;
    }

    if (!date) {
      setError("Choose a date.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          type,
          amount,
          category,
          description: description || undefined,
          date,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        setError(
          data?.error ?? "Unable to add this transaction. Please try again.",
        );
        setPending(false);
        return;
      }

      setOpen(false);
      setPending(false);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        disabled={!hasAccounts}
        title={hasAccounts ? undefined : "Add an account first"}
        className={
          variant === "primary"
            ? "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#04120c] transition hover:bg-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a10] disabled:cursor-not-allowed disabled:opacity-50"
            : "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white transition hover:border-white/25 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:cursor-not-allowed disabled:opacity-50"
        }
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
          aria-hidden="true"
        >
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
        {buttonLabel}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <div
            aria-hidden="true"
            onClick={closeDialog}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative max-h-[calc(100svh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1019] p-6 shadow-2xl shadow-black/60 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id={titleId}
                  className="text-lg font-semibold tracking-tight text-white"
                >
                  Add a transaction
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Log money going out or coming in.
                </p>
              </div>

              <button
                type="button"
                onClick={closeDialog}
                aria-label="Close dialog"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                >
                  {error}
                </div>
              ) : null}

              <input type="hidden" name="type" value={type} />

              <div
                role="group"
                aria-label="Transaction type"
                className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1"
              >
                <button
                  type="button"
                  aria-pressed={type === "EXPENSE"}
                  onClick={() => setType("EXPENSE")}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    type === "EXPENSE"
                      ? "bg-rose-500/15 text-rose-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Expense
                </button>
                <button
                  type="button"
                  aria-pressed={type === "INCOME"}
                  onClick={() => setType("INCOME")}
                  className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                    type === "INCOME"
                      ? "bg-emerald-400/15 text-emerald-300"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Income
                </button>
              </div>

              <div className="space-y-2">
                <label htmlFor="transaction-amount" className={labelClasses}>
                  Amount
                </label>
                <input
                  id="transaction-amount"
                  name="amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  max="1000000000"
                  required
                  autoFocus
                  placeholder="0.00"
                  className={inputClasses}
                />
                {selectedAccount ? (
                  <p className="text-xs text-slate-500">
                    Recorded in {selectedAccount.currency} on{" "}
                    {selectedAccount.name}.
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <label htmlFor="transaction-account" className={labelClasses}>
                  Account
                </label>
                <div className="relative">
                  <select
                    id="transaction-account"
                    name="accountId"
                    value={accountId}
                    onChange={(event) => setAccountId(event.target.value)}
                    className={selectClasses}
                  >
                    {accounts.map((account) => (
                      <option
                        key={account.id}
                        value={account.id}
                        className="bg-[#0b1019] text-white"
                      >
                        {account.name} ({account.currency})
                      </option>
                    ))}
                  </select>
                  <Chevron />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="transaction-category" className={labelClasses}>
                    Category
                  </label>
                  <input
                    id="transaction-category"
                    name="category"
                    type="text"
                    required
                    maxLength={40}
                    list={categoryListId}
                    placeholder="e.g. Groceries"
                    className={inputClasses}
                  />
                  <datalist id={categoryListId}>
                    {TRANSACTION_CATEGORIES.map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-2">
                  <label htmlFor="transaction-date" className={labelClasses}>
                    Date
                  </label>
                  <input
                    id="transaction-date"
                    name="date"
                    type="date"
                    required
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    className={inputClasses}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="transaction-description"
                  className={labelClasses}
                >
                  Note{" "}
                  <span className="normal-case text-slate-600">(optional)</span>
                </label>
                <input
                  id="transaction-description"
                  name="description"
                  type="text"
                  maxLength={120}
                  placeholder="What was it for?"
                  className={inputClasses}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeDialog}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#04120c] transition hover:bg-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1019] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending ? (
                    <>
                      <Spinner />
                      Adding…
                    </>
                  ) : (
                    "Add transaction"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="pointer-events-none absolute inset-y-0 right-3 my-auto size-4 text-slate-500"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg
      className="size-4 animate-spin"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-25"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
