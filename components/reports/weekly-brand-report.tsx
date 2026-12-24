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
import { CalendarRange, Printer, Download, Plus, Trash2, Save } from "lucide-react";

type Row = {
  brand: string;
  w1Ins: string; w1Rep: string; w2Ins: string; w2Rep: string;
  w3Ins: string; w3Rep: string; w4Ins: string; w4Rep: string;
};
const fetcher = (url: string) => fetch(url).then((r) => r.json());
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKS = [1, 2, 3, 4] as const;
const insKey = (w: number) => `w${w}Ins` as keyof Row;
const repKey = (w: number) => `w${w}Rep` as keyof Row;
const emptyRow = (): Row => ({ brand: "", w1Ins: "", w1Rep: "", w2Ins: "", w2Rep: "", w3Ins: "", w3Rep: "", w4Ins: "", w4Rep: "" });
const n = (v: string) => Number(v) || 0;

export function WeeklyBrandReport() {
  const now = new Date();
  const { toast } = useToast();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [saving, setSaving] = useState(false);
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  const { data, mutate } = useSWR<{ rows: Record<string, number | string>[] }>(
    `/api/reports/weekly-brand?month=${month}&year=${year}`, fetcher, { revalidateOnFocus: false }
  );

  useEffect(() => {
    const r = data?.rows;
    if (!r) return;
    setRows(
      r.length
        ? r.map((x) => ({
            brand: String(x.brand ?? ""),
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

  const rowIns = (r: Row) => WEEKS.reduce((s, w) => s + n(r[insKey(w)] as string), 0);
  const rowRep = (r: Row) => WEEKS.reduce((s, w) => s + n(r[repKey(w)] as string), 0);
  const colIns = (w: number) => rows.reduce((s, r) => s + n(r[insKey(w)] as string), 0);
  const colRep = (w: number) => rows.reduce((s, r) => s + n(r[repKey(w)] as string), 0);
  const grandIns = rows.reduce((s, r) => s + rowIns(r), 0);
  const grandRep = rows.reduce((s, r) => s + rowRep(r), 0);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/reports/weekly-brand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year, rows: rows.filter((r) => r.brand.trim()) }),
      });
      if (res.ok) { toast({ title: "Saved", description: "Weekly tally saved" }); mutate(); }
      else { const e = await res.json(); toast({ title: "Error", description: e.error || "Failed", variant: "destructive" }); }
    } finally { setSaving(false); }
  };

  const exportCSV = () => {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Brand", ...WEEKS.flatMap((w) => [`W${w} Ins`, `W${w} Rep`]), "Total Ins", "Total Rep", "Total"];
    const body = rows.filter((r) => r.brand.trim()).map((r) =>
      [r.brand, ...WEEKS.flatMap((w) => [n(r[insKey(w)] as string), n(r[repKey(w)] as string)]), rowIns(r), rowRep(r), rowIns(r) + rowRep(r)].map(esc).join(",")
    );
    body.push(["TOTAL", ...WEEKS.flatMap((w) => [colIns(w), colRep(w)]), grandIns, grandRep, grandIns + grandRep].map(esc).join(","));
    const blob = new Blob([[head.map(esc).join(","), ...body].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `weekly-brand-${year}-${String(month).padStart(2, "0")}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weekly Install / Repair"
        subtitle="Brand-wise weekly tally (manual entry)"
        icon={CalendarRange}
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
            <Button variant="outline" size="sm" onClick={addRow}><Plus className="mr-1 h-4 w-4" /> Add Brand</Button>
            <Button size="sm" onClick={save} disabled={saving} className="bg-violet-600 hover:bg-violet-700"><Save className="mr-1 h-4 w-4" /> {saving ? "Saving…" : "Save"}</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead rowSpan={2} className="align-bottom min-w-[160px]">Brand</TableHead>
                  {WEEKS.map((w) => <TableHead key={w} colSpan={2} className="text-center border-l">Week {w}</TableHead>)}
                  <TableHead colSpan={2} className="text-center border-l">Total</TableHead>
                  <TableHead rowSpan={2} className="align-bottom text-center border-l">All</TableHead>
                  <TableHead rowSpan={2} className="align-bottom no-print" />
                </TableRow>
                <TableRow>
                  {WEEKS.flatMap((w) => [
                    <TableHead key={`${w}i`} className="text-center border-l text-xs w-16">Ins</TableHead>,
                    <TableHead key={`${w}r`} className="text-center text-xs w-16">Rep</TableHead>,
                  ])}
                  <TableHead className="text-center border-l text-xs">Ins</TableHead>
                  <TableHead className="text-center text-xs">Rep</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      <Input value={r.brand} placeholder="Brand (e.g. TCL)" onChange={(e) => set(i, "brand", e.target.value)} className="min-w-[150px]" />
                    </TableCell>
                    {WEEKS.flatMap((w) => [
                      <TableCell key={`${i}-${w}i`} className="border-l p-1 text-center">
                        <Input type="number" min={0} value={r[insKey(w)] as string} onChange={(e) => set(i, insKey(w), e.target.value)} className="w-14 h-9 text-center px-1 mx-auto" />
                      </TableCell>,
                      <TableCell key={`${i}-${w}r`} className="p-1 text-center">
                        <Input type="number" min={0} value={r[repKey(w)] as string} onChange={(e) => set(i, repKey(w), e.target.value)} className="w-14 h-9 text-center px-1 mx-auto" />
                      </TableCell>,
                    ])}
                    <TableCell className="text-center border-l font-medium">{rowIns(r) || "—"}</TableCell>
                    <TableCell className="text-center font-medium">{rowRep(r) || "—"}</TableCell>
                    <TableCell className="text-center border-l font-bold text-violet-700">{rowIns(r) + rowRep(r) || "—"}</TableCell>
                    <TableCell className="no-print">
                      <Button variant="ghost" size="icon" onClick={() => removeRow(i)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-violet-50 font-semibold">
                  <TableCell>TOTAL</TableCell>
                  {WEEKS.flatMap((w) => [
                    <TableCell key={`t${w}i`} className="text-center border-l">{colIns(w) || "—"}</TableCell>,
                    <TableCell key={`t${w}r`} className="text-center">{colRep(w) || "—"}</TableCell>,
                  ])}
                  <TableCell className="text-center border-l">{grandIns || "—"}</TableCell>
                  <TableCell className="text-center">{grandRep || "—"}</TableCell>
                  <TableCell className="text-center border-l text-violet-700">{grandIns + grandRep || "—"}</TableCell>
                  <TableCell className="no-print" />
                </TableRow>
              </TableBody>
            </Table>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Enter each brand's installation (Ins) and repair (Rep) counts per week. Totals calculate automatically. Click <b>Save</b> to store this month's tally.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
