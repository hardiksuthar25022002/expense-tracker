import { z } from "zod";

import { ACCOUNT_TYPE_VALUES, CURRENCY_VALUES } from "@/lib/accounts";
import { TRANSACTION_TYPE_VALUES } from "@/lib/transactions";

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(60, "Name must be at most 60 characters."),
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .max(254, "Email is too long.")
    .email("Enter a valid email address.")
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(72, "Password must be at most 72 characters."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .email("Enter a valid email address.")
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1, "Password is required."),
});

export const accountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Account name is required.")
    .max(40, "Account name must be at most 40 characters."),
  type: z.enum(ACCOUNT_TYPE_VALUES, {
    error: "Choose a valid account type.",
  }),
  currency: z.enum(CURRENCY_VALUES, {
    error: "Choose a valid currency.",
  }),
  balance: z.coerce
    .number({ error: "Enter a valid starting balance." })
    .finite("Enter a valid starting balance.")
    .min(-1_000_000_000, "Balance is too small.")
    .max(1_000_000_000, "Balance is too large.")
    .default(0),
});

export const categoryNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(40, "Category name must be at most 40 characters."),
});

export const transactionSchema = z.object({
  accountId: z.string().min(1, "Choose an account."),
  type: z.enum(TRANSACTION_TYPE_VALUES, {
    error: "Choose a valid transaction type.",
  }),
  amount: z.coerce
    .number({ error: "Enter a valid amount." })
    .finite("Enter a valid amount.")
    .min(0.01, "Amount must be at least 0.01.")
    .max(1_000_000_000, "Amount is too large."),
  category: z
    .string()
    .trim()
    .min(1, "Category is required.")
    .max(40, "Category must be at most 40 characters."),
  description: z
    .string()
    .trim()
    .max(120, "Description must be at most 120 characters.")
    .optional()
    .transform((value) => value || undefined),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date."),
});

export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check your input and try again.";
}
