"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { formatINR } from "@/lib/money";
import { TrendingUp, Printer, Download } from "lucide-react";

interface CategoryTotal { category: string; amount: number }
interface TechRow {
  userId: string; name: string; employeeId: string;
  salary: number; petrol: number; incentive: number; other: number;
  advancesIssued: number; advancesRecovered: number; outstandingAdvance: number;
  totalCashPaid: number; totalRecognisedExpense: number;
}
interface Report {
  period: { month: number; year: number; monthName: string };
  openingBalance: number; closingBalance: number;
  totalIncome: number; totalCashOutflow: number; recognisedExpense: number;
  netProfit: number; isLoss: boolean; profitMargin: number;
  incomeByCategory: CategoryTotal[]; expenseByCategory: CategoryTotal[];
  technicians: TechRow[];
  advances: { issued: number; recovered: number; viaAccounts: number };
  generatedAt: string;
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const Stat = ({ label, value, tone = "default", big = false }: { label: string; value: string; tone?: string; big?: boolean }) => {
  const color = tone === "income" ? "text-green-700" : tone === "expense" ? "text-red-700" : tone === "accent" ? "text-violet-700" : "text-gray-900";
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`font-bold ${big ? "text-2xl" : "text-lg"} ${color}`}>{value}</div>
    </div>
  );
};

