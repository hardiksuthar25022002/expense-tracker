import Link from "next/link";

import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center px-6 text-center">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(52,211,153,0.12),transparent_65%)]"
      />

      <div className="relative">
        <Logo href="/" className="justify-center" />
        <p className="mt-10 text-xs font-semibold uppercase tracking-[0.3em] text-emerald-300">
          404
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">
          This page wandered off.
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          The link may be broken, or the page may have moved.
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-5 py-3 text-sm font-semibold text-[#04120c] transition hover:bg-emerald-300"
        >
          Back to safety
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
            <path d="M5 12h14" />
            <path d="m13 6 6 6-6 6" />
          </svg>
        </Link>
      </div>
    </main>
  );
}
