"use client";

import useSWR from "swr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { ArrowLeft, Printer, User, FileText } from "lucide-react";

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
interface Adjustment { id: string; amount: number; adjustedOn: string; month: number; year: number; source: string; remarks: string | null }
interface Advance {
  id: string;
  issueDate: string;
  amount: number;
  recovered: number;
  outstanding: number;
  status: string;
  remarks: string | null;
  adjustments: Adjustment[];
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

const StatCard = ({ label, value, tone = "default" }: { label: string; value: string; tone?: string }) => {
  const color =
    tone === "income" ? "text-green-700" : tone === "expense" ? "text-red-700" : tone === "accent" ? "text-violet-700" : "text-gray-900";
  return (
    <Card className="border-violet-100">
      <CardContent className="pt-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={`text-lg font-bold ${color}`}>{value}</div>
      </CardContent>
    </Card>
  );
};

export function TechnicianExpenseDetail({
  userId,
  month,
  year,
}: {
  userId: string;
  month: number;
  year: number;
}) {
  const router = useRouter();
  const { data: report, isLoading } = useSWR<{ rows: Row[] }>(
    `/api/reports/technician-expense?month=${month}&year=${year}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const { data: advData } = useSWR<{ advances: Advance[] }>(
    `/api/admin/advances?userId=${userId}`,
    fetcher,
    { revalidateOnFocus: false }
  );

  const row = report?.rows.find((r) => r.userId === userId);
  const advances = advData?.advances ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technician Expense Detail"
        subtitle={`${months[month - 1]} ${year}`}
        icon={User}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => router.back()} className="bg-white text-violet-700">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>
            <Button variant="outline" onClick={() => window.print()} className="bg-white text-violet-700">
              <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="text-center py-10 text-muted-foreground">Loading…</div>
      ) : !row ? (
        <Card className="border-violet-200">
          <CardContent className="py-10 text-center text-muted-foreground">
            No expense activity for this technician in {months[month - 1]} {year}.
            <div className="mt-3">
              <Button asChild variant="outline">
                <Link href="/admin/reports/technician-expense">Back to report</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Technician header */}
          <Card className="border-violet-200">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <div>
                <div className="text-xl font-bold text-violet-900">{row.name}</div>
                <div className="text-sm text-muted-foreground">Employee ID: {row.employeeId}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-muted-foreground">Total Cash Paid</div>
                <div className="text-2xl font-bold text-violet-700">{formatINR(row.totalCashPaid)}</div>
              </div>
            </CardContent>
          </Card>

          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard label="Salary" value={formatINR(row.salary)} />
            <StatCard label="Petrol" value={formatINR(row.petrol)} />
            <StatCard label="Incentive" value={formatINR(row.incentive)} />
            <StatCard label="Other" value={formatINR(row.other)} />
            <StatCard label="Recognised Expense" value={formatINR(row.totalRecognisedExpense)} tone="accent" />
            <StatCard label="Advances Issued" value={formatINR(row.advancesIssued)} tone="expense" />
            <StatCard label="Advances Recovered" value={formatINR(row.advancesRecovered)} tone="income" />
            <StatCard label="Outstanding Advance" value={formatINR(row.outstandingAdvance)} tone="expense" />
          </div>

          {/* Expense transactions */}
          <Card className="border-violet-200">
            <CardHeader>
              <CardTitle className="text-violet-900 flex items-center gap-2">
                <FileText className="h-5 w-5" /> Expense Transactions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {row.transactions.length === 0 ? (
                      <TableRow><TableCell colSpan={5} className="text-center py-6 text-muted-foreground">No transactions</TableCell></TableRow>
                    ) : (
                      row.transactions.map((t) => (
                        <TableRow key={t.id}>
                          <TableCell>{t.date}</TableCell>
                          <TableCell>{t.category ?? "—"}</TableCell>
                          <TableCell>{t.description}</TableCell>
                          <TableCell>{t.paymentMethod ?? "—"}</TableCell>
                          <TableCell className="text-right">{formatINR(t.amount)}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          {/* Advance history */}
          <Card className="border-violet-200">
            <CardHeader>
              <CardTitle className="text-violet-900">Advance History</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {advances.length === 0 ? (
                <div className="text-sm text-muted-foreground">No advances on record.</div>
              ) : (
                advances.map((a) => (
                  <div key={a.id} className="rounded-lg border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm">
                        <span className="font-medium">Issued {a.issueDate}</span> · {formatINR(a.amount)}
                        {a.remarks ? <span className="text-muted-foreground"> · {a.remarks}</span> : null}
                      </div>
                      <div className="flex items-center gap-3 text-sm">
                        <span className="text-green-700">Recovered {formatINR(a.recovered)}</span>
                        <span className="text-red-700">Outstanding {formatINR(a.outstanding)}</span>
                        <Badge variant={a.status === "CLEARED" ? "secondary" : "outline"} className={a.status === "CLEARED" ? "" : "text-red-700 border-red-200"}>
                          {a.status}
                        </Badge>
                      </div>
                    </div>
                    {a.adjustments.length > 0 && (
                      <div className="mt-2 pl-3 border-l-2 border-violet-100 space-y-1">
                        {a.adjustments.map((adj) => (
                          <div key={adj.id} className="text-xs text-muted-foreground">
                            {adj.adjustedOn}: recovered {formatINR(adj.amount)} ({adj.source})
                            {adj.remarks ? ` · ${adj.remarks}` : ""}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
