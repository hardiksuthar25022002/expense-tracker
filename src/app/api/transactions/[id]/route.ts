import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const { id } = await params;

  if (!id) {
    return NextResponse.json(
      { error: "Transaction not found." },
      { status: 404 },
    );
  }

  const transaction = await prisma.transaction.findFirst({
    where: { id, userId: user.id },
    select: {
      id: true,
      accountId: true,
      type: true,
      amount: true,
    },
  });

  if (!transaction) {
    return NextResponse.json(
      { error: "Transaction not found." },
      { status: 404 },
    );
  }

  try {
    await prisma.$transaction([
      prisma.transaction.delete({ where: { id: transaction.id } }),
      prisma.account.update({
        where: { id: transaction.accountId },
        data: {
          balance:
            transaction.type === "EXPENSE"
              ? { increment: transaction.amount }
              : { decrement: transaction.amount },
        },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2025"
    ) {
      return NextResponse.json(
        { error: "Transaction not found." },
        { status: 404 },
      );
    }

    console.error("[transactions] delete failed:", error);

    return NextResponse.json(
      { error: "Unable to delete this transaction right now." },
      { status: 500 },
    );
  }
}
