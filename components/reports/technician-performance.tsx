"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { Award, Printer, Download, Plus, Trash2, Save } from "lucide-react";

type Row = {
  technicianId: string;
  adjustableClamp: string; stabilizer: string; hdmiCable: string;
  w1Ins: string; w1Rep: string; w2Ins: string; w2Rep: string;
  w3Ins: string; w3Rep: string; w4Ins: string; w4Rep: string;
};
interface Emp { id: string; firstName: string; lastName: string }
const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKS = [1, 2, 3, 4] as const;
const insKey = (w: number) => `w${w}Ins` as keyof Row;
const repKey = (w: number) => `w${w}Rep` as keyof Row;
const emptyRow = (): Row => ({
  technicianId: "", adjustableClamp: "", stabilizer: "", hdmiCable: "",
  w1Ins: "", w1Rep: "", w2Ins: "", w2Rep: "", w3Ins: "", w3Rep: "", w4Ins: "", w4Rep: "",
});
const n = (v: string) => Number(v) || 0;

export function TechnicianPerformance() {
  const now = new Date();
  const { toast } = useToast();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  const { data, mutate } = useSWR<{ rows: Record<string, number | string | null>[] }>(
    `/api/reports/technician-performance?month=${month}&year=${year}`, fetcher, { revalidateOnFocus: false }
  );
  const { data: empData } = useSWR<{ employees: Emp[] }>("/api/admin/employees", fetcher);
  const employees = empData?.employees ?? [];

  useEffect(() => {
    const r = data?.rows;
    if (!r) return;
    setRows(
      r.length
        ? r.map((x) => ({
            technicianId: String(x.technicianId ?? ""),
            adjustableClamp: String(x.adjustableClamp ?? ""), stabilizer: String(x.stabilizer ?? ""), hdmiCable: String(x.hdmiCable ?? ""),
            w1Ins: String(x.w1Ins ?? ""), w1Rep: String(x.w1Rep ?? ""),
            w2Ins: String(x.w2Ins ?? ""), w2Rep: String(x.w2Rep ?? ""),
            w3Ins: String(x.w3Ins ?? ""), w3Rep: String(x.w3Rep ?? ""),
            w4Ins: String(x.w4Ins ?? ""), w4Rep: String(x.w4Rep ?? ""),
          }))
        : [emptyRow()]
    );
  }, [data]);

  const set = (i: number, k: keyof Row, v: string) =>
    setRows((prev) => prev.map((row, idx) => (idx === i ? { ...row, [k]: v } : row)));
  const addRow = () => setRows((p) => [...p, emptyRow()]);
  const removeRow = (i: number) => setRows((p) => (p.length === 1 ? [emptyRow()] : p.filter((_, idx) => idx !== i)));

  const accTotal = (r: Row) => n(r.adjustableClamp) + n(r.stabilizer) + n(r.hdmiCable);
  const col = (k: keyof Row) => rows.reduce((s, r) => s + n(r[k] as string), 0);
  const grandAcc = rows.reduce((s, r) => s + accTotal(r), 0);

  const techName = (id: string) => {
    const e = employees.find((x) => x.id === id);
    return e ? `${e.firstName} ${e.lastName}` : "";
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/reports/technician-performance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year, rows: rows.filter((r) => r.technicianId) }),
      });
      if (res.ok) { toast({ title: "Saved", description: "Performance saved" }); mutate(); }
      else { const e = await res.json(); toast({ title: "Error", description: e.error || "Failed", variant: "destructive" }); }
    } finally { setSaving(false); }
  };

  const exportCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Technician", "Adjustable Clamp", "Stabilizer", "HDMI Cable", "Total", ...WEEKS.flatMap((w) => [`W${w} Ins`, `W${w} Rep`])];
    const body = rows.filter((r) => r.technicianId).map((r) =>
      [techName(r.technicianId), n(r.adjustableClamp), n(r.stabilizer), n(r.hdmiCable), accTotal(r), ...WEEKS.flatMap((w) => [n(r[insKey(w)] as string), n(r[repKey(w)] as string)])].map(esc).join(",")
    );
    body.push(["TOTAL", col("adjustableClamp"), col("stabilizer"), col("hdmiCable"), grandAcc, ...WEEKS.flatMap((w) => [col(insKey(w)), col(repKey(w))])].map(esc).join(","));
    const blob = new Blob([[head.map(esc).join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `technician-performance-${year}-${String(month).padStart(2, "0")}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const numCell = (i: number, k: keyof Row, borderL = false) => (
    <TableCell className={`p-1 text-center ${borderL ? "border-l" : ""}`}>
      <Input type="number" min={0} value={rows[i][k] as string} onChange={(e) => set(i, k, e.target.value)} className="w-14 h-9 text-center px-1 mx-auto" />
    </TableCell>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technician Performance"
        subtitle="Accessories & weekly install/repair per technician (manual entry)"
        icon={Award}
        actions={
          <div className="flex items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-white/90">Month</Label>
              <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                <SelectTrigger className="w-36 bg-white text-violet-700"><SelectValue /></SelectTrigger>
                <SelectContent>{months.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-white/90">Year</Label>
              <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                <SelectTrigger className="w-24 bg-white text-violet-700"><SelectValue /></SelectTrigger>
                <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={exportCSV} className="bg-white text-violet-700"><Download className="mr-2 h-4 w-4" /> CSV</Button>
            <Button variant="outline" onClick={() => window.print()} className="bg-white text-violet-700"><Printer className="mr-2 h-4 w-4" /> Print</Button>
          </div>
        }
      />

      <Card className="border-violet-200">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-violet-900">{months[month - 1]} {year}</CardTitle>
          <div className="flex gap-2 no-print">
            <Button variant="outline" size="sm" onClick={addRow}><Plus className="mr-1 h-4 w-4" /> Add Technician</Button>
            <Button size="sm" onClick={save} disabled={saving} className="bg-violet-600 hover:bg-violet-700"><Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save"}</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead rowSpan={2} className="align-bottom min-w-[150px]">Technician</TableHead>
                  <TableHead rowSpan={2} className="align-bottom text-center border-l text-xs">Adjustable Clamp</TableHead>
                  <TableHead rowSpan={2} className="align-bottom text-center text-xs">Stabilizer</TableHead>
                  <TableHead rowSpan={2} className="align-bottom text-center text-xs">HDMI Cable</TableHead>
                  <TableHead rowSpan={2} className="align-bottom text-center border-l">Total</TableHead>
                  {WEEKS.map((w) => <TableHead key={w} colSpan={2} className="text-center border-l">Week {w}</TableHead>)}
                  <TableHead rowSpan={2} className="align-bottom no-print" />
                </TableRow>
                <TableRow>
                  {WEEKS.flatMap((w) => [
                    <TableHead key={`${w}i`} className="text-center border-l text-xs w-16">Ins</TableHead>,
                    <TableHead key={`${w}r`} className="text-center text-xs w-16">Rep</TableHead>,
                  ])}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Select value={r.technicianId || "none"} onValueChange={(v) => set(i, "technicianId", v === "none" ? "" : v)}>
                        <SelectTrigger className="min-w-[140px]"><SelectValue placeholder="Technician" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">—</SelectItem>
                          {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.firstName} {e.lastName}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    {numCell(i, "adjustableClamp", true)}
                    {numCell(i, "stabilizer")}
                    {numCell(i, "hdmiCable")}
                    <TableCell className="text-center border-l font-bold text-violet-700">{accTotal(r) || "—"}</TableCell>
                    {WEEKS.flatMap((w) => [
                      <TableCell key={`${i}-${w}i`} className="p-1 text-center border-l">
                        <Input type="number" min={0} value={rows[i][insKey(w)] as string} onChange={(e) => set(i, insKey(w), e.target.value)} className="w-14 h-9 text-center px-1 mx-auto" />
                      </TableCell>,
                      <TableCell key={`${i}-${w}r`} className="p-1 text-center">
                        <Input type="number" min={0} value={rows[i][repKey(w)] as string} onChange={(e) => set(i, repKey(w), e.target.value)} className="w-14 h-9 text-center px-1 mx-auto" />
                      </TableCell>,
                    ])}
                    <TableCell className="no-print">
                      <Button variant="ghost" size="icon" onClick={() => removeRow(i)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-violet-50 font-semibold">
                  <TableCell>TOTAL</TableCell>
                  <TableCell className="text-center border-l">{col("adjustableClamp") || "—"}</TableCell>
                  <TableCell className="text-center">{col("stabilizer") || "—"}</TableCell>
                  <TableCell className="text-center">{col("hdmiCable") || "—"}</TableCell>
                  <TableCell className="text-center border-l text-violet-700">{grandAcc || "—"}</TableCell>
                  {WEEKS.flatMap((w) => [
                    <TableCell key={`t${w}i`} className="text-center border-l">{col(insKey(w)) || "—"}</TableCell>,
                    <TableCell key={`t${w}r`} className="text-center">{col(repKey(w)) || "—"}</TableCell>,
                  ])}
                  <TableCell className="no-print" />
                </TableRow>
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            <b>Total</b> = Adjustable Clamp + Stabilizer + HDMI Cable. Enter weekly installation (Ins) and repair (Rep) counts per technician. Click <b>Save</b> to store this month.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
