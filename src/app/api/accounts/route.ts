import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { accountSchema, firstIssueMessage } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const accountSelect = {
  id: true,
  name: true,
  type: true,
  currency: true,
  balance: true,
  createdAt: true,
} as const;

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const accounts = await prisma.account.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
    select: accountSelect,
  });

  return NextResponse.json({
    accounts: accounts.map((account) => ({
      ...account,
      balance: account.balance.toString(),
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body." },
      { status: 400 },
    );
  }

  const parsed = accountSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: firstIssueMessage(parsed.error) },
      { status: 400 },
    );
  }

  const { name, type, currency, balance } = parsed.data;

  // Keep two decimal places and avoid floating-point artifacts.
  const normalizedBalance = (Math.round(balance * 100) / 100).toFixed(2);

  try {
    const account = await prisma.account.create({
      data: {
        userId: user.id,
        name,
        type,
        currency,
        balance: normalizedBalance,
      },
      select: accountSelect,
    });

    return NextResponse.json(
      {
        account: { ...account, balance: account.balance.toString() },
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "You already have an account with this name." },
        { status: 409 },
      );
    }

    console.error("[accounts] create failed:", error);

    return NextResponse.json(
      { error: "Unable to add this account right now." },
      { status: 500 },
    );
  }
}
