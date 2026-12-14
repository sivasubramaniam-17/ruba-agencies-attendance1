import { prisma } from "@/lib/prisma";
import { getMonthlyFinancialReport } from "@/lib/reports/financial";
import type { Prisma } from "@prisma/client";

interface GenerateOptions {
  by?: string | null;
  force?: boolean; // regenerate even if already GENERATED (bumps revision)
}

// Generate (or regenerate) the stored snapshot for a month. Idempotent: when not
// forced and a GENERATED snapshot already exists, it is returned unchanged so a
// repeated cron run never produces a duplicate or an extra revision.
export async function generateMonthlyReport(
  month: number,
  year: number,
  { by = null, force = false }: GenerateOptions = {}
) {
  const existing = await prisma.monthlyFinancialReport.findUnique({
    where: { month_year: { month, year } },
  });

  if (existing && existing.status === "GENERATED" && !force) {
    return { report: existing, skipped: true as const };
  }

  try {
    const data = await getMonthlyFinancialReport(month, year);
    const scalars = {
      openingBalance: data.openingBalance,
      closingBalance: data.closingBalance,
      totalIncome: data.totalIncome,
      recognisedExpense: data.recognisedExpense,
      netProfit: data.netProfit,
      profitMargin: data.profitMargin,
      payload: data as unknown as Prisma.InputJsonValue,
      status: "GENERATED",
      error: null,
      generatedAt: new Date(),
      generatedBy: by,
    };

    const report = await prisma.monthlyFinancialReport.upsert({
      where: { month_year: { month, year } },
      create: { month, year, ...scalars, revision: 1 },
      update: { ...scalars, revision: { increment: 1 } },
    });

    return { report, skipped: false as const };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    // Record the failure so it can be retried / surfaced, without throwing away state.
    const report = await prisma.monthlyFinancialReport.upsert({
      where: { month_year: { month, year } },
      create: {
        month,
        year,
        payload: {} as Prisma.InputJsonValue,
        status: "FAILED",
        error: message,
      },
      update: { status: "FAILED", error: message },
    });
    return { report, skipped: false as const, failed: true as const };
  }
}

// Previous completed month relative to a reference date in IST.
export function previousMonthIST(ref = new Date()): { month: number; year: number } {
  const istStr = ref.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD
  const [y, m] = istStr.split("-").map(Number);
  // m is 1-based current month; previous month:
  const month = m === 1 ? 12 : m - 1;
  const year = m === 1 ? y - 1 : y;
  return { month, year };
}
