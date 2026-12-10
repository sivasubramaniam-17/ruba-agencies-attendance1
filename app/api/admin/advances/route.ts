import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { round2 } from "@/lib/money";
import { toDayUTC } from "@/lib/accounts/balance";
import type { Prisma } from "@prisma/client";

// List advances with computed outstanding balance. Optional filters: userId, and
// a month/year window for the issue date.
export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get("userId");
    const month = searchParams.get("month");
    const year = searchParams.get("year");
    const outstandingOnly = searchParams.get("outstandingOnly") === "true";

    const where: Prisma.TechnicianAdvanceWhereInput = {};
    if (userId) where.userId = userId;
    if (month && year) {
      const start = new Date(Date.UTC(Number(year), Number(month) - 1, 1));
      const end = new Date(Date.UTC(Number(year), Number(month), 1));
      where.issueDate = { gte: start, lt: end };
    }

    const advances = await prisma.technicianAdvance.findMany({
      where,
      orderBy: { issueDate: "desc" },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
        adjustments: true,
      },
    });

    const withOutstanding = advances.map((a) => {
      const recovered = round2(a.adjustments.reduce((s, adj) => s + adj.amount, 0));
      const outstanding = round2(a.amount - recovered);
      return {
        id: a.id,
        userId: a.userId,
        user: a.user,
        issueDate: a.issueDate.toISOString().slice(0, 10),
        amount: a.amount,
        remarks: a.remarks,
        recovered,
        outstanding,
        status: outstanding <= 0 ? "CLEARED" : "OUTSTANDING",
        adjustments: a.adjustments.map((adj) => ({
          id: adj.id,
          amount: adj.amount,
          adjustedOn: adj.adjustedOn.toISOString().slice(0, 10),
          month: adj.month,
          year: adj.year,
          source: adj.source,
          remarks: adj.remarks,
        })),
      };
    });

    const filtered = outstandingOnly
      ? withOutstanding.filter((a) => a.outstanding > 0)
      : withOutstanding;

    return NextResponse.json({ advances: filtered });
  } catch (error) {
    console.error("Error fetching advances:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Issue a new advance.
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { userId, issueDate, amount, remarks } = await request.json();
    if (!userId || !issueDate) {
      return NextResponse.json({ error: "userId and issueDate are required" }, { status: 400 });
    }
    const amountNum = Number(amount);
    if (Number.isNaN(amountNum) || amountNum <= 0) {
      return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 });
    }

    const advance = await prisma.technicianAdvance.create({
      data: {
        userId,
        issueDate: toDayUTC(issueDate),
        amount: round2(amountNum),
        remarks: remarks || null,
        createdBy: session.user.id,
      },
    });

    return NextResponse.json({ advance });
  } catch (error) {
    console.error("Error issuing advance:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
