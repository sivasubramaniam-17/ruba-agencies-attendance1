"use client";

import { useState } from "react";
import useSWR from "swr";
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
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { HandCoins, Plus } from "lucide-react";

interface Employee { id: string; firstName: string; lastName: string; employeeId: string }
interface Advance {
  id: string;
  user: { firstName: string; lastName: string; employeeId: string } | null;
  issueDate: string;
  amount: number;
  recovered: number;
  outstanding: number;
  status: string;
  remarks: string | null;
}
const fetcher = (url: string) => fetch(url).then((r) => r.json());
const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export function TechnicianAdvances() {
  const { toast } = useToast();
  const { data, mutate, isLoading } = useSWR<{ advances: Advance[] }>("/api/admin/advances", fetcher, {
    revalidateOnFocus: false,
  });
  const { data: empData } = useSWR<{ employees: Employee[] }>("/api/admin/employees", fetcher);
  const employees = empData?.employees ?? [];
  const advances = data?.advances ?? [];

  // Issue dialog
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({ userId: "", issueDate: todayISO(), amount: "", remarks: "" });
  const [saving, setSaving] = useState(false);

  // Adjust dialog
  const [adjustFor, setAdjustFor] = useState<Advance | null>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustRemarks, setAdjustRemarks] = useState("");

  const issueAdvance = async () => {
    if (!issueForm.userId || !issueForm.amount || Number(issueForm.amount) <= 0) {
      toast({ title: "Error", description: "Select a technician and a positive amount", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/advances", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(issueForm),
      });
      if (res.ok) {
        toast({ title: "Issued", description: "Advance recorded" });
        setIssueOpen(false);
        setIssueForm({ userId: "", issueDate: todayISO(), amount: "", remarks: "" });
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const recordAdjustment = async () => {
    if (!adjustFor || !adjustAmount || Number(adjustAmount) <= 0) return;
    const d = new Date();
    const res = await fetch(`/api/admin/advances/${adjustFor.id}/adjust`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Number(adjustAmount),
        month: d.getMonth() + 1,
        year: d.getFullYear(),
        source: "MANUAL",
        remarks: adjustRemarks,
      }),
    });
    if (res.ok) {
      toast({ title: "Recorded", description: "Recovery applied" });
      setAdjustFor(null);
      setAdjustAmount("");
      setAdjustRemarks("");
      mutate();
    } else {
      const e = await res.json();
      toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
    }
  };

  const totalOutstanding = advances.reduce((s, a) => s + a.outstanding, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technician Advances"
        subtitle="Issue advances and track recovery against each technician"
        icon={HandCoins}
        actions={
          <Button onClick={() => setIssueOpen(true)} className="bg-white font-semibold text-violet-700 hover:bg-violet-50">
            <Plus className="mr-2 h-4 w-4" /> Issue Advance
          </Button>
        }
      />

      <Card className="border-violet-200">
        <CardHeader>
          <CardTitle className="text-violet-900 flex items-center justify-between">
            <span>Advance Register</span>
            <Badge variant="outline" className="text-red-700 border-red-200">
              Total Outstanding: {formatINR(totalOutstanding)}
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Technician</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Recovered</TableHead>
                  <TableHead className="text-right">Outstanding</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Remarks</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : advances.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="text-center py-6 text-muted-foreground">No advances issued</TableCell></TableRow>
                ) : (
                  advances.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>{a.issueDate}</TableCell>
                      <TableCell>{a.user ? `${a.user.firstName} ${a.user.lastName}` : "—"}</TableCell>
                      <TableCell className="text-right">{formatINR(a.amount)}</TableCell>
                      <TableCell className="text-right text-green-700">{formatINR(a.recovered)}</TableCell>
                      <TableCell className="text-right font-medium text-red-700">{formatINR(a.outstanding)}</TableCell>
                      <TableCell>
                        <Badge variant={a.status === "CLEARED" ? "secondary" : "outline"} className={a.status === "CLEARED" ? "" : "text-red-700 border-red-200"}>
                          {a.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{a.remarks ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        {a.outstanding > 0 && (
                          <Button variant="outline" size="sm" onClick={() => setAdjustFor(a)}>Record Recovery</Button>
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

      {/* Issue advance dialog */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Issue Advance</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Technician</Label>
              <Select value={issueForm.userId} onValueChange={(v) => setIssueForm((p) => ({ ...p, userId: v }))}>
                <SelectTrigger><SelectValue placeholder="Select technician" /></SelectTrigger>
                <SelectContent>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName} ({e.employeeId})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Issue Date</Label>
                <Input type="date" value={issueForm.issueDate} onChange={(e) => setIssueForm((p) => ({ ...p, issueDate: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Amount (₹)</Label>
                <Input type="number" min={0} value={issueForm.amount} onChange={(e) => setIssueForm((p) => ({ ...p, amount: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Remarks</Label>
              <Input value={issueForm.remarks} onChange={(e) => setIssueForm((p) => ({ ...p, remarks: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={issueAdvance} disabled={saving} className="bg-violet-600 hover:bg-violet-700">
              {saving ? "Saving…" : "Issue"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Adjust dialog */}
      <Dialog open={!!adjustFor} onOpenChange={(o) => !o && setAdjustFor(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Recovery</DialogTitle></DialogHeader>
          {adjustFor && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {adjustFor.user ? `${adjustFor.user.firstName} ${adjustFor.user.lastName}` : ""} · Outstanding{" "}
                <span className="font-medium text-red-700">{formatINR(adjustFor.outstanding)}</span>
              </p>
              <div className="space-y-1">
                <Label>Recovery Amount (₹)</Label>
                <Input type="number" min={0} max={adjustFor.outstanding} value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Remarks</Label>
                <Input value={adjustRemarks} onChange={(e) => setAdjustRemarks(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={recordAdjustment} className="bg-violet-600 hover:bg-violet-700">Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
