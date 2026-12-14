import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/money";

// Category names that map to specific report buckets. Anything else that is an
// expense linked to a technician falls into "other".
const SALARY = "Technician Salary";
const PETROL = "Technician Petrol";
const INCENTIVE = "Technician Incentive";

export interface TechnicianExpenseRow {
  userId: string;
  name: string;
  employeeId: string;
  salary: number;
  petrol: number;
  incentive: number;
  other: number;
  advancesIssued: number;
  advancesRecovered: number;
  outstandingAdvance: number;
  totalCashPaid: number; // recognised expenses + advances issued
  totalRecognisedExpense: number; // excludes advances (an advance is a loan, not an expense)
  transactions: Array<{
    id: string;
    date: string;
    category: string | null;
    description: string;
    amount: number;
    paymentMethod: string | null;
  }>;
}

export async function getTechnicianExpenseReport(month: number, year: number) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1)); // exclusive

  const [txns, advancesIssued, adjustments, allAdvances] = await Promise.all([
    // Expense transactions linked to a technician in the month.
    prisma.accountTransaction.findMany({
      where: { type: "EXPENSE", userId: { not: null }, date: { gte: start, lt: end } },
      include: {
        category: { select: { name: true } },
        user: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    }),
    // Advances issued in the month.
    prisma.technicianAdvance.findMany({
      where: { issueDate: { gte: start, lt: end } },
      include: { user: { select: { id: true, firstName: true, lastName: true, employeeId: true } } },
    }),
    // Advance adjustments recorded in the month (join to the advance's technician).
    prisma.advanceAdjustment.findMany({
      where: { month, year },
      include: { advance: { select: { userId: true } } },
    }),
    // Every advance (with adjustments) to compute current outstanding per technician.
    prisma.technicianAdvance.findMany({ include: { adjustments: true } }),
  ]);

  const rows = new Map<string, TechnicianExpenseRow>();
  const ensure = (
    u: { id: string; firstName: string; lastName: string; employeeId: string }
  ): TechnicianExpenseRow => {
    let r = rows.get(u.id);
    if (!r) {
      r = {
        userId: u.id,
        name: `${u.firstName} ${u.lastName}`,
        employeeId: u.employeeId,
        salary: 0,
        petrol: 0,
        incentive: 0,
        other: 0,
        advancesIssued: 0,
        advancesRecovered: 0,
        outstandingAdvance: 0,
        totalCashPaid: 0,
        totalRecognisedExpense: 0,
        transactions: [],
      };
      rows.set(u.id, r);
    }
    return r;
  };

  for (const t of txns) {
    if (!t.user) continue;
    const r = ensure(t.user);
    const cat = t.category?.name ?? null;
    if (cat === SALARY) r.salary += t.amount;
    else if (cat === PETROL) r.petrol += t.amount;
    else if (cat === INCENTIVE) r.incentive += t.amount;
    else r.other += t.amount;
    r.transactions.push({
      id: t.id,
      date: t.date.toISOString().slice(0, 10),
      category: cat,
      description: t.description,
      amount: t.amount,
      paymentMethod: t.paymentMethod,
    });
  }

  for (const a of advancesIssued) {
    if (!a.user) continue;
    const r = ensure(a.user);
    r.advancesIssued += a.amount;
  }

  const recoveredByUser = new Map<string, number>();
  for (const adj of adjustments) {
    const uid = adj.advance.userId;
    recoveredByUser.set(uid, (recoveredByUser.get(uid) ?? 0) + adj.amount);
  }

  const outstandingByUser = new Map<string, number>();
  for (const a of allAdvances) {
    const recovered = a.adjustments.reduce((s, adj) => s + adj.amount, 0);
    outstandingByUser.set(a.userId, (outstandingByUser.get(a.userId) ?? 0) + (a.amount - recovered));
  }

  const result = Array.from(rows.values()).map((r) => {
    r.advancesRecovered = round2(recoveredByUser.get(r.userId) ?? 0);
    r.outstandingAdvance = round2(outstandingByUser.get(r.userId) ?? 0);
    r.salary = round2(r.salary);
    r.petrol = round2(r.petrol);
    r.incentive = round2(r.incentive);
    r.other = round2(r.other);
    r.advancesIssued = round2(r.advancesIssued);
    r.totalRecognisedExpense = round2(r.salary + r.petrol + r.incentive + r.other);
    r.totalCashPaid = round2(r.totalRecognisedExpense + r.advancesIssued);
    return r;
  });

  // Include technicians that only have an outstanding advance (no expenses this month)
  // so the register stays visible — but keep it focused on those with any activity.
  result.sort((a, b) => b.totalCashPaid - a.totalCashPaid);

  const totals = result.reduce(
    (acc, r) => {
      acc.salary += r.salary;
      acc.petrol += r.petrol;
      acc.incentive += r.incentive;
      acc.other += r.other;
      acc.advancesIssued += r.advancesIssued;
      acc.advancesRecovered += r.advancesRecovered;
      acc.totalRecognisedExpense += r.totalRecognisedExpense;
      acc.totalCashPaid += r.totalCashPaid;
      return acc;
    },
    {
      salary: 0,
      petrol: 0,
      incentive: 0,
      other: 0,
      advancesIssued: 0,
      advancesRecovered: 0,
      totalRecognisedExpense: 0,
      totalCashPaid: 0,
    }
  );
  (Object.keys(totals) as Array<keyof typeof totals>).forEach((k) => (totals[k] = round2(totals[k])));

  return { rows: result, totals };
}
