"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

interface StatementDay {
  date: string;
  day: string;
  checkIn: string;
  checkOut: string;
  workingHours: number | null;
  lateMinutes: number;
  status: string;
  deduction: number;
  remarks: string;
}

interface Statement {
  company: { name: string; address?: string | null; phone?: string | null; email?: string | null };
  employee: {
    name: string;
    employeeId: string;
    department: string;
    position: string;
    baseSalary: number;
  };
  period: { month: number; year: number; monthName: string };
  generatedAt: string;
  days: StatementDay[];
  summary: {
    baseSalary: number;
    workingDays: number;
    presentDays: number;
    halfDays: number;
    absentDays: number;
    leaveDays: number;
    lateCount: number;
    lateDeductions: number;
    halfDayDeductions: number;
    absentDeductions: number;
    sandwichDeductions: number;
    leaveDeductions: number;
    totalDeductions: number;
    incentiveAmount: number;
    finalPayable: number;
    incentiveRemarks: string | null;
  };
}

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);

function StatementView() {
  const params = useSearchParams();
  const userId = params.get("userId");
  const month = params.get("month");
  const year = params.get("year");

  const [data, setData] = useState<Statement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !month || !year) {
      setError("Missing userId, month or year.");
      return;
    }
    (async () => {
      try {
        const res = await fetch(
          `/api/admin/payroll/statement?userId=${userId}&month=${month}&year=${year}`
        );
        if (!res.ok) {
          const e = await res.json();
          setError(e.error || "Failed to load statement");
          return;
        }
        setData(await res.json());
      } catch {
        setError("Failed to load statement");
      }
    })();
  }, [userId, month, year]);

  if (error) {
    return <div className="p-8 text-red-600">{error}</div>;
  }
  if (!data) {
    return <div className="p-8 text-gray-500">Loading statement…</div>;
  }

  const s = data.summary;
  const rows: Array<[string, string]> = [
    ["Basic Salary", inr(s.baseSalary)],
    ["Total Working Days", String(s.workingDays)],
    ["Present Days", String(s.presentDays)],
    ["Half Days", String(s.halfDays)],
    ["Leave Days", String(s.leaveDays)],
    ["Absent Days", String(s.absentDays)],
    ["Late Attendance Days", String(s.lateCount)],
  ];
  const deductionRows: Array<[string, string]> = [
    ["Late Deductions", `- ${inr(s.lateDeductions)}`],
    ["Half-Day Deductions", `- ${inr(s.halfDayDeductions)}`],
    ["Absent Deductions", `- ${inr(s.absentDeductions)}`],
    ["Sunday/Adjacent Deductions", `- ${inr(s.sandwichDeductions)}`],
    ["Unpaid Leave Deductions", `- ${inr(s.leaveDeductions)}`],
    ["Total Deductions", `- ${inr(s.totalDeductions)}`],
  ];

  return (
    <div className="statement">
      {/* No-print toolbar */}
      <div className="toolbar no-print">
        <button onClick={() => window.print()}>Print / Save as PDF</button>
      </div>

      <div className="sheet">
        {/* Header */}
        <header className="head">
          <img src="/logo.png" alt="" className="logo" />
          <div className="head-text">
            <h1>{data.company.name}</h1>
            {data.company.address && <p>{data.company.address}</p>}
            <p>
              {[data.company.phone, data.company.email].filter(Boolean).join(" · ")}
            </p>
          </div>
        </header>

        <h2 className="title">
          Monthly Attendance &amp; Salary Statement — {data.period.monthName} {data.period.year}
        </h2>

        {/* Employee details */}
        <section className="meta">
          <div>
            <span>Technician:</span> <b>{data.employee.name}</b>
          </div>
          <div>
            <span>Employee ID:</span> <b>{data.employee.employeeId}</b>
          </div>
          <div>
            <span>Designation:</span> <b>{data.employee.position}</b>
          </div>
          <div>
            <span>Department:</span> <b>{data.employee.department}</b>
          </div>
          <div>
            <span>Generated:</span>{" "}
            <b>{new Date(data.generatedAt).toLocaleDateString("en-IN")}</b>
          </div>
        </section>

        {/* Day-wise table */}
        <table className="grid">
          <thead>
            <tr>
              <th>Date</th>
              <th>Day</th>
              <th>In</th>
              <th>Out</th>
              <th>Hours</th>
              <th>Late (min)</th>
              <th>Status</th>
              <th>Deduction</th>
              <th>Remarks</th>
            </tr>
          </thead>
          <tbody>
            {data.days.map((d) => (
              <tr key={d.date}>
                <td>{d.date.slice(8)}/{d.date.slice(5, 7)}</td>
                <td>{d.day.slice(0, 3)}</td>
                <td>{d.checkIn}</td>
                <td>{d.checkOut}</td>
                <td>{d.workingHours != null ? d.workingHours.toFixed(1) : "—"}</td>
                <td>{d.lateMinutes || "—"}</td>
                <td>{d.status}</td>
                <td className="num">{d.deduction ? inr(d.deduction) : "—"}</td>
                <td className="rem">{d.remarks}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Summary */}
        <section className="summary">
          <div className="summary-col">
            <h3>Attendance Summary</h3>
            <table className="kv">
              <tbody>
                {rows.map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td className="num">{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="summary-col">
            <h3>Salary Summary</h3>
            <table className="kv">
              <tbody>
                <tr>
                  <td>Basic Salary</td>
                  <td className="num">{inr(s.baseSalary)}</td>
                </tr>
                {deductionRows.map(([k, v]) => (
                  <tr key={k} className={k === "Total Deductions" ? "total" : ""}>
                    <td>{k}</td>
                    <td className="num">{v}</td>
                  </tr>
                ))}
                <tr>
                  <td>Monthly Incentive</td>
                  <td className="num">+ {inr(s.incentiveAmount)}</td>
                </tr>
                <tr className="grand">
                  <td>Net Payable Salary</td>
                  <td className="num">{inr(s.finalPayable)}</td>
                </tr>
              </tbody>
            </table>
            {s.incentiveRemarks && <p className="note">Incentive note: {s.incentiveRemarks}</p>}
          </div>
        </section>

        {/* Signatures */}
        <section className="signs">
          <div>
            <div className="line" />
            Employee Signature
          </div>
          <div>
            <div className="line" />
            Authorised Signature
          </div>
        </section>
      </div>

      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; background: #f3f4f6; }
        .statement { font-family: Arial, Helvetica, sans-serif; color: #111; }
        .toolbar { padding: 12px; text-align: center; }
        .toolbar button {
          background: #7c3aed; color: #fff; border: 0; padding: 10px 20px;
          border-radius: 8px; font-size: 14px; cursor: pointer;
        }
        .sheet {
          width: 210mm; min-height: 297mm; margin: 0 auto 24px; padding: 16mm 14mm;
          background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.15);
        }
        .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #7c3aed; padding-bottom: 10px; }
        .logo { height: 56px; width: 56px; object-fit: contain; }
        .head-text h1 { margin: 0; font-size: 20px; color: #4c1d95; }
        .head-text p { margin: 2px 0; font-size: 11px; color: #555; }
        .title { font-size: 14px; text-align: center; margin: 14px 0; color: #111; }
        .meta { display: flex; flex-wrap: wrap; gap: 6px 24px; font-size: 12px; margin-bottom: 12px; }
        .meta span { color: #666; }
        table.grid { width: 100%; border-collapse: collapse; font-size: 10.5px; }
        table.grid th, table.grid td { border: 1px solid #ddd; padding: 3px 5px; text-align: center; }
        table.grid thead th { background: #f3e8ff; color: #4c1d95; }
        table.grid td.rem { text-align: left; max-width: 120px; }
        td.num, th.num { text-align: right; white-space: nowrap; }
        .summary { display: flex; gap: 24px; margin-top: 16px; }
        .summary-col { flex: 1; }
        .summary-col h3 { font-size: 13px; color: #4c1d95; margin: 0 0 6px; }
        table.kv { width: 100%; border-collapse: collapse; font-size: 12px; }
        table.kv td { padding: 4px 6px; border-bottom: 1px solid #eee; }
        table.kv tr.total td { font-weight: bold; border-top: 1px solid #ccc; }
        table.kv tr.grand td { font-weight: bold; font-size: 13px; background: #ecfdf5; color: #065f46; }
        .note { font-size: 11px; color: #666; margin-top: 6px; }
        .signs { display: flex; justify-content: space-between; margin-top: 48px; font-size: 12px; }
        .signs .line { border-top: 1px solid #333; width: 180px; margin-bottom: 4px; }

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

export default function SalaryStatementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-gray-500">Loading…</div>}>
      <StatementView />
    </Suspense>
  );
}
