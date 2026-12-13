import { describe, expect, it } from "vitest";

import {
  DEFAULT_TRANSACTION_CATEGORIES,
  DEFAULT_TRANSACTION_CATEGORY,
  isDefaultCategory,
  mergeCategoryNames,
} from "./categories";

describe("category defaults", () => {
  it("includes the default category in the built-in list", () => {
    expect(DEFAULT_TRANSACTION_CATEGORY).toBe("Other");
    expect(DEFAULT_TRANSACTION_CATEGORIES).toContain(
      DEFAULT_TRANSACTION_CATEGORY,
    );
  });

  it("detects built-ins case-insensitively", () => {
    expect(isDefaultCategory("Groceries")).toBe(true);
    expect(isDefaultCategory("  groceries  ")).toBe(true);
    expect(isDefaultCategory("Coffee")).toBe(false);
  });
});

describe("mergeCategoryNames", () => {
  it("returns built-ins in order when there are no custom categories", () => {
    expect(mergeCategoryNames([])).toEqual([
      ...DEFAULT_TRANSACTION_CATEGORIES,
    ]);
  });

  it("appends custom names alphabetically", () => {
    const merged = mergeCategoryNames(["zeta", "alpha", "beta"]);

    expect(merged.slice(DEFAULT_TRANSACTION_CATEGORIES.length)).toEqual([
      "alpha",
      "beta",
      "zeta",
    ]);
  });

  it("trims, removes blanks, and dedupes case-insensitively", () => {
    const merged = mergeCategoryNames([
      "  Coffee  ",
      "coffee",
      "Other",
      "other",
      "",
      "   ",
      "Travel",
    ]);
    const custom = merged.slice(DEFAULT_TRANSACTION_CATEGORIES.length);

    expect(custom).toEqual(["Coffee"]);
  });

  it("does not mutate the built-in list", () => {
    const original = [...DEFAULT_TRANSACTION_CATEGORIES];

    mergeCategoryNames(["Coffee"]);

    expect(DEFAULT_TRANSACTION_CATEGORIES).toEqual(original);
  });
});
