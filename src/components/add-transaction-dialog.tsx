"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import {
  DEFAULT_TRANSACTION_CATEGORY,
  mergeCategoryNames,
} from "@/lib/categories";

type AccountOption = {
  id: string;
  name: string;
  currency: string;
};

type AddTransactionDialogProps = {
  accounts: AccountOption[];
  categories: string[];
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
  categories,
  buttonLabel = "Add transaction",
  variant = "primary",
}: AddTransactionDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<"EXPENSE" | "INCOME">("EXPENSE");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [category, setCategory] = useState(DEFAULT_TRANSACTION_CATEGORY);
  const [addedCategories, setAddedCategories] = useState<string[]>([]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [categoryPending, setCategoryPending] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  const selectedAccount = accounts.find((account) => account.id === accountId);
  const hasAccounts = accounts.length > 0;
  const categoryOptions = mergeCategoryNames([
    ...categories,
    ...addedCategories,
  ]);
  const busy = pending || categoryPending;

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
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
  }, [open, busy]);

  function openDialog() {
    setError(null);
    setType("EXPENSE");
    setAccountId(accounts[0]?.id ?? "");
    setCategory(DEFAULT_TRANSACTION_CATEGORY);
    setAddingCategory(false);
    setNewCategory("");
    setCategoryError(null);
    setOpen(true);
  }

  function closeDialog() {
    if (!busy) {
      setOpen(false);
    }
  }

  async function handleAddCategory() {
    if (categoryPending) return;

    const name = newCategory.trim();

    if (!name) {
      setCategoryError("Enter a category name.");
      return;
    }

    if (name.length > 40) {
      setCategoryError("Category name must be at most 40 characters.");
      return;
    }

    const existing = categoryOptions.find(
      (option) => option.toLowerCase() === name.toLowerCase(),
    );

    if (existing) {
      setCategory(existing);
      setAddingCategory(false);
      setNewCategory("");
      setCategoryError(null);
      return;
    }

    setCategoryPending(true);
    setCategoryError(null);

    try {
      const response = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        category?: { id: string; name: string };
      } | null;

      if (response.status === 401) {
        setCategoryPending(false);
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        setCategoryError(
          data?.error ?? "Unable to add this category. Please try again.",
        );
        setCategoryPending(false);
        return;
      }

      const addedName = data?.category?.name ?? name;

      setAddedCategories((current) => [...current, addedName]);
      setCategory(addedName);
      setAddingCategory(false);
      setNewCategory("");
      setCategoryPending(false);
    } catch {
      setCategoryError("Unable to reach the server. Please try again.");
      setCategoryPending(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || categoryPending || addingCategory || !hasAccounts) return;

    const formData = new FormData(event.currentTarget);
    const amount = Number(formData.get("amount") ?? 0);
    const selectedCategory = category.trim();
    const description = String(formData.get("description") ?? "").trim();
    const date = String(formData.get("date") ?? "");

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than 0.");
      return;
    }

    if (!selectedCategory) {
      setError("Choose a category.");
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
          category: selectedCategory,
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
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="transaction-category"
                      className={labelClasses}
                    >
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingCategory((current) => !current);
                        setCategoryError(null);
                      }}
                      className="text-xs font-medium text-emerald-300 transition hover:text-emerald-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                    >
                      {addingCategory ? "Cancel" : "+ Add category"}
                    </button>
                  </div>
                  <div className="relative">
                    <select
                      id="transaction-category"
                      name="category"
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      className={selectClasses}
                    >
                      {categoryOptions.map((option) => (
                        <option
                          key={option}
                          value={option}
                          className="bg-[#0b1019] text-white"
                        >
                          {option}
                        </option>
                      ))}
                    </select>
                    <Chevron />
                  </div>

                  {addingCategory ? (
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                      <label htmlFor="new-category" className="sr-only">
                        New category name
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="new-category"
                          value={newCategory}
                          onChange={(event) =>
                            setNewCategory(event.target.value)
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void handleAddCategory();
                            }
                          }}
                          maxLength={40}
                          placeholder="New category"
                          className={inputClasses}
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => void handleAddCategory()}
                          disabled={categoryPending}
                          className="shrink-0 rounded-xl bg-emerald-400 px-3 py-2 text-sm font-semibold text-[#04120c] transition hover:bg-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {categoryPending ? "Adding…" : "Add"}
                        </button>
                      </div>
                      {categoryError ? (
                        <p
                          role="alert"
                          className="mt-2 text-xs text-rose-300"
                        >
                          {categoryError}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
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
                  disabled={pending || categoryPending || addingCategory}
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
