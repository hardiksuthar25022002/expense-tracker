"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { ACCOUNT_TYPES, CURRENCIES } from "@/lib/accounts";

type AddAccountDialogProps = {
  buttonLabel?: string;
  variant?: "primary" | "outline";
};

const inputClasses =
  "w-full rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-400/60 focus:bg-white/[0.06] focus:ring-2 focus:ring-emerald-400/20";

const labelClasses =
  "text-xs font-medium uppercase tracking-wide text-slate-400";

export function AddAccountDialog({
  buttonLabel = "Add account",
  variant = "primary",
}: AddAccountDialogProps) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    setOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) return;

    const formData = new FormData(event.currentTarget);
    const rawBalance = Number(formData.get("balance") ?? 0);

    const payload = {
      name: String(formData.get("name") ?? "").trim(),
      type: String(formData.get("type") ?? "CASH"),
      currency: String(formData.get("currency") ?? "USD"),
      balance: Number.isFinite(rawBalance) ? rawBalance : 0,
    };

    if (!payload.name) {
      setError("Account name is required.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        setError(data?.error ?? "Unable to add this account. Please try again.");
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
        className={
          variant === "primary"
            ? "inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#04120c] transition hover:bg-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070a10]"
            : "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white transition hover:border-white/25 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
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
            onClick={() => {
              if (!pending) setOpen(false);
            }}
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
                  Add an account
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Track cash, bank balances, cards, and wallets.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!pending) setOpen(false);
                }}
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

              <div className="space-y-2">
                <label htmlFor="account-name" className={labelClasses}>
                  Account name
                </label>
                <input
                  id="account-name"
                  name="name"
                  type="text"
                  required
                  maxLength={40}
                  autoFocus
                  placeholder="e.g. Everyday Checking"
                  className={inputClasses}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="account-type" className={labelClasses}>
                    Type
                  </label>
                  <div className="relative">
                    <select
                      id="account-type"
                      name="type"
                      defaultValue="BANK"
                      className={`${inputClasses} appearance-none pr-10`}
                    >
                      {ACCOUNT_TYPES.map((type) => (
                        <option
                          key={type.value}
                          value={type.value}
                          className="bg-[#0b1019] text-white"
                        >
                          {type.label}
                        </option>
                      ))}
                    </select>
                    <Chevron />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="account-currency" className={labelClasses}>
                    Currency
                  </label>
                  <div className="relative">
                    <select
                      id="account-currency"
                      name="currency"
                      defaultValue="USD"
                      className={`${inputClasses} appearance-none pr-10`}
                    >
                      {CURRENCIES.map((currency) => (
                        <option
                          key={currency.value}
                          value={currency.value}
                          className="bg-[#0b1019] text-white"
                        >
                          {currency.label}
                        </option>
                      ))}
                    </select>
                    <Chevron />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="account-balance" className={labelClasses}>
                  Starting balance
                </label>
                <input
                  id="account-balance"
                  name="balance"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="-1000000000"
                  max="1000000000"
                  defaultValue="0"
                  className={inputClasses}
                />
                <p className="text-xs text-slate-500">
                  Use a negative amount for credit card debt or overdrafts.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!pending) setOpen(false);
                  }}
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
                    "Add account"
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