export function FinancialReport({
  initialMonth,
  initialYear,
}: {
  initialMonth?: number;
  initialYear?: number;
} = {}) {
  const now = new Date();
  const [month, setMonth] = useState(initialMonth || now.getMonth() + 1);
  const [year, setYear] = useState(initialYear || now.getFullYear());

  const { data, isLoading } = useSWR<Report>(
    `/api/reports/financial?month=${month}&year=${year}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  const exportCSV = () => {
    if (!data) return;
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines: string[] = [];
    lines.push(esc(`Financial Report — ${data.period.monthName} ${data.period.year}`));
    lines.push("");
    lines.push([esc("Opening Balance"), data.openingBalance].join(","));
    lines.push([esc("Total Income"), data.totalIncome].join(","));
    lines.push([esc("Recognised Expenses"), data.recognisedExpense].join(","));
    lines.push([esc(data.isLoss ? "Net Loss" : "Net Profit"), data.netProfit].join(","));
    lines.push([esc("Profit Margin %"), data.profitMargin].join(","));
    lines.push([esc("Closing Balance"), data.closingBalance].join(","));
    lines.push("");
    lines.push(esc("Income Breakdown"));
    data.incomeByCategory.forEach((c) => lines.push([esc(c.category), c.amount].join(",")));
    lines.push("");
    lines.push(esc("Expense Breakdown"));
    data.expenseByCategory.forEach((c) => lines.push([esc(c.category), c.amount].join(",")));
    lines.push("");
    lines.push(["Technician", "Salary", "Petrol", "Incentive", "Other", "Advances", "Total Expense"].map(esc).join(","));
    data.technicians.forEach((t) =>
      lines.push([esc(t.name), t.salary, t.petrol, t.incentive, t.other, t.advancesIssued, t.totalRecognisedExpense].join(","))
    );

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `financial-report-${data.period.year}-${String(data.period.month).padStart(2, "0")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const CategoryTable = ({ title, rows, tone }: { title: string; rows: CategoryTotal[]; tone: string }) => (
    <Card className="border-violet-200">
      <CardHeader><CardTitle className="text-violet-900">{title}</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="text-sm text-muted-foreground py-4">None</div>
        ) : (
          <Table>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.category}>
                  <TableCell>{r.category}</TableCell>
                  <TableCell className={`text-right font-medium ${tone}`}>{formatINR(r.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Financial Report"
        subtitle="Profit & Loss from recorded transactions"
        icon={TrendingUp}
        actions={
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-white/90">Month</Label>
              <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                <SelectTrigger className="w-36 bg-white text-violet-700"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {months.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-white/90">Year</Label>
              <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                <SelectTrigger className="w-24 bg-white text-violet-700"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={exportCSV} className="bg-white text-violet-700">
              <Download className="mr-2 h-4 w-4" /> CSV
            </Button>
            <Button
              variant="outline"
              onClick={() => window.open(`/print/financial-statement?month=${month}&year=${year}`, "_blank")}
              className="bg-white text-violet-700"
            >
              <Printer className="mr-2 h-4 w-4" /> Print Statement
            </Button>
          </div>
        }
      />

      {isLoading || !data ? (
        <div className="text-center py-10 text-muted-foreground">Loading…</div>
      ) : (
        <>
          {/* Summary */}
          <Card className="border-violet-200">
            <CardHeader>
              <CardTitle className="text-violet-900">{data.period.monthName} {data.period.year} — Summary</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Stat label="Opening Balance" value={formatINR(data.openingBalance)} />
              <Stat label="Total Income" value={formatINR(data.totalIncome)} tone="income" />
              <Stat label="Total Recognised Expenses" value={formatINR(data.recognisedExpense)} tone="expense" />
              <Stat label="Closing Balance" value={formatINR(data.closingBalance)} tone="accent" />
              <Stat label="Cash Outflow (incl. advances)" value={formatINR(data.totalCashOutflow)} />
              <Stat label="Advances Issued" value={formatINR(data.advances.issued)} />
              <Stat label="Advances Recovered" value={formatINR(data.advances.recovered)} tone="income" />
              <Stat label="Profit Margin" value={`${data.profitMargin.toFixed(1)}%`} tone="accent" />
            </CardContent>
          </Card>

          {/* Net profit / loss highlight */}
          <Card className={data.isLoss ? "border-red-300 bg-red-50" : "border-green-300 bg-green-50"}>
            <CardContent className="flex items-center justify-between pt-6">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-gray-900">Net {data.isLoss ? "Loss" : "Profit"}</span>
                <Badge variant="outline">{data.profitMargin.toFixed(1)}% margin</Badge>
              </div>
              <div className={`text-3xl font-bold ${data.isLoss ? "text-red-700" : "text-green-700"}`}>
                {formatINR(Math.abs(data.netProfit))}
              </div>
            </CardContent>
          </Card>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <CategoryTable title="Income Breakdown" rows={data.incomeByCategory} tone="text-green-700" />
            <CategoryTable title="Expense Breakdown" rows={data.expenseByCategory} tone="text-red-700" />
          </div>

          {/* Technician breakdown */}
          <Card className="border-violet-200">
            <CardHeader><CardTitle className="text-violet-900">Technician-wise Breakdown</CardTitle></CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Technician</TableHead>
                      <TableHead className="text-right">Salary</TableHead>
                      <TableHead className="text-right">Petrol</TableHead>
                      <TableHead className="text-right">Incentive</TableHead>
                      <TableHead className="text-right">Other</TableHead>
                      <TableHead className="text-right">Advances</TableHead>
                      <TableHead className="text-right">Total Expense</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.technicians.length === 0 ? (
                      <TableRow><TableCell colSpan={7} className="text-center py-6 text-muted-foreground">No technician expenses</TableCell></TableRow>
                    ) : (
                      data.technicians.map((t) => (
                        <TableRow key={t.userId}>
                          <TableCell className="font-medium">{t.name}</TableCell>
                          <TableCell className="text-right">{formatINR(t.salary)}</TableCell>
                          <TableCell className="text-right">{formatINR(t.petrol)}</TableCell>
                          <TableCell className="text-right">{formatINR(t.incentive)}</TableCell>
                          <TableCell className="text-right">{formatINR(t.other)}</TableCell>
                          <TableCell className="text-right">{formatINR(t.advancesIssued)}</TableCell>
                          <TableCell className="text-right font-medium">{formatINR(t.totalRecognisedExpense)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Advances are shown separately and are <b>not</b> included in recognised expenses or net profit — an advance is a loan, not an expense.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
