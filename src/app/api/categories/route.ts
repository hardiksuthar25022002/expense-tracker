import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import {
  isDefaultCategory,
  mergeCategoryNames,
} from "@/lib/categories";
import { prisma } from "@/lib/prisma";
import { categoryNameSchema, firstIssueMessage } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  }

  const categories = await prisma.category.findMany({
    where: { userId: user.id },
    orderBy: { name: "asc" },
    select: { name: true },
  });

  return NextResponse.json({
    categories: mergeCategoryNames(categories.map((category) => category.name)),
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

  const parsed = categoryNameSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: firstIssueMessage(parsed.error) },
      { status: 400 },
    );
  }

  const { name } = parsed.data;

  if (isDefaultCategory(name)) {
    return NextResponse.json(
      { error: "This category already exists." },
      { status: 409 },
    );
  }

  try {
    const existing = await prisma.category.findFirst({
      where: {
        userId: user.id,
        name: { equals: name, mode: "insensitive" },
      },
      select: { id: true },
    });

    if (existing) {
      return NextResponse.json(
        { error: "This category already exists." },
        { status: 409 },
      );
    }

    const category = await prisma.category.create({
      data: { userId: user.id, name },
      select: { id: true, name: true, createdAt: true },
    });

    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "This category already exists." },
        { status: 409 },
      );
    }

    console.error("[categories] create failed:", error);

    return NextResponse.json(
      { error: "Unable to add this category right now." },
      { status: 500 },
    );
  }
}
