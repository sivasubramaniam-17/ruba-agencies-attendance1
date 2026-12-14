import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { getOpeningAnchor, toDayUTC } from "@/lib/accounts/balance";

// Get the current opening-balance anchor (if the system has been started).
export async function GET() {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const anchor = await getOpeningAnchor();
    return NextResponse.json({ openingBalance: anchor });
  } catch (error) {
    console.error("Error fetching opening balance:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Set or update the single opening-balance anchor. ADMIN only (sensitive).
export async function POST(request: NextRequest) {
  try {
    const { ok, session } = await requireRole(["ADMIN"]);
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { startDate, amount, remarks } = await request.json();
    if (!startDate || amount === undefined) {
      return NextResponse.json({ error: "startDate and amount are required" }, { status: 400 });
    }
    const amountNum = Number(amount);
    if (Number.isNaN(amountNum)) {
      return NextResponse.json({ error: "amount must be a number" }, { status: 400 });
    }

    const existing = await getOpeningAnchor();
    const anchor = existing
      ? await prisma.openingBalance.update({
          where: { id: existing.id },
          data: { startDate: toDayUTC(startDate), amount: amountNum, remarks: remarks || null },
        })
      : await prisma.openingBalance.create({
          data: {
            startDate: toDayUTC(startDate),
            amount: amountNum,
            remarks: remarks || null,
            createdBy: session.user.id,
          },
        });

    return NextResponse.json({ openingBalance: anchor });
  } catch (error) {
    console.error("Error saving opening balance:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
