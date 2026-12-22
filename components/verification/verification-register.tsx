"use client";

import { useRef, useState } from "react";
import useSWR from "swr";
import { useSession } from "next-auth/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { ClipboardCheck, Plus, Pencil, Trash2, Printer, Download, FileUp } from "lucide-react";

interface Emp { id: string; firstName: string; lastName: string; employeeId: string }
interface Entry {
  id: string; date: string; customerName: string; area: string | null; phoneNumber: string | null;
  brand: string | null; jobType: string | null; accessories: string | null; payment: string | null;
  inOut: string | null; remark: string | null;
  technician: Emp | null; cco: Emp | null;
}
const fetcher = (url: string) => fetch(url).then((r) => r.json());
const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const emptyForm = {
  id: "", date: todayISO(), customerName: "", area: "", phoneNumber: "", brand: "",
  jobType: "", accessories: "", payment: "", inOut: "", technicianId: "", ccoId: "", remark: "",
};
const name = (e: Emp | null) => (e ? `${e.firstName} ${e.lastName}` : "—");

export function VerificationRegister() {
  const { data: session } = useSession();
  const canWrite = ["ADMIN", "HR"].includes(session?.user?.role ?? "");
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [fTech, setFTech] = useState("all");
  const [fType, setFType] = useState("all");
  const [fInOut, setFInOut] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search) qs.set("search", search);
  if (fTech !== "all") qs.set("technicianId", fTech);
  if (fType !== "all") qs.set("jobType", fType);
  if (fInOut !== "all") qs.set("inOut", fInOut);
  if (startDate && endDate) { qs.set("startDate", startDate); qs.set("endDate", endDate); }

  const { data, mutate, isLoading } = useSWR<{ entries: Entry[]; total: number }>(
    `/api/verifications?${qs.toString()}`, fetcher, { revalidateOnFocus: false }
  );
  const { data: empData } = useSWR<{ employees: Emp[] }>("/api/admin/employees", fetcher);
  const employees = empData?.employees ?? [];
  const entries = data?.entries ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [delId, setDelId] = useState<string | null>(null);

  const openAdd = () => { setForm({ ...emptyForm }); setDialogOpen(true); };
  const openEdit = (e: Entry) => {
    setForm({
      id: e.id, date: e.date.slice(0, 10), customerName: e.customerName, area: e.area ?? "",
      phoneNumber: e.phoneNumber ?? "", brand: e.brand ?? "", jobType: e.jobType ?? "",
      accessories: e.accessories ?? "", payment: e.payment ?? "", inOut: e.inOut ?? "",
      technicianId: e.technician?.id ?? "", ccoId: e.cco?.id ?? "", remark: e.remark ?? "",
    });
    setDialogOpen(true);
  };

  const set = (k: keyof typeof form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (!form.customerName.trim()) {
      toast({ title: "Error", description: "Customer name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(form.id ? `/api/verifications/${form.id}` : "/api/verifications", {
        method: form.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        toast({ title: "Saved", description: "Entry saved" });
        setDialogOpen(false);
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally { setSaving(false); }
  };

  const doDelete = async () => {
    if (!delId) return;
    const res = await fetch(`/api/verifications/${delId}`, { method: "DELETE" });
    if (res.ok) { toast({ title: "Deleted", description: "Entry removed" }); mutate(); }
    else toast({ title: "Error", description: "Failed", variant: "destructive" });
    setDelId(null);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  // Map varied Excel header names to our fields.
  const norm = (s: string) => s.toString().toUpperCase().replace(/\s+/g, " ").trim();
  const pick = (row: Record<string, unknown>, keys: string[]) => {
    for (const k of Object.keys(row)) {
      if (keys.includes(norm(k))) return row[k];
    }
    return undefined;
  };
  const toISO = (v: unknown): string => {
    if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
    const s = String(v ?? "").trim();
    const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
    if (m) {
      let [, d, mo, y] = m;
      if (y.length === 2) y = "20" + y;
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
    const dt = new Date(s);
    return isNaN(dt.getTime()) ? "" : dt.toISOString().slice(0, 10);
  };
  const normJob = (v: unknown) => {
    const s = norm(String(v ?? ""));
    if (!s) return "";
    if (s.includes("INSTALL")) return "Installation";
    if (s.includes("REP")) return "Repair";
    return String(v).trim();
  };
  const normInOut = (v: unknown) => {
    const s = norm(String(v ?? ""));
    if (s.includes("OUT")) return "OUT";
    if (s.includes("IN")) return "IN";
    return "";
  };

  const importExcel = async (file: File) => {
    setImporting(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const rows = json.map((r) => ({
        date: toISO(pick(r, ["DATE"])),
        customerName: String(pick(r, ["CUSTOMER NAME", "CUSTOMER", "NAME"]) ?? "").trim(),
        area: String(pick(r, ["AREA"]) ?? "").trim(),
        phoneNumber: String(pick(r, ["PN NUM", "PN NO", "PHONE", "PHONE NUMBER", "PHONE NO", "MOBILE"]) ?? "").trim(),
        brand: String(pick(r, ["BRAND"]) ?? "").trim(),
        jobType: normJob(pick(r, ["INS/REP", "INS / REP", "INSREP", "INS-REP", "TYPE"])),
        accessories: String(pick(r, ["ACCESSORIES", "ACCESSORY"]) ?? "").trim(),
        payment: String(pick(r, ["PAYMENT"]) ?? "").trim(),
        inOut: normInOut(pick(r, ["IN/OUT", "INOUT", "IN / OUT"])),
        technicianName: String(pick(r, ["TECHNICAN", "TECHNICIAN", "TECH"]) ?? "").trim(),
        remark: String(pick(r, ["REMARK", "REMARKS", "NOTE"]) ?? "").trim(),
      })).filter((r) => r.customerName);

      if (rows.length === 0) {
        toast({ title: "Nothing to import", description: "No rows with a customer name were found.", variant: "destructive" });
        return;
      }

      const res = await fetch("/api/verifications/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      if (res.ok) {
        const { imported, skipped } = await res.json();
        toast({ title: "Imported", description: `${imported} entries added${skipped ? `, ${skipped} skipped` : ""}.` });
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Import failed", variant: "destructive" });
      }
    } catch {
      toast({ title: "Error", description: "Could not read that file", variant: "destructive" });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const exportCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["S.No","Date","Customer","Area","Phone","Brand","Ins/Rep","Accessories","Payment","In/Out","Technician","CCO","Customer Remarks"];
    const rows = entries.map((e, i) => [
      i + 1, e.date.slice(0, 10), e.customerName, e.area, e.phoneNumber, e.brand, e.jobType,
      e.accessories, e.payment, e.inOut, name(e.technician), name(e.cco), e.remark,
    ].map(esc).join(","));
    const blob = new Blob([[header.map(esc).join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `verification-register.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Call Verification"
        subtitle="Installation / repair call register"
        icon={ClipboardCheck}
        actions={
          <div className="flex gap-2">
            {canWrite && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) importExcel(f); }}
                />
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                  className="bg-white text-violet-700"
                >
                  <FileUp className="mr-2 h-4 w-4" /> {importing ? "Importing…" : "Import Excel"}
                </Button>
              </>
            )}
            <Button variant="outline" onClick={exportCSV} className="bg-white text-violet-700"><Download className="mr-2 h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={() => window.print()} className="bg-white text-violet-700"><Printer className="mr-2 h-4 w-4" /> Print</Button>
            {canWrite && <Button onClick={openAdd} className="bg-white font-semibold text-violet-700 hover:bg-violet-50"><Plus className="mr-2 h-4 w-4" /> Add Entry</Button>}
          </div>
        }
      />

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Register</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-4">
            <Input placeholder="Customer / area / phone…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-56" />
            <Select value={fTech} onValueChange={(v) => { setFTech(v); setPage(1); }}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Technician" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Technicians</SelectItem>
                {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={fType} onValueChange={(v) => { setFType(v); setPage(1); }}>
              <SelectTrigger className="w-36"><SelectValue placeholder="Ins/Rep" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="Installation">Installation</SelectItem>
                <SelectItem value="Repair">Repair</SelectItem>
              </SelectContent>
            </Select>
            <Select value={fInOut} onValueChange={(v) => { setFInOut(v); setPage(1); }}>
              <SelectTrigger className="w-28"><SelectValue placeholder="In/Out" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="IN">IN</SelectItem>
                <SelectItem value="OUT">OUT</SelectItem>
              </SelectContent>
            </Select>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="w-40" />
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="w-40" />
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>S.No</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Brand</TableHead>
                  <TableHead>Ins/Rep</TableHead>
                  <TableHead>Accessories</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>In/Out</TableHead>
                  <TableHead>Technician</TableHead>
                  <TableHead>CCO</TableHead>
                  <TableHead>Customer Remarks</TableHead>
                  {canWrite && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={14} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : entries.length === 0 ? (
                  <TableRow><TableCell colSpan={14} className="text-center py-6 text-muted-foreground">No entries</TableCell></TableRow>
                ) : (
                  entries.map((e, i) => (
                    <TableRow key={e.id}>
                      <TableCell>{(page - 1) * pageSize + i + 1}</TableCell>
                      <TableCell className="whitespace-nowrap">{e.date.slice(0, 10)}</TableCell>
                      <TableCell className="font-medium">{e.customerName}</TableCell>
                      <TableCell>{e.area ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{e.phoneNumber ?? "—"}</TableCell>
                      <TableCell>{e.brand ?? "—"}</TableCell>
                      <TableCell>{e.jobType ? <Badge variant="outline">{e.jobType}</Badge> : "—"}</TableCell>
                      <TableCell>{e.accessories ?? "—"}</TableCell>
                      <TableCell>{e.payment ?? "—"}</TableCell>
                      <TableCell>{e.inOut ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{name(e.technician)}</TableCell>
                      <TableCell className="whitespace-nowrap">{name(e.cco)}</TableCell>
                      <TableCell>{e.remark ?? "—"}</TableCell>
                      {canWrite && (
                        <TableCell className="text-right whitespace-nowrap">
                          <Button variant="ghost" size="icon" onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" onClick={() => setDelId(e.id)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm">
            <span className="text-muted-foreground">{total} entr{total === 1 ? "y" : "ies"}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} / {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{form.id ? "Edit" : "Add"} Verification Entry</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="space-y-1"><Label>Date</Label><Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></div>
            <div className="space-y-1 col-span-2"><Label>Customer Name *</Label><Input value={form.customerName} onChange={(e) => set("customerName", e.target.value)} /></div>
            <div className="space-y-1"><Label>Area</Label><Input value={form.area} onChange={(e) => set("area", e.target.value)} /></div>
            <div className="space-y-1"><Label>Phone</Label><Input value={form.phoneNumber} onChange={(e) => set("phoneNumber", e.target.value)} /></div>
            <div className="space-y-1"><Label>Brand</Label><Input value={form.brand} onChange={(e) => set("brand", e.target.value)} placeholder="e.g. Panasonic" /></div>
            <div className="space-y-1">
              <Label>Ins/Rep</Label>
              <Select value={form.jobType || "none"} onValueChange={(v) => set("jobType", v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  <SelectItem value="Installation">Installation</SelectItem>
                  <SelectItem value="Repair">Repair</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>In/Out</Label>
              <Select value={form.inOut || "none"} onValueChange={(v) => set("inOut", v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  <SelectItem value="IN">IN</SelectItem>
                  <SelectItem value="OUT">OUT</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Accessories</Label><Input value={form.accessories} onChange={(e) => set("accessories", e.target.value)} /></div>
            <div className="space-y-1"><Label>Payment</Label><Input value={form.payment} onChange={(e) => set("payment", e.target.value)} placeholder="Amount / status" /></div>
            <div className="space-y-1">
              <Label>Technician</Label>
              <Select value={form.technicianId || "none"} onValueChange={(v) => set("technicianId", v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>CCO (closed by)</Label>
              <Select value={form.ccoId || "none"} onValueChange={(v) => set("ccoId", v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">—</SelectItem>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 col-span-2 md:col-span-3"><Label>Customer Remarks</Label><Input value={form.remark} onChange={(e) => set("remark", e.target.value)} placeholder="e.g. Working okay" /></div>
          </div>
          <DialogFooter>
            <Button onClick={save} disabled={saving} className="bg-violet-600 hover:bg-violet-700">{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!delId} onOpenChange={(o) => !o && setDelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>This permanently removes the register entry.</AlertDialogDescription>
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
