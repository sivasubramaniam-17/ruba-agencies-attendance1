"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

interface CategoryTotal { category: string; amount: number }
interface TechRow {
  userId: string; name: string;
  salary: number; petrol: number; incentive: number; other: number;
  advancesIssued: number; totalRecognisedExpense: number;
}
interface Report {
  company: { name: string; address?: string | null; phone?: string | null; email?: string | null };
  period: { month: number; year: number; monthName: string };
  openingBalance: number; closingBalance: number;
  totalIncome: number; totalCashOutflow: number; recognisedExpense: number;
  netProfit: number; isLoss: boolean; profitMargin: number;
  incomeByCategory: CategoryTotal[]; expenseByCategory: CategoryTotal[];
  technicians: TechRow[];
  advances: { issued: number; recovered: number; viaAccounts: number };
  generatedAt: string;
}

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0);

function StatementView() {
  const params = useSearchParams();
  const month = params.get("month");
  const year = params.get("year");
  const [data, setData] = useState<(Report & { company: Report["company"] }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!month || !year) {
      setError("Missing month or year.");
      return;
    }
    (async () => {
      try {
        // Financial figures + company details (settings) in parallel.
        const [repRes, setRes] = await Promise.all([
          fetch(`/api/reports/financial?month=${month}&year=${year}`),
          fetch("/api/admin/settings"),
        ]);
        if (!repRes.ok) {
          const e = await repRes.json();
          setError(e.error || "Failed to load report");
          return;
        }
        const rep = await repRes.json();
        const set = setRes.ok ? await setRes.json() : { settings: {} };
        const s = set.settings || {};
        setData({
          ...rep,
          company: {
            name: s.companyName || "Ruba Agencies",
            address: s.companyAddress,
            phone: s.companyPhone,
            email: s.companyEmail,
          },
        });
      } catch {
        setError("Failed to load report");
      }
    })();
  }, [month, year]);

  if (error) return <div className="p-8 text-red-600">{error}</div>;
  if (!data) return <div className="p-8 text-gray-500">Loading statement…</div>;

  return (
    <div className="statement">
      <div className="toolbar no-print">
        <button onClick={() => window.print()}>Print / Save as PDF</button>
      </div>

      <div className="sheet">
        <header className="head">
          <img src="/logo.png" alt="" className="logo" />
          <div className="head-text">
            <h1>{data.company.name}</h1>
            {data.company.address && <p>{data.company.address}</p>}
            <p>{[data.company.phone, data.company.email].filter(Boolean).join(" · ")}</p>
          </div>
        </header>

        <h2 className="title">Monthly Financial Statement — {data.period.monthName} {data.period.year}</h2>

        {/* Summary */}
        <table className="kv big">
          <tbody>
            <tr><td>Opening Balance</td><td className="num">{inr(data.openingBalance)}</td></tr>
            <tr><td>Total Income</td><td className="num">{inr(data.totalIncome)}</td></tr>
            <tr><td>Total Recognised Expenses</td><td className="num">- {inr(data.recognisedExpense)}</td></tr>
            <tr className={data.isLoss ? "loss" : "profit"}>
              <td>Net {data.isLoss ? "Loss" : "Profit"} ({data.profitMargin.toFixed(1)}% margin)</td>
              <td className="num">{inr(Math.abs(data.netProfit))}</td>
            </tr>
            <tr><td>Closing Balance</td><td className="num">{inr(data.closingBalance)}</td></tr>
          </tbody>
        </table>

        <div className="two-col">
          <div>
            <h3>Income Breakdown</h3>
            <table className="grid">
              <thead><tr><th>Category</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {data.incomeByCategory.length === 0 ? (
                  <tr><td colSpan={2} className="empty">No income</td></tr>
                ) : data.incomeByCategory.map((c) => (
                  <tr key={c.category}><td>{c.category}</td><td className="num">{inr(c.amount)}</td></tr>
                ))}
                <tr className="tot"><td>Total</td><td className="num">{inr(data.totalIncome)}</td></tr>
              </tbody>
            </table>
          </div>
          <div>
            <h3>Expense Breakdown</h3>
            <table className="grid">
              <thead><tr><th>Category</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {data.expenseByCategory.length === 0 ? (
                  <tr><td colSpan={2} className="empty">No expenses</td></tr>
                ) : data.expenseByCategory.map((c) => (
                  <tr key={c.category}><td>{c.category}</td><td className="num">{inr(c.amount)}</td></tr>
                ))}
                <tr className="tot"><td>Total Cash Outflow</td><td className="num">{inr(data.totalCashOutflow)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <h3>Technician-wise Expenses</h3>
        <table className="grid">
          <thead>
            <tr>
              <th>Technician</th><th className="num">Salary</th><th className="num">Petrol</th>
              <th className="num">Incentive</th><th className="num">Other</th>
              <th className="num">Advances</th><th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {data.technicians.length === 0 ? (
              <tr><td colSpan={7} className="empty">No technician expenses</td></tr>
            ) : data.technicians.map((t) => (
              <tr key={t.userId}>
                <td>{t.name}</td>
                <td className="num">{inr(t.salary)}</td>
                <td className="num">{inr(t.petrol)}</td>
                <td className="num">{inr(t.incentive)}</td>
                <td className="num">{inr(t.other)}</td>
                <td className="num">{inr(t.advancesIssued)}</td>
                <td className="num">{inr(t.totalRecognisedExpense)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="kv">
          <tbody>
            <tr><td>Advances Issued (this month)</td><td className="num">{inr(data.advances.issued)}</td></tr>
            <tr><td>Advances Recovered (this month)</td><td className="num">{inr(data.advances.recovered)}</td></tr>
          </tbody>
        </table>
        <p className="note">Advances are loans and are not included in recognised expenses or net profit.</p>

        <div className="footer">
          <div>Generated: {new Date(data.generatedAt).toLocaleDateString("en-IN")}</div>
          <div className="sign"><div className="line" />Authorised Signature</div>
        </div>
      </div>

      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; background: #f3f4f6; }
        .statement { font-family: Arial, Helvetica, sans-serif; color: #111; }
        .toolbar { padding: 12px; text-align: center; }
        .toolbar button { background: #7c3aed; color: #fff; border: 0; padding: 10px 20px; border-radius: 8px; font-size: 14px; cursor: pointer; }
        .sheet { width: 210mm; min-height: 297mm; margin: 0 auto 24px; padding: 16mm 14mm; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.15); }
        .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #7c3aed; padding-bottom: 10px; }
        .logo { height: 56px; width: 56px; object-fit: contain; }
        .head-text h1 { margin: 0; font-size: 20px; color: #4c1d95; }
        .head-text p { margin: 2px 0; font-size: 11px; color: #555; }
        .title { font-size: 15px; text-align: center; margin: 14px 0; }
        h3 { font-size: 13px; color: #4c1d95; margin: 16px 0 6px; }
        table.kv { width: 100%; border-collapse: collapse; font-size: 12px; }
        table.kv td { padding: 5px 6px; border-bottom: 1px solid #eee; }
        table.kv.big td { font-size: 13px; }
        table.kv tr.profit td { background: #ecfdf5; color: #065f46; font-weight: bold; }
        table.kv tr.loss td { background: #fef2f2; color: #991b1b; font-weight: bold; }
        .two-col { display: flex; gap: 20px; }
        .two-col > div { flex: 1; }
        table.grid { width: 100%; border-collapse: collapse; font-size: 11px; }
        table.grid th, table.grid td { border: 1px solid #ddd; padding: 4px 6px; }
        table.grid thead th { background: #f3e8ff; color: #4c1d95; }
        table.grid tr.tot td { font-weight: bold; background: #faf5ff; }
        td.num, th.num { text-align: right; white-space: nowrap; }
        td.empty { text-align: center; color: #888; }
        .note { font-size: 10.5px; color: #666; margin-top: 4px; }
        .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 40px; font-size: 12px; }
        .sign .line { border-top: 1px solid #333; width: 180px; margin-bottom: 4px; }
        @media print {
          body { background: #fff; }
          .no-print { display: none !important; }
          .sheet { box-shadow: none; margin: 0; width: auto; min-height: auto; padding: 0; }
          table.grid thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
        }
        @page { size: A4; margin: 12mm; }
      `}</style>
    </div>
  );
}

export default function FinancialStatementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-gray-500">Loading…</div>}>
      <StatementView />
    </Suspense>
  );
}
