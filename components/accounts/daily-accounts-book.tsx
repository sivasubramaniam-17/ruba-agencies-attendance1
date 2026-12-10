"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { BookOpen, ChevronLeft, ChevronRight, Plus, Printer, Pencil, Trash2 } from "lucide-react";

interface Category { id: string; name: string; type: "INCOME" | "EXPENSE"; isActive: boolean }
interface Employee { id: string; firstName: string; lastName: string; employeeId: string }
interface LedgerRow {
  serial: number;
  id: string;
  type: "INCOME" | "EXPENSE";
  category?: { id: string; name: string } | null;
  description: string;
  income: number;
  expense: number;
  user?: { id: string; firstName: string; lastName: string } | null;
  paymentMethod?: string | null;
  referenceNo?: string | null;
  remarks?: string | null;
  runningBalance: number;
}
interface Ledger {
  date: string;
  opening: number;
  rows: LedgerRow[];
  totalIncome: number;
  totalExpense: number;
  closing: number;
}

const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const fetcher = (url: string) => fetch(url).then((r) => r.json());

const emptyForm = {
  id: "",
  type: "EXPENSE" as "INCOME" | "EXPENSE",
  categoryId: "",
  description: "",
  amount: "",
  userId: "",
  paymentMethod: "",
  referenceNo: "",
  remarks: "",
};

