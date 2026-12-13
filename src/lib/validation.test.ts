import { describe, expect, it } from "vitest";

import { categoryNameSchema, transactionSchema } from "./validation";

describe("categoryNameSchema", () => {
  it("trims a valid name", () => {
    const parsed = categoryNameSchema.safeParse({ name: "  Coffee  " });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Coffee");
    }
  });

  it("rejects empty and whitespace-only names", () => {
    expect(categoryNameSchema.safeParse({ name: "" }).success).toBe(false);
    expect(categoryNameSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("accepts 40 characters and rejects 41", () => {
    expect(
      categoryNameSchema.safeParse({ name: "a".repeat(40) }).success,
    ).toBe(true);
    expect(
      categoryNameSchema.safeParse({ name: "a".repeat(41) }).success,
    ).toBe(false);
  });
});

describe("transactionSchema category", () => {
  const base = {
    accountId: "account-1",
    type: "EXPENSE",
    amount: 12.5,
    category: "Coffee",
    date: "2026-12-13",
  };

  it("still trims and accepts a category snapshot", () => {
    const parsed = transactionSchema.safeParse({
      ...base,
      category: "  Coffee  ",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.category).toBe("Coffee");
    }
  });

  it("rejects an empty category", () => {
    expect(
      transactionSchema.safeParse({ ...base, category: "   " }).success,
    ).toBe(false);
  });
});
