import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/money";
import { computeOpeningForDate } from "@/lib/accounts/balance";
import { getTechnicianExpenseReport } from "@/lib/reports/technician-expense";

// "Technician Advance" is a loan (cash out) — not a recognised expense. It is
// reported separately so profit is never understated by counting advances.
const ADVANCE_CATEGORY = "Technician Advance";

export interface CategoryTotal {
  category: string;
  amount: number;
}

export async function getMonthlyFinancialReport(month: number, year: number) {
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const nextMonthStart = new Date(Date.UTC(year, month, 1));

  const [txns, openingBalance, closingBalance, technicianReport, advancesIssued, adjustments] =
    await Promise.all([
      prisma.accountTransaction.findMany({
        where: { date: { gte: monthStart, lt: nextMonthStart } },
        include: { category: { select: { name: true } } },
      }),
      computeOpeningForDate(monthStart),
      // Opening of next month == closing of this month.
      computeOpeningForDate(nextMonthStart),
      getTechnicianExpenseReport(month, year),
      prisma.technicianAdvance.findMany({ where: { issueDate: { gte: monthStart, lt: nextMonthStart } } }),
      prisma.advanceAdjustment.findMany({ where: { month, year } }),
    ]);

  let totalIncome = 0;
  let totalExpense = 0; // all cash outflow
  let advanceViaAccounts = 0; // expense txns tagged as "Technician Advance"
  const incomeMap = new Map<string, number>();
  const expenseMap = new Map<string, number>();

  for (const t of txns) {
    const cat = t.category?.name ?? "Uncategorised";
    if (t.type === "INCOME") {
      totalIncome += t.amount;
      incomeMap.set(cat, (incomeMap.get(cat) ?? 0) + t.amount);
    } else {
      totalExpense += t.amount;
      expenseMap.set(cat, (expenseMap.get(cat) ?? 0) + t.amount);
      if (cat === ADVANCE_CATEGORY) advanceViaAccounts += t.amount;
    }
  }

  // Recognised expenses exclude advances (a loan is not an expense until it is
  // adjusted against salary, which is already captured as a salary expense).
  const recognisedExpense = round2(totalExpense - advanceViaAccounts);
  totalIncome = round2(totalIncome);
  totalExpense = round2(totalExpense);

  const netProfit = round2(totalIncome - recognisedExpense);
  const profitMargin = totalIncome > 0 ? round2((netProfit / totalIncome) * 100) : 0;

  const sortDesc = (m: Map<string, number>): CategoryTotal[] =>
    Array.from(m.entries())
      .map(([category, amount]) => ({ category, amount: round2(amount) }))
      .sort((a, b) => b.amount - a.amount);

  const advancesIssuedTotal = round2(advancesIssued.reduce((s, a) => s + a.amount, 0));
  const advancesRecoveredTotal = round2(adjustments.reduce((s, a) => s + a.amount, 0));

  return {
    period: {
      month,
      year,
      monthName: monthStart.toLocaleString("en-IN", { month: "long", timeZone: "UTC" }),
    },
    openingBalance: round2(openingBalance),
    closingBalance: round2(closingBalance),
    totalIncome,
    totalCashOutflow: totalExpense,
    recognisedExpense,
    netProfit,
    isLoss: netProfit < 0,
    profitMargin,
    incomeByCategory: sortDesc(incomeMap),
    expenseByCategory: sortDesc(expenseMap),
    technicians: technicianReport.rows,
    technicianTotals: technicianReport.totals,
    advances: {
      issued: advancesIssuedTotal,
      recovered: advancesRecoveredTotal,
      viaAccounts: round2(advanceViaAccounts),
    },
    generatedAt: new Date().toISOString(),
  };
}
