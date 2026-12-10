import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/money";

// Accounting days are stored at UTC midnight so a plain YYYY-MM-DD maps to one
// unambiguous instant regardless of server timezone.
export function toDayUTC(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00.000Z`);
}

export function dayStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Current date in the business timezone (Asia/Kolkata), as YYYY-MM-DD.
export function todayStrIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

const signed = (t: { type: string; amount: number }) =>
  t.type === "INCOME" ? t.amount : -t.amount;

export async function getOpeningAnchor() {
  return prisma.openingBalance.findFirst({ orderBy: { startDate: "asc" } });
}

// Opening balance for a given day = anchor amount + net of every transaction
// strictly before that day (and on/after the anchor's start date). Empty days
// carry the previous balance forward automatically because nothing is added.
// Uses a DB-side grouped aggregate so it stays fast regardless of history size.
export async function computeOpeningForDate(dateUTC: Date): Promise<number> {
  const anchor = await getOpeningAnchor();
  const anchorAmount = anchor?.amount ?? 0;
  const anchorDate = anchor?.startDate;

  const grouped = await prisma.accountTransaction.groupBy({
    by: ["type"],
    where: {
      date: {
        lt: dateUTC,
        ...(anchorDate ? { gte: anchorDate } : {}),
      },
    },
    _sum: { amount: true },
  });

  let net = 0;
  for (const g of grouped) {
    net += g.type === "INCOME" ? g._sum.amount ?? 0 : -(g._sum.amount ?? 0);
  }
  return round2(anchorAmount + net);
}

// Full ledger for one day: opening, ordered rows with a running balance, totals,
// and the closing balance. Deterministic order = (createdAt, id).
export async function getDayLedger(dateStr: string) {
  const dateUTC = toDayUTC(dateStr);
  const opening = await computeOpeningForDate(dateUTC);

  const txns = await prisma.accountTransaction.findMany({
    where: { date: dateUTC },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      category: { select: { id: true, name: true, type: true } },
      user: { select: { id: true, firstName: true, lastName: true, employeeId: true } },
    },
  });

  let running = opening;
  let totalIncome = 0;
  let totalExpense = 0;
  const rows = txns.map((t, i) => {
    running = round2(running + signed(t));
    if (t.type === "INCOME") totalIncome += t.amount;
    else totalExpense += t.amount;
    return {
      serial: i + 1,
      id: t.id,
      date: dayStr(t.date),
      type: t.type,
      category: t.category,
      description: t.description,
      amount: t.amount,
      income: t.type === "INCOME" ? t.amount : 0,
      expense: t.type === "EXPENSE" ? t.amount : 0,
      user: t.user,
      paymentMethod: t.paymentMethod,
      referenceNo: t.referenceNo,
      remarks: t.remarks,
      runningBalance: running,
    };
  });

  return {
    date: dateStr,
    opening,
    rows,
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    closing: round2(opening + totalIncome - totalExpense),
  };
}

// Income / expense totals over an inclusive date range [startStr, endStr].
export async function getRangeTotals(startStr: string, endStr: string) {
  const gte = toDayUTC(startStr);
  // inclusive end: use < (end + 1 day)
  const end = toDayUTC(endStr);
  const lt = new Date(end.getTime() + 24 * 60 * 60 * 1000);

  const grouped = await prisma.accountTransaction.groupBy({
    by: ["type"],
    where: { date: { gte, lt } },
    _sum: { amount: true },
  });

  let totalIncome = 0;
  let totalExpense = 0;
  for (const g of grouped) {
    if (g.type === "INCOME") totalIncome = g._sum.amount ?? 0;
    else totalExpense = g._sum.amount ?? 0;
  }
  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    net: round2(totalIncome - totalExpense),
  };
}
