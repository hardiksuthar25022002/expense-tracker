import { redirect } from "next/navigation";

import { Logo } from "@/components/logo";
import { LogoutButton } from "@/components/logout-button";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070a10]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Logo href="/dashboard" />

            <nav
              aria-label="Main navigation"
              className="hidden items-center gap-1 sm:flex"
            >
              <span
                aria-current="page"
                className="rounded-lg bg-white/[0.06] px-3 py-2 text-sm font-medium text-white"
              >
                Overview
              </span>
              <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500">
                Transactions
                <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Soon
                </span>
              </span>
              <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-500">
                Settings
                <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  Soon
                </span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight text-white">
                {user.name}
              </p>
              <p className="text-xs leading-tight text-slate-500">
                {user.email}
              </p>
            </div>

            <span
              className="grid size-9 place-items-center rounded-full border border-emerald-400/20 bg-emerald-400/10 text-xs font-semibold text-emerald-300"
              aria-hidden="true"
            >
              {initials}
            </span>

            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}
