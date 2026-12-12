import { Logo } from "@/components/logo";

type AuthShellProps = {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
};

const highlights = [
  "Track spending across every account",
  "See exactly where your money goes",
  "Private by default — your data stays yours",
];

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-48 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-[130px]" />
        <div className="absolute -bottom-64 -left-32 h-[30rem] w-[30rem] rounded-full bg-indigo-500/15 blur-[130px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_78%)]" />
      </div>

      <div className="relative grid w-full max-w-5xl gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
        <section className="hidden flex-col justify-between rounded-3xl border border-white/10 bg-white/[0.03] p-10 lg:flex">
          <Logo href="/login" />

          <div className="py-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Personal finance, simplified
            </span>

            <h2 className="mt-6 text-4xl font-semibold leading-tight tracking-tight text-white">
              Know exactly where
              <br />
              your money goes.
            </h2>

            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">
              One calm place for your income, spending, and monthly budget — so
              you can spend with confidence instead of guesswork.
            </p>

            <ul className="mt-8 space-y-3">
              {highlights.map((highlight) => (
                <li
                  key={highlight}
                  className="flex items-center gap-3 text-sm text-slate-300"
                >
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-3"
                      aria-hidden="true"
                    >
                      <path d="m3.5 8.5 3 3 6-7" />
                    </svg>
                  </span>
                  {highlight}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-slate-600">
            © {new Date().getFullYear()} Ledgerly. Built for your bottom line.
          </p>
        </section>

        <section className="flex flex-col justify-center rounded-3xl border border-white/10 bg-[#0b1019]/80 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-10">
          <div className="mb-8 lg:hidden">
            <Logo href="/login" />
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-400">{subtitle}</p>
          </div>

          {children}

          <div className="mt-8 text-center text-sm text-slate-400">
            {footer}
          </div>
        </section>
      </div>
    </main>
  );
}
