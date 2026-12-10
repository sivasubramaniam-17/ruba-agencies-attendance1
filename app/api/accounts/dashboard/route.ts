import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authz";
import { getDayLedger, getRangeTotals, todayStrIST } from "@/lib/accounts/balance";

// Resolve a named range (relative to the IST "today") into [start, end] YYYY-MM-DD.
function resolveRange(
  range: string,
  customStart?: string | null,
  customEnd?: string | null
): { label: string; start: string; end: string } {
  const todayStr = todayStrIST();
  const today = new Date(`${todayStr}T00:00:00.000Z`);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

  switch (range) {
    case "yesterday": {
      const y = addDays(today, -1);
      return { label: "Yesterday", start: iso(y), end: iso(y) };
    }
    case "week": {
      // Monday-based week containing today.
      const dow = (today.getUTCDay() + 6) % 7; // 0 = Monday
      const start = addDays(today, -dow);
      return { label: "This Week", start: iso(start), end: todayStr };
    }
    case "prevMonth": {
      const y = today.getUTCFullYear();
      const m = today.getUTCMonth();
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 0));
      return { label: "Previous Month", start: iso(start), end: iso(end) };
    }
    case "custom": {
      return {
        label: "Custom",
        start: customStart || todayStr,
        end: customEnd || todayStr,
      };
    }
    case "today":
      return { label: "Today", start: todayStr, end: todayStr };
    case "month":
    default: {
      const y = today.getUTCFullYear();
      const m = today.getUTCMonth();
      const start = new Date(Date.UTC(y, m, 1));
      return { label: "This Month", start: iso(start), end: todayStr };
    }
  }
}

export async function GET(request: NextRequest) {
  try {
    const { ok } = await requireRole();
    if (!ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const rangeName = searchParams.get("range") || "month";
    const range = resolveRange(
      rangeName,
      searchParams.get("start"),
      searchParams.get("end")
    );

    const todayStr = todayStrIST();
    const today = new Date(`${todayStr}T00:00:00.000Z`);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1))
      .toISOString()
      .slice(0, 10);

    const [todayLedger, monthTotals, rangeTotals, recent] = await Promise.all([
      getDayLedger(todayStr),
      getRangeTotals(monthStart, todayStr),
      getRangeTotals(range.start, range.end),
      prisma.accountTransaction.findMany({
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 10,
        include: {
          category: { select: { name: true, type: true } },
          user: { select: { firstName: true, lastName: true } },
        },
      }),
    ]);

    return NextResponse.json({
      today: {
        date: todayStr,
        opening: todayLedger.opening,
        income: todayLedger.totalIncome,
        expense: todayLedger.totalExpense,
        closing: todayLedger.closing,
      },
      month: {
        income: monthTotals.totalIncome,
        expense: monthTotals.totalExpense,
        profit: monthTotals.net,
      },
      range: { ...range, ...rangeTotals },
      recent,
    });
  } catch (error) {
    console.error("Error building accounts dashboard:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
