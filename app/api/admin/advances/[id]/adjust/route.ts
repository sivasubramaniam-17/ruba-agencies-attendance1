import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { round2 } from "@/lib/money";

// Record a recovery/adjustment against an advance. Cannot exceed the outstanding
// balance, which prevents an advance being recovered more than it was issued.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const { amount, month, year, source, remarks } = await request.json();

    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
    }
    if (!month || !year) {
      return NextResponse.json({ error: "month and year are required" }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const advance = await tx.technicianAdvance.findUnique({
        where: { id },
        include: { adjustments: true },
      });
      if (!advance) return { error: "Advance not found", status: 404 as const };

      const recovered = advance.adjustments.reduce((s, a) => s + a.amount, 0);
      const outstanding = round2(advance.amount - recovered);
      if (amountNum > outstanding + 1e-6) {
        return {
          error: `Amount exceeds outstanding balance (₹${outstanding.toFixed(2)})`,
          status: 400 as const,
        };
      }

      await tx.advanceAdjustment.create({
        data: {
          advanceId: id,
          amount: round2(amountNum),
          month: Number(month),
          year: Number(year),
          source: source === "PAYROLL" ? "PAYROLL" : "MANUAL",
          remarks: remarks || null,
          createdBy: session.user.id,
        },
      });

      const newOutstanding = round2(outstanding - amountNum);
      await tx.technicianAdvance.update({
        where: { id },
        data: { status: newOutstanding <= 0 ? "CLEARED" : "OUTSTANDING" },
      });

      return { outstanding: newOutstanding };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error adjusting advance:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
