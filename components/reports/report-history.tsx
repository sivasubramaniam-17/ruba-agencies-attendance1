"use client";

import { useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useSession } from "next-auth/react";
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
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { History, RefreshCw } from "lucide-react";

interface Snapshot {
  id: string;
  month: number;
  year: number;
  totalIncome: number;
  recognisedExpense: number;
  netProfit: number;
  profitMargin: number;
  closingBalance: number;
  status: string;
  error: string | null;
  revision: number;
  generatedBy: string | null;
  generatedAt: string | null;
}

const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export function ReportHistory() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { toast } = useToast();
  const { data, mutate, isLoading } = useSWR<{ reports: Snapshot[] }>("/api/reports/history", fetcher, {
    revalidateOnFocus: false,
  });
  const reports = data?.reports ?? [];
  const [busy, setBusy] = useState<string | null>(null);

  const now = new Date();
  const regenerate = async (month: number, year: number) => {
    setBusy(`${year}-${month}`);
    try {
      const res = await fetch("/api/reports/financial/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year }),
      });
      if (res.ok) {
        toast({ title: "Generated", description: `${months[month - 1]} ${year} report updated` });
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Report History"
        subtitle="Automatically generated monthly financial snapshots"
        icon={History}
        actions={
          isAdmin && (
            <Button
              onClick={() => regenerate(now.getMonth() === 0 ? 12 : now.getMonth(), now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear())}
              disabled={busy !== null}
              className="bg-white font-semibold text-violet-700 hover:bg-violet-50"
            >
              <RefreshCw className="mr-2 h-4 w-4" /> Generate Last Month
            </Button>
          )
        }
      />

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Generated Reports</CardTitle></CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Income</TableHead>
                  <TableHead className="text-right">Expenses</TableHead>
                  <TableHead className="text-right">Net P/L</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Generated</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : reports.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">No reports generated yet</TableCell></TableRow>
                ) : (
                  reports.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{months[r.month - 1]} {r.year}</TableCell>
                      <TableCell className="text-right text-green-700">{formatINR(r.totalIncome)}</TableCell>
                      <TableCell className="text-right text-red-700">{formatINR(r.recognisedExpense)}</TableCell>
                      <TableCell className={`text-right font-medium ${r.netProfit < 0 ? "text-red-700" : "text-green-700"}`}>
                        {formatINR(r.netProfit)}
                      </TableCell>
                      <TableCell className="text-right">{r.profitMargin.toFixed(1)}%</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            r.status === "GENERATED" ? "text-green-700 border-green-200"
                            : r.status === "FAILED" ? "text-red-700 border-red-200"
                            : "text-amber-700 border-amber-200"
                          }
                        >
                          {r.status}
                        </Badge>
                        {r.revision > 1 && <span className="ml-1 text-xs text-muted-foreground">v{r.revision}</span>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.generatedAt ? new Date(r.generatedAt).toLocaleString("en-IN") : "—"}
                        {r.generatedBy ? <span className="block text-xs">by {r.generatedBy === "cron" || r.generatedBy === "cron-backfill" ? "system" : "admin"}</span> : null}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button asChild variant="outline" size="sm" className="mr-2">
                          <Link href={`/admin/reports/financial?month=${r.month}&year=${r.year}`}>View</Link>
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busy === `${r.year}-${r.month}`}
                            onClick={() => regenerate(r.month, r.year)}
                          >
                            <RefreshCw className="h-4 w-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
