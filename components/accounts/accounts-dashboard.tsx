"use client";

import { useEffect, useState, useCallback } from "react";
import useSWR from "swr";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { Wallet, TrendingUp, TrendingDown, BookOpen, Settings2 } from "lucide-react";

interface DashboardData {
  today: { date: string; opening: number; income: number; expense: number; closing: number };
  month: { income: number; expense: number; profit: number };
  range: { label: string; start: string; end: string; totalIncome: number; totalExpense: number; net: number };
  recent: Array<{
    id: string;
    date: string;
    type: "INCOME" | "EXPENSE";
    description: string;
    amount: number;
    category?: { name: string } | null;
    user?: { firstName: string; lastName: string } | null;
  }>;
}

const Stat = ({ label, value, tone = "default" }: { label: string; value: string; tone?: string }) => {
  const color =
    tone === "income" ? "text-green-700" : tone === "expense" ? "text-red-700" : tone === "profit" ? "text-violet-700" : "text-gray-900";
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`text-lg font-bold ${color}`}>{value}</div>
    </div>
  );
};

export function AccountsDashboard() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const { toast } = useToast();

  const [range, setRange] = useState("month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const query =
    range === "custom" && customStart && customEnd
      ? `range=custom&start=${customStart}&end=${customEnd}`
      : `range=${range}`;

  const { data, isLoading, mutate } = useSWR<DashboardData>(
    `/api/accounts/dashboard?${query}`,
    { revalidateOnFocus: false }
  );

  // Opening balance setup
  const { data: obData, mutate: mutateOB } = useSWR<{ openingBalance: { amount: number; startDate: string } | null }>(
    "/api/accounts/opening-balance",
    { revalidateOnFocus: false }
  );
  const [obOpen, setObOpen] = useState(false);
  const [obDate, setObDate] = useState("");
  const [obAmount, setObAmount] = useState("");
  const [obRemarks, setObRemarks] = useState("");

  const saveOpeningBalance = useCallback(async () => {
    const res = await fetch("/api/accounts/opening-balance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: obDate, amount: obAmount, remarks: obRemarks }),
    });
    if (res.ok) {
      toast({ title: "Saved", description: "Opening balance updated" });
      setObOpen(false);
      mutateOB();
      mutate();
    } else {
      const e = await res.json();
      toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
    }
  }, [obDate, obAmount, obRemarks, toast, mutateOB, mutate]);

  useEffect(() => {
    if (obData?.openingBalance) {
      setObDate(obData.openingBalance.startDate.slice(0, 10));
      setObAmount(String(obData.openingBalance.amount));
    }
  }, [obData]);

  const hasOpening = !!obData?.openingBalance;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts Dashboard"
        subtitle="Daily cash position, income, expenses and profit"
        icon={Wallet}
        actions={
          <Button asChild className="bg-white font-semibold text-violet-700 hover:bg-violet-50">
            <Link href="/admin/accounts/book">
              <BookOpen className="mr-2 h-4 w-4" /> Daily Accounts Book
            </Link>
          </Button>
        }
      />

      {/* Opening balance setup prompt */}
      {!hasOpening && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-6">
            <div className="text-sm text-amber-900">
              <div className="font-medium">Set your starting opening balance</div>
              <div>Enter it once — every day's balance carries forward automatically after that.</div>
            </div>
            {isAdmin && (
              <Dialog open={obOpen} onOpenChange={setObOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-amber-600 hover:bg-amber-700">Set Opening Balance</Button>
                </DialogTrigger>
                <OpeningBalanceDialog
                  obDate={obDate}
                  obAmount={obAmount}
                  obRemarks={obRemarks}
                  setObDate={setObDate}
                  setObAmount={setObAmount}
                  setObRemarks={setObRemarks}
                  onSave={saveOpeningBalance}
                />
              </Dialog>
            )}
          </CardContent>
        </Card>
      )}

      {/* Today */}
      <Card className="border-violet-200">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-violet-900">Today ({data?.today.date ?? "—"})</CardTitle>
          {isAdmin && hasOpening && (
            <Dialog open={obOpen} onOpenChange={setObOpen}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" className="text-violet-700">
                  <Settings2 className="mr-1 h-4 w-4" /> Opening Balance
                </Button>
              </DialogTrigger>
              <OpeningBalanceDialog
                obDate={obDate}
                obAmount={obAmount}
                obRemarks={obRemarks}
                setObDate={setObDate}
                setObAmount={setObAmount}
                setObRemarks={setObRemarks}
                onSave={saveOpeningBalance}
              />
            </Dialog>
          )}
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Stat label="Opening Balance" value={formatINR(data?.today.opening ?? 0)} />
          <Stat label="Income" value={formatINR(data?.today.income ?? 0)} tone="income" />
          <Stat label="Expenses" value={formatINR(data?.today.expense ?? 0)} tone="expense" />
          <Stat label="Closing Balance" value={formatINR(data?.today.closing ?? 0)} tone="profit" />
        </CardContent>
      </Card>

      {/* Range + Month */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-violet-200">
          <CardHeader>
            <CardTitle className="text-violet-900 flex items-center justify-between gap-2">
              <span>Summary</span>
              <Select value={range} onValueChange={setRange}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="week">This Week</SelectItem>
                  <SelectItem value="month">This Month</SelectItem>
                  <SelectItem value="prevMonth">Previous Month</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {range === "custom" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">From</Label>
                  <Input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">To</Label>
                  <Input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-4">
              <Stat label={`${data?.range.label ?? ""} Income`} value={formatINR(data?.range.totalIncome ?? 0)} tone="income" />
              <Stat label="Expenses" value={formatINR(data?.range.totalExpense ?? 0)} tone="expense" />
              <Stat label="Net" value={formatINR(data?.range.net ?? 0)} tone="profit" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-violet-200">
          <CardHeader>
            <CardTitle className="text-violet-900">This Month</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-3 gap-4">
            <div className="flex flex-col">
              <TrendingUp className="h-4 w-4 text-green-600" />
              <Stat label="Income" value={formatINR(data?.month.income ?? 0)} tone="income" />
            </div>
            <div className="flex flex-col">
              <TrendingDown className="h-4 w-4 text-red-600" />
              <Stat label="Expenses" value={formatINR(data?.month.expense ?? 0)} tone="expense" />
            </div>
            <div className="flex flex-col">
              <Wallet className="h-4 w-4 text-violet-600" />
              <Stat
                label={(data?.month.profit ?? 0) >= 0 ? "Profit" : "Loss"}
                value={formatINR(Math.abs(data?.month.profit ?? 0))}
                tone="profit"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent transactions */}
      <Card className="border-violet-200">
        <CardHeader>
          <CardTitle className="text-violet-900">Recent Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-6 text-muted-foreground">Loading…</div>
          ) : !data?.recent.length ? (
            <div className="text-center py-6 text-muted-foreground">No transactions yet</div>
          ) : (
            <div className="divide-y">
              {data.recent.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2 text-sm">
                  <div>
                    <div className="font-medium">{t.description}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.date.slice(0, 10)} · {t.category?.name ?? "Uncategorised"}
                      {t.user ? ` · ${t.user.firstName} ${t.user.lastName}` : ""}
                    </div>
                  </div>
                  <Badge
                    variant="outline"
                    className={t.type === "INCOME" ? "text-green-700 border-green-200" : "text-red-700 border-red-200"}
                  >
                    {t.type === "INCOME" ? "+" : "-"} {formatINR(t.amount)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function OpeningBalanceDialog(props: {
  obDate: string;
  obAmount: string;
  obRemarks: string;
  setObDate: (v: string) => void;
  setObAmount: (v: string) => void;
  setObRemarks: (v: string) => void;
  onSave: () => void;
}) {
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Opening Balance</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1">
          <Label>Starting Date</Label>
          <Input type="date" value={props.obDate} onChange={(e) => props.setObDate(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Opening Balance (₹)</Label>
          <Input type="number" value={props.obAmount} onChange={(e) => props.setObAmount(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label>Remarks</Label>
          <Input value={props.obRemarks} onChange={(e) => props.setObRemarks(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button onClick={props.onSave} className="bg-violet-600 hover:bg-violet-700">Save</Button>
      </DialogFooter>
    </DialogContent>
  );
}
