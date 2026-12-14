"use client";

import { useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { FileText, Plus, Printer, Pencil, Trash2 } from "lucide-react";

type DocType = "QUOTATION" | "GST_INVOICE" | "NON_GST_INVOICE";
const fetcher = (url: string) => fetch(url).then((r) => r.json());

interface Doc {
  id: string; docType: DocType; docNumber: string; docDate: string; status: string;
  customerName: string; customerPhone: string | null; subTotal: number; taxTotal: number; grandTotal: number;
}

export function DocumentList({ docType, title, newHref }: { docType: DocType; title: string; newHref: string }) {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [delId, setDelId] = useState<{ id: string; issued: boolean } | null>(null);
  const pageSize = 20;

  const qs = new URLSearchParams({ docType, page: String(page), pageSize: String(pageSize) });
  if (search) qs.set("search", search);
  if (docNumber) qs.set("docNumber", docNumber);
  if (startDate && endDate) { qs.set("startDate", startDate); qs.set("endDate", endDate); }

  const { data, mutate, isLoading } = useSWR<{ documents: Doc[]; total: number }>(
    `/api/billing/documents?${qs.toString()}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const docs = data?.documents ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const printBase = docType === "QUOTATION" ? "quotation" : "invoice";

  const doDelete = async () => {
    if (!delId) return;
    const res = await fetch(`/api/billing/documents/${delId.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: delId.issued ? "Cancelled" : "Deleted", description: delId.issued ? "Document cancelled" : "Draft removed" });
      mutate();
    } else {
      toast({ title: "Error", description: "Failed", variant: "destructive" });
    }
    setDelId(null);
  };

  const statusColor = (s: string) =>
    s === "ISSUED" ? "text-green-700 border-green-200" : s === "CANCELLED" ? "text-red-700 border-red-200" : "text-amber-700 border-amber-200";

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        subtitle="Create, search, print and download documents"
        icon={FileText}
        actions={
          <Button asChild className="bg-white font-semibold text-violet-700 hover:bg-violet-50">
            <Link href={newHref}><Plus className="mr-2 h-4 w-4" /> Create</Link>
          </Button>
        }
      />

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Documents</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3 mb-4">
            <Input placeholder="Customer name…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="w-52" />
            <Input placeholder="Document number…" value={docNumber} onChange={(e) => { setDocNumber(e.target.value); setPage(1); }} className="w-52" />
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1); }} className="w-40" />
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1); }} className="w-40" />
          </div>

          <div className="rounded-md border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Number</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                  <TableHead className="text-right">GST</TableHead>
                  <TableHead className="text-right">Grand Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">Loading…</TableCell></TableRow>
                ) : docs.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-6 text-muted-foreground">No documents found</TableCell></TableRow>
                ) : (
                  docs.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.docNumber}</TableCell>
                      <TableCell>{d.docDate.slice(0, 10)}</TableCell>
                      <TableCell>{d.customerName}</TableCell>
                      <TableCell>{d.customerPhone ?? "—"}</TableCell>
                      <TableCell className="text-right">{formatINR(d.subTotal)}</TableCell>
                      <TableCell className="text-right">{formatINR(d.taxTotal)}</TableCell>
                      <TableCell className="text-right font-medium">{formatINR(d.grandTotal)}</TableCell>
                      <TableCell><Badge variant="outline" className={statusColor(d.status)}>{d.status}</Badge></TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button asChild variant="ghost" size="icon"><Link href={`/admin/billing/document/${d.id}`}><Pencil className="h-4 w-4" /></Link></Button>
                        <Button variant="ghost" size="icon" onClick={() => window.open(`/print/${printBase}/${d.id}`, "_blank")}><Printer className="h-4 w-4" /></Button>
                        {d.status !== "CANCELLED" && (
                          <Button variant="ghost" size="icon" onClick={() => setDelId({ id: d.id, issued: d.status === "ISSUED" })}>
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-between mt-4 text-sm">
            <span className="text-muted-foreground">{total} document{total === 1 ? "" : "s"}</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span>Page {page} / {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={!!delId} onOpenChange={(o) => !o && setDelId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{delId?.issued ? "Cancel this document?" : "Delete this draft?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {delId?.issued
                ? "Issued documents are not deleted — this marks it CANCELLED and keeps the record."
                : "This permanently removes the draft."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-red-600 hover:bg-red-700">
              {delId?.issued ? "Cancel Document" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
