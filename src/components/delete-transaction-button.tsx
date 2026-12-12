"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type DeleteTransactionButtonProps = {
  id: string;
  label: string;
};

export function DeleteTransactionButton({
  id,
  label,
}: DeleteTransactionButtonProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleDelete() {
    if (pending) return;

    const confirmed = window.confirm(
      `Delete "${label}"? The account balance will be adjusted.`,
    );

    if (!confirmed) return;

    setPending(true);

    try {
      const response = await fetch(`/api/transactions/${id}`, {
        method: "DELETE",
      });

      if (response.status === 401) {
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;

        window.alert(data?.error ?? "Unable to delete this transaction.");
        setPending(false);
        return;
      }

      router.refresh();
      setPending(false);
    } catch {
      window.alert("Unable to reach the server. Please try again.");
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={pending}
      title={`Delete ${label}`}
      aria-label={`Delete ${label}`}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 opacity-100 transition hover:bg-rose-500/10 hover:text-rose-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:cursor-not-allowed sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
    >
      {pending ? (
        <svg
          className="size-3.5 animate-spin"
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
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
          aria-hidden="true"
        >
          <path d="M3 6h18" />
          <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
          <path d="M10 11v6" />
          <path d="M14 11v6" />
        </svg>
      )}
    </button>
  );
}
