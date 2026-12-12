import Link from "next/link";

type LogoProps = {
  href?: string;
  className?: string;
};

export function Logo({ href = "/", className = "" }: LogoProps) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${className}`}
      aria-label="Ledgerly home"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-emerald-400 text-[#04120c] shadow-lg shadow-emerald-400/20">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5"
          aria-hidden="true"
        >
          <path d="M4 17.5 9 12l3.5 3.5L20 7" />
          <path d="M15 7h5v5" />
        </svg>
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-white">
        Ledgerly
      </span>
    </Link>
  );
}
