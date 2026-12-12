export const ACCOUNT_TYPES = [
  {
    value: "CASH",
    label: "Cash",
    short: "CA",
    tone: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  },
  {
    value: "BANK",
    label: "Bank account",
    short: "BK",
    tone: "border-sky-400/25 bg-sky-400/10 text-sky-300",
  },
  {
    value: "CREDIT_CARD",
    label: "Credit card",
    short: "CC",
    tone: "border-rose-400/25 bg-rose-400/10 text-rose-300",
  },
  {
    value: "SAVINGS",
    label: "Savings",
    short: "SV",
    tone: "border-violet-400/25 bg-violet-400/10 text-violet-300",
  },
  {
    value: "WALLET",
    label: "Digital wallet",
    short: "WL",
    tone: "border-amber-400/25 bg-amber-400/10 text-amber-300",
  },
  {
    value: "INVESTMENT",
    label: "Investment",
    short: "IV",
    tone: "border-teal-400/25 bg-teal-400/10 text-teal-300",
  },
  {
    value: "OTHER",
    label: "Other",
    short: "OT",
    tone: "border-slate-400/25 bg-slate-400/10 text-slate-300",
  },
] as const;

export type AccountTypeValue = (typeof ACCOUNT_TYPES)[number]["value"];

export const ACCOUNT_TYPE_VALUES = ACCOUNT_TYPES.map(
  (type) => type.value,
) as unknown as [AccountTypeValue, ...AccountTypeValue[]];

export const CURRENCIES = [
  { value: "USD", label: "USD — US Dollar" },
  { value: "EUR", label: "EUR — Euro" },
  { value: "GBP", label: "GBP — British Pound" },
  { value: "INR", label: "INR — Indian Rupee" },
  { value: "CAD", label: "CAD — Canadian Dollar" },
  { value: "AUD", label: "AUD — Australian Dollar" },
  { value: "JPY", label: "JPY — Japanese Yen" },
] as const;

export type CurrencyValue = (typeof CURRENCIES)[number]["value"];

export const CURRENCY_VALUES = CURRENCIES.map(
  (currency) => currency.value,
) as unknown as [CurrencyValue, ...CurrencyValue[]];

export function accountTypeMeta(type: string) {
  return (
    ACCOUNT_TYPES.find((accountType) => accountType.value === type) ??
    ACCOUNT_TYPES[ACCOUNT_TYPES.length - 1]
  );
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}
