export const TRANSACTION_TYPES = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
] as const;

export type TransactionTypeValue =
  (typeof TRANSACTION_TYPES)[number]["value"];

export const TRANSACTION_TYPE_VALUES = TRANSACTION_TYPES.map(
  (type) => type.value,
) as unknown as [TransactionTypeValue, ...TransactionTypeValue[]];

export const TRANSACTION_CATEGORIES = [
  "Food & dining",
  "Groceries",
  "Transport",
  "Housing",
  "Utilities",
  "Shopping",
  "Health",
  "Entertainment",
  "Travel",
  "Education",
  "Salary",
  "Freelance",
  "Investments",
  "Gifts",
  "Other",
] as const;

export function formatTransactionDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
