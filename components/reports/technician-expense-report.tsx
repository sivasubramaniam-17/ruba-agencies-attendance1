"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
import { Users, Printer } from "lucide-react";

interface Txn { id: string; date: string; category: string | null; description: string; amount: number; paymentMethod: string | null }
interface Row {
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
  totalCashPaid: number;
  totalRecognisedExpense: number;
  transactions: Txn[];
}
interface Report { rows: Row[]; totals: Omit<Row, "userId" | "name" | "employeeId" | "transactions" | "outstandingAdvance"> }

const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function TechnicianExpenseReport() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());

  const { data, isLoading } = useSWR<Report>(
    `/api/reports/technician-expense?month=${month}&year=${year}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const rows = data?.rows ?? [];
  const totals = data?.totals;
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technician Expense Report"
        subtitle="Monthly salary, petrol, incentive and advances per technician"
        icon={Users}
        actions={
          <Button variant="outline" onClick={() => window.print()} className="bg-white text-violet-700">
            <Printer className="mr-2 h-4 w-4" /> Print
          </Button>
        }
      />

      <Card className="border-violet-200">
        <CardHeader>
          <CardTitle className="text-violet-900 flex flex-wrap items-center gap-3">
            <span className="mr-auto">{months[month - 1]} {year}</span>
            <div className="flex items-end gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Month</Label>
                <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {months.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Year</Label>
                <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardTitle>
        </CardHeader>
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
                  <TableHead className="text-right">Adv. Issued</TableHead>
                  <TableHead className="text-right">Adv. Recovered</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead className="text-right">Total Cash Paid</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : rows.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-6 text-muted-foreground">No technician expenses for this month</TableCell></TableRow>
                ) : (
                  rows.map((r) => (
                    <TableRow key={r.userId}>
                      <TableCell className="font-medium">{r.name}<span className="block text-xs text-muted-foreground">{r.employeeId}</span></TableCell>
                      <TableCell className="text-right">{formatINR(r.salary)}</TableCell>
                      <TableCell className="text-right">{formatINR(r.petrol)}</TableCell>
                      <TableCell className="text-right">{formatINR(r.incentive)}</TableCell>
                      <TableCell className="text-right">{formatINR(r.other)}</TableCell>
                      <TableCell className="text-right">{formatINR(r.advancesIssued)}</TableCell>
                      <TableCell className="text-right text-green-700">{formatINR(r.advancesRecovered)}</TableCell>
                      <TableCell className="text-right text-red-700">{formatINR(r.outstandingAdvance)}</TableCell>
                      <TableCell className="text-right font-medium">{formatINR(r.totalCashPaid)}</TableCell>
                      <TableCell className="text-right">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/admin/reports/technician-expense/${r.userId}?month=${month}&year=${year}`}>
                            View
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {totals && rows.length > 0 && (
            <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
              <div><div className="text-xs text-muted-foreground">Total Salary</div><div className="font-bold">{formatINR(totals.salary)}</div></div>
              <div><div className="text-xs text-muted-foreground">Total Petrol</div><div className="font-bold">{formatINR(totals.petrol)}</div></div>
              <div><div className="text-xs text-muted-foreground">Total Incentive</div><div className="font-bold">{formatINR(totals.incentive)}</div></div>
              <div><div className="text-xs text-muted-foreground">Advances Issued</div><div className="font-bold">{formatINR(totals.advancesIssued)}</div></div>
              <div><div className="text-xs text-muted-foreground">Recognised Expense</div><div className="font-bold text-violet-700">{formatINR(totals.totalRecognisedExpense)}</div></div>
              <div><div className="text-xs text-muted-foreground">Total Cash Paid</div><div className="font-bold text-violet-700">{formatINR(totals.totalCashPaid)}</div></div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
