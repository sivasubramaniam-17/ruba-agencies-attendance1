import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateMonthlyReport, previousMonthIST } from "@/lib/reports/generate";

// Runs on the 1st of each month (Vercel Cron). Generates the previous completed
// month's report, and backfills the month before that if it is missing/failed —
// so a missed or failed run self-heals on the next invocation.
export async function GET(request: NextRequest) {
  // Secure: Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const results: Array<Record<string, unknown>> = [];

    // Target: previous completed month (IST).
    const target = previousMonthIST();
    const r1 = await generateMonthlyReport(target.month, target.year, { by: "cron" });
    results.push({ ...target, skipped: r1.skipped, failed: "failed" in r1 });

    // Recovery: month before the target — regenerate only if missing or failed.
    const prevMonth = target.month === 1 ? 12 : target.month - 1;
    const prevYear = target.month === 1 ? target.year - 1 : target.year;
    const prior = await prisma.monthlyFinancialReport.findUnique({
      where: { month_year: { month: prevMonth, year: prevYear } },
    });
    if (!prior || prior.status !== "GENERATED") {
      const r2 = await generateMonthlyReport(prevMonth, prevYear, { by: "cron-backfill" });
      results.push({ month: prevMonth, year: prevYear, skipped: r2.skipped, failed: "failed" in r2 });
    }

    return NextResponse.json({ ok: true, results });
  } catch (error) {
    console.error("Cron monthly-report failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
