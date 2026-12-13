export const DEFAULT_TRANSACTION_CATEGORIES = [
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

export const DEFAULT_TRANSACTION_CATEGORY = "Other";

const DEFAULT_CATEGORY_KEYS = new Set(
  DEFAULT_TRANSACTION_CATEGORIES.map((category) => category.toLowerCase()),
);

/** True when the name is one of the built-in categories (case-insensitive). */
export function isDefaultCategory(name: string): boolean {
  return DEFAULT_CATEGORY_KEYS.has(name.trim().toLowerCase());
}

/**
 * Merge persisted custom category names with the built-ins.
 * Built-ins stay in their documented order; custom names are trimmed, deduped
 * case-insensitively, and sorted alphabetically.
 */
export function mergeCategoryNames(
  customCategories: Iterable<string>,
): string[] {
  const seen = new Set(DEFAULT_CATEGORY_KEYS);
  const custom: string[] = [];

  for (const value of customCategories) {
    const name = value.trim();

    if (!name) continue;

    const key = name.toLowerCase();

    if (seen.has(key)) continue;

    seen.add(key);
    custom.push(name);
  }

  custom.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

  return [...DEFAULT_TRANSACTION_CATEGORIES, ...custom];
}