export function DailyAccountsBook() {
  const { data: session } = useSession();
  const canWrite = ["ADMIN", "HR"].includes(session?.user?.role ?? "");
  const { toast } = useToast();

  const [date, setDate] = useState(todayISO());
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterEmployee, setFilterEmployee] = useState("all");

  const { data: ledgerData, isLoading, mutate } = useSWR<{ ledger: Ledger }>(
    `/api/accounts/day?date=${date}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const { data: catData } = useSWR<{ categories: Category[] }>("/api/accounts/categories?activeOnly=true", fetcher);
  const { data: empData } = useSWR<{ employees: Employee[] }>("/api/admin/employees", fetcher);

  const categories = catData?.categories ?? [];
  const employees = empData?.employees ?? [];
  const ledger = ledgerData?.ledger;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const shiftDate = (days: number) => {
    const d = new Date(`${date}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    setDate(d.toISOString().slice(0, 10));
  };

  const openAdd = () => {
    setForm(emptyForm);
    setDialogOpen(true);
  };
  const openEdit = (r: LedgerRow) => {
    setForm({
      id: r.id,
      type: r.type,
      categoryId: r.category?.id ?? "",
      description: r.description,
      amount: String(r.income || r.expense),
      userId: r.user?.id ?? "",
      paymentMethod: r.paymentMethod ?? "",
      referenceNo: r.referenceNo ?? "",
      remarks: r.remarks ?? "",
    });
    setDialogOpen(true);
  };

  const saveTransaction = async () => {
    if (!form.description.trim() || !form.amount || Number(form.amount) <= 0) {
      toast({ title: "Error", description: "Enter a description and a positive amount", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        date,
        type: form.type,
        categoryId: form.categoryId || null,
        description: form.description,
        amount: Number(form.amount),
        userId: form.userId || null,
        paymentMethod: form.paymentMethod || null,
        referenceNo: form.referenceNo || null,
        remarks: form.remarks || null,
      };
      const res = await fetch(
        form.id ? `/api/accounts/transactions/${form.id}` : "/api/accounts/transactions",
        {
          method: form.id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (res.ok) {
        toast({ title: "Saved", description: "Transaction saved" });
        setDialogOpen(false);
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async () => {
    if (!deleteId) return;
    const res = await fetch(`/api/accounts/transactions/${deleteId}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Deleted", description: "Transaction removed" });
      mutate();
    } else {
      toast({ title: "Error", description: "Failed to delete", variant: "destructive" });
    }
    setDeleteId(null);
  };

  const filteredRows = useMemo(() => {
    if (!ledger) return [];
    return ledger.rows.filter((r) => {
      if (search && !r.description.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterCategory !== "all" && r.category?.id !== filterCategory) return false;
      if (filterEmployee !== "all" && r.user?.id !== filterEmployee) return false;
      return true;
    });
  }, [ledger, search, filterCategory, filterEmployee]);

  const formCategories = categories.filter((c) => c.type === form.type);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Accounts Book"
        subtitle="Date-wise cash ledger with automatic running balance"
        icon={BookOpen}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => window.print()} className="bg-white text-violet-700">
              <Printer className="mr-2 h-4 w-4" /> Print
            </Button>
            {canWrite && (
              <Button onClick={openAdd} className="bg-white font-semibold text-violet-700 hover:bg-violet-50">
                <Plus className="mr-2 h-4 w-4" /> Add Transaction
              </Button>
            )}
          </div>
        }
      />

      {/* Date nav + summary */}
      <Card className="border-violet-200">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => shiftDate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
            <Button variant="outline" size="icon" onClick={() => shiftDate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDate(todayISO())}>Today</Button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><div className="text-xs text-muted-foreground">Opening</div><div className="font-bold">{formatINR(ledger?.opening ?? 0)}</div></div>
            <div><div className="text-xs text-muted-foreground">Income</div><div className="font-bold text-green-700">{formatINR(ledger?.totalIncome ?? 0)}</div></div>
            <div><div className="text-xs text-muted-foreground">Expenses</div><div className="font-bold text-red-700">{formatINR(ledger?.totalExpense ?? 0)}</div></div>
            <div><div className="text-xs text-muted-foreground">Closing</div><div className="font-bold text-violet-700">{formatINR(ledger?.closing ?? 0)}</div></div>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="flex flex-wrap gap-3 mb-4">
            <Input placeholder="Search description…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Category" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterEmployee} onValueChange={setFilterEmployee}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Employee" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Employees</SelectItem>
                {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead className="text-right">Income</TableHead>
                  <TableHead className="text-right">Expense</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Method</TableHead>
                  {canWrite && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow className="bg-muted/40">
                  <TableCell colSpan={6} className="font-medium">Opening Balance</TableCell>
                  <TableCell className="text-right font-medium">{formatINR(ledger?.opening ?? 0)}</TableCell>
                  <TableCell colSpan={canWrite ? 2 : 1} />
                </TableRow>
                {isLoading ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : filteredRows.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">No transactions for this day</TableCell></TableRow>
                ) : (
                  filteredRows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.serial}</TableCell>
                      <TableCell>{r.description}{r.remarks ? <span className="block text-xs text-muted-foreground">{r.remarks}</span> : null}</TableCell>
                      <TableCell>{r.category?.name ?? "—"}</TableCell>
                      <TableCell>{r.user ? `${r.user.firstName} ${r.user.lastName}` : "—"}</TableCell>
                      <TableCell className="text-right text-green-700">{r.income ? formatINR(r.income) : "—"}</TableCell>
                      <TableCell className="text-right text-red-700">{r.expense ? formatINR(r.expense) : "—"}</TableCell>
                      <TableCell className="text-right font-medium">{formatINR(r.runningBalance)}</TableCell>
                      <TableCell>{r.paymentMethod ?? "—"}</TableCell>
                      {canWrite && (
                        <TableCell className="text-right whitespace-nowrap">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteId(r.id)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
                <TableRow className="bg-green-50 font-semibold">
                  <TableCell colSpan={6}>Closing Balance</TableCell>
                  <TableCell className="text-right text-violet-700">{formatINR(ledger?.closing ?? 0)}</TableCell>
                  <TableCell colSpan={canWrite ? 2 : 1} />
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit" : "Add"} Transaction — {date}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm((p) => ({ ...p, type: v as "INCOME" | "EXPENSE", categoryId: "" }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="INCOME">Income</SelectItem>
                  <SelectItem value="EXPENSE">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={form.categoryId} onValueChange={(v) => setForm((p) => ({ ...p, categoryId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {formCategories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 col-span-2">
              <Label>Description</Label>
              <Input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Amount (₹)</Label>
              <Input type="number" min={0} value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Employee (optional)</Label>
              <Select value={form.userId || "none"} onValueChange={(v) => setForm((p) => ({ ...p, userId: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Payment Method</Label>
              <Select value={form.paymentMethod || "none"} onValueChange={(v) => setForm((p) => ({ ...p, paymentMethod: v === "none" ? "" : v }))}>
                <SelectTrigger><SelectValue placeholder="Optional" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="UPI">UPI</SelectItem>
                  <SelectItem value="Bank">Bank Transfer</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="Card">Card</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Reference No.</Label>
              <Input value={form.referenceNo} onChange={(e) => setForm((p) => ({ ...p, referenceNo: e.target.value }))} />
            </div>
            <div className="space-y-1 col-span-2">
              <Label>Remarks</Label>
              <Textarea rows={2} value={form.remarks} onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveTransaction} disabled={saving} className="bg-violet-600 hover:bg-violet-700">
              {saving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete transaction?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the transaction and recalculates the balances. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
