import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    category: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  },
}));

import { getCurrentUser } from "@/lib/auth";
import { DEFAULT_TRANSACTION_CATEGORIES } from "@/lib/categories";
import { prisma } from "@/lib/prisma";

import { GET, POST } from "./route";

const getCurrentUserMock = vi.mocked(getCurrentUser);
const findManyMock = vi.mocked(prisma.category.findMany);
const findFirstMock = vi.mocked(prisma.category.findFirst);
const createMock = vi.mocked(prisma.category.create);

const user = {
  id: "user-1",
  name: "Test User",
  email: "test@example.com",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUserMock.mockResolvedValue(user);
});

describe("GET /api/categories", () => {
  it("returns 401 unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(findManyMock).not.toHaveBeenCalled();
  });

  it("returns built-ins followed by custom categories", async () => {
    findManyMock.mockResolvedValue([
      { name: "Coffee" },
      { name: "Other" },
    ] as never);

    const response = await GET();
    const body = (await response.json()) as { categories: string[] };

    expect(response.status).toBe(200);
    expect(body.categories).toEqual([
      ...DEFAULT_TRANSACTION_CATEGORIES,
      "Coffee",
    ]);
    expect(findManyMock).toHaveBeenCalledWith({
      where: { userId: user.id },
      orderBy: { name: "asc" },
      select: { name: true },
    });
  });
});

describe("POST /api/categories", () => {
  it("returns 401 unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await post({ name: "Coffee" });

    expect(response.status).toBe(401);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid name", async () => {
    const response = await post({ name: "   " });

    expect(response.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects a built-in name case-insensitively", async () => {
    const response = await post({ name: "groceries" });

    expect(response.status).toBe(409);
    expect(findFirstMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects an existing custom name", async () => {
    findFirstMock.mockResolvedValue({ id: "category-1" } as never);

    const response = await post({ name: "Coffee" });

    expect(response.status).toBe(409);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("creates a custom category", async () => {
    findFirstMock.mockResolvedValue(null);
    createMock.mockResolvedValue({
      id: "category-1",
      name: "Coffee",
      createdAt: new Date("2026-12-13T00:00:00.000Z"),
    } as never);

    const response = await post({ name: "  Coffee  " });
    const body = (await response.json()) as {
      category: { id: string; name: string };
    };

    expect(response.status).toBe(201);
    expect(body.category).toMatchObject({ id: "category-1", name: "Coffee" });
    expect(findFirstMock).toHaveBeenCalledWith({
      where: {
        userId: user.id,
        name: { equals: "Coffee", mode: "insensitive" },
      },
      select: { id: true },
    });
    expect(createMock).toHaveBeenCalledWith({
      data: { userId: user.id, name: "Coffee" },
      select: { id: true, name: true, createdAt: true },
    });
  });

  it("maps a unique-constraint race to 409", async () => {
    findFirstMock.mockResolvedValue(null);
    createMock.mockRejectedValue({ code: "P2002" });

    const response = await post({ name: "Coffee" });

    expect(response.status).toBe(409);
  });
});
