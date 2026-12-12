import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { firstIssueMessage, transactionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const requestedLimit = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 100)
    : 50;

  const transactions = await prisma.transaction.findMany({
    where: { userId: user.id },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: {
      id: true,
      type: true,
      amount: true,
      category: true,
      description: true,
      date: true,
      createdAt: true,
      account: {
        select: { id: true, name: true, currency: true },
      },
    },
  });

  return NextResponse.json({
    transactions: transactions.map((transaction) => ({
      ...transaction,
      amount: transaction.amount.toString(),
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

  const parsed = transactionSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: firstIssueMessage(parsed.error) },
      { status: 400 },
    );
  }

  const { accountId, type, amount, category, description, date } = parsed.data;

  const account = await prisma.account.findFirst({
    where: { id: accountId, userId: user.id },
    select: { id: true },
  });

  if (!account) {
    return NextResponse.json(
      { error: "Choose one of your own accounts." },
      { status: 404 },
    );
  }

  // Keep two decimal places and avoid floating-point artifacts.
  const normalizedAmount = (Math.round(amount * 100) / 100).toFixed(2);

  try {
    const [transaction] = await prisma.$transaction([
      prisma.transaction.create({
        data: {
          userId: user.id,
          accountId: account.id,
          type,
          amount: normalizedAmount,
          category,
          description,
          date: new Date(`${date}T00:00:00.000Z`),
        },
        select: {
          id: true,
          type: true,
          amount: true,
          category: true,
          description: true,
          date: true,
          createdAt: true,
          account: {
            select: { id: true, name: true, currency: true },
          },
        },
      }),
      prisma.account.update({
        where: { id: account.id },
        data: {
          balance:
            type === "EXPENSE"
              ? { decrement: normalizedAmount }
              : { increment: normalizedAmount },
        },
      }),
    ]);

    return NextResponse.json(
      {
        transaction: {
          ...transaction,
          amount: transaction.amount.toString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[transactions] create failed:", error);

    return NextResponse.json(
      { error: "Unable to add this transaction right now." },
      { status: 500 },
    );
  }
}
