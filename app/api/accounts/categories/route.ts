import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { ensureDefaultCategories } from "@/lib/accounts/categories";

// List categories (seeds the standard set on first access).
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await ensureDefaultCategories();

    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type"); // INCOME | EXPENSE
    const activeOnly = searchParams.get("activeOnly") === "true";

    const categories = await prisma.transactionCategory.findMany({
      where: {
        ...(type === "INCOME" || type === "EXPENSE" ? { type } : {}),
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({ categories });
  } catch (error) {
    console.error("Error fetching categories:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Create a category.
export async function POST(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { name, type } = await request.json();
    if (!name || (type !== "INCOME" && type !== "EXPENSE")) {
      return NextResponse.json({ error: "Name and a valid type are required" }, { status: 400 });
    }

    const existing = await prisma.transactionCategory.findUnique({
      where: { name_type: { name: name.trim(), type } },
    });
    if (existing) {
      return NextResponse.json({ error: "That category already exists" }, { status: 409 });
    }

    const category = await prisma.transactionCategory.create({
      data: { name: name.trim(), type, isSystem: false, isActive: true },
    });
    return NextResponse.json({ category });
  } catch (error) {
    console.error("Error creating category:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Edit name / toggle active. Categories are never hard-deleted (they may be
// linked to transactions) — deactivate instead by sending isActive: false.
export async function PUT(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id, name, isActive } = await request.json();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const category = await prisma.transactionCategory.update({
      where: { id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(typeof isActive === "boolean" ? { isActive } : {}),
      },
    });
    return NextResponse.json({ category });
  } catch (error) {
    console.error("Error updating category:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
