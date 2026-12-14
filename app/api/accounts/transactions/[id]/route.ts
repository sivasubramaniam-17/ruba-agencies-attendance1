import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { toDayUTC } from "@/lib/accounts/balance";

// Edit a transaction. Balances are derived, so subsequent days stay consistent
// automatically — no stored running totals to patch.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const body = await request.json();
    const { date, type, categoryId, description, amount, userId, paymentMethod, referenceNo, remarks } =
      body;

    const data: Record<string, unknown> = { updatedBy: session.user.id };
    if (date) data.date = toDayUTC(date);
    if (type === "INCOME" || type === "EXPENSE") data.type = type;
    if (categoryId !== undefined) data.categoryId = categoryId || null;
    if (description !== undefined) data.description = String(description).trim();
    if (amount !== undefined) {
      const amountNum = Number(amount);
      if (Number.isNaN(amountNum) || amountNum <= 0) {
        return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
      }
      data.amount = Math.round(amountNum * 100) / 100;
    }
    if (userId !== undefined) data.userId = userId || null;
    if (paymentMethod !== undefined) data.paymentMethod = paymentMethod || null;
    if (referenceNo !== undefined) data.referenceNo = referenceNo || null;
    if (remarks !== undefined) data.remarks = remarks || null;

    const transaction = await prisma.accountTransaction.update({ where: { id }, data });
    return NextResponse.json({ transaction });
  } catch (error) {
    console.error("Error updating transaction:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Delete a transaction.
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await prisma.accountTransaction.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting transaction:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
