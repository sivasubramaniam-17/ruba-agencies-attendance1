import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";

// List stored monthly report snapshots (newest first). Excludes the large payload.
export async function GET() {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const reports = await prisma.monthlyFinancialReport.findMany({
      orderBy: [{ year: "desc" }, { month: "desc" }],
      select: {
        id: true,
        month: true,
        year: true,
        openingBalance: true,
        closingBalance: true,
        totalIncome: true,
        recognisedExpense: true,
        netProfit: true,
        profitMargin: true,
        status: true,
        error: true,
        revision: true,
        generatedBy: true,
        generatedAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ reports });
  } catch (error) {
    console.error("Error fetching report history:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
