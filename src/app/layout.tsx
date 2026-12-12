import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Ledgerly — Expense Tracker",
    template: "%s · Ledgerly",
  },
  description:
    "A calm, private place to track your spending, income, and monthly budget.",
  applicationName: "Ledgerly",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full font-sans antialiased">{children}</body>
    </html>
  );
}
