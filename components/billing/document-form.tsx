"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { formatINR } from "@/lib/money";
import { computeTotals } from "@/lib/billing/calc";
import { ParticularsTable, emptyLine, type LineItem } from "@/components/billing/particulars-table";
import { FileText, Save, Download, CheckCircle2 } from "lucide-react";

type DocType = "QUOTATION" | "GST_INVOICE" | "NON_GST_INVOICE";
const fetcher = (url: string) => fetch(url).then((r) => r.json());
const todayISO = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const TITLES: Record<DocType, string> = {
  QUOTATION: "Quotation",
  GST_INVOICE: "GST Invoice",
  NON_GST_INVOICE: "Bill of Supply (Without GST)",
};

export function DocumentForm({ docType, documentId }: { docType: DocType; documentId?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const isGst = docType === "GST_INVOICE";
  const showGst = docType !== "NON_GST_INVOICE";
  const isInvoice = docType !== "QUOTATION";

  const { data: settingsData } = useSWR<{ settings: Record<string, unknown> }>("/api/admin/settings", fetcher);
  const settings = settingsData?.settings ?? {};
  const { data: existingData } = useSWR<{ document: any }>(
    documentId ? `/api/billing/documents/${documentId}` : null,
    fetcher
  );

  const [docDate, setDocDate] = useState(todayISO());
  const [status, setStatus] = useState<string>("DRAFT");
  const [cust, setCust] = useState({
    customerName: "", customerCompany: "", customerPhone: "", customerEmail: "",
    billingAddress: "", customerState: "", customerStateCode: "", customerGstin: "", placeOfSupply: "",
  });
  const [extra, setExtra] = useState({ itemModel: "", itemSerial: "", itemProductType: "" });
  const [items, setItems] = useState<LineItem[]>([emptyLine()]);
  const [terms, setTerms] = useState("");
  const [signatory, setSignatory] = useState("");
  const [balanceReceived, setBalanceReceived] = useState("0");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | undefined>(documentId);

  // Prefill defaults from settings (new docs only).
  useEffect(() => {
    if (documentId || !settingsData) return;
    const s = settings as any;
    setItems([emptyLine(showGst ? String(s.defaultGstRate ?? 18) : "")]);
    setTerms((isInvoice ? s.defaultInvoiceTerms : s.defaultQuotationTerms) || "");
    setSignatory(s.companyName || "");
  }, [settingsData, documentId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Populate from existing document (edit).
  useEffect(() => {
    const d = existingData?.document;
    if (!d) return;
    setDocDate(d.docDate?.slice(0, 10) || todayISO());
    setStatus(d.status);
    setCust({
      customerName: d.customerName || "", customerCompany: d.customerCompany || "",
      customerPhone: d.customerPhone || "", customerEmail: d.customerEmail || "",
      billingAddress: d.billingAddress || "", customerState: d.customerState || "",
      customerStateCode: d.customerStateCode || "", customerGstin: d.customerGstin || "",
      placeOfSupply: d.placeOfSupply || "",
    });
    setExtra({ itemModel: d.itemModel || "", itemSerial: d.itemSerial || "", itemProductType: d.itemProductType || "" });
    setItems(
      (d.items || []).map((it: any) => ({
        particulars: it.particulars || "", hsnCode: it.hsnCode || "",
        quantity: String(it.quantity), unit: it.unit || "",
        unitPrice: String(it.unitPrice), gstRate: String(it.gstRate),
      }))
    );
    setTerms(d.terms || "");
    setSignatory(d.authorisedSignatory || "");
    setBalanceReceived(String(d.balanceReceived ?? 0));
    setSavedId(d.id);
  }, [existingData]);

  const companyStateCode = (settings as any).companyStateCode as string | undefined;
  const isInterState = useMemo(
    () => Boolean(showGst && companyStateCode && cust.customerStateCode && companyStateCode !== cust.customerStateCode),
    [showGst, companyStateCode, cust.customerStateCode]
  );

  const totals = useMemo(
    () =>
      computeTotals(
        items.map((it) => ({
          particulars: it.particulars, hsnCode: it.hsnCode,
          quantity: Number(it.quantity) || 0, unit: it.unit,
          unitPrice: Number(it.unitPrice) || 0, gstRate: Number(it.gstRate) || 0,
        })),
        { isInterState, applyGst: showGst }
      ),
    [items, isInterState, showGst]
  );

  const locked = status === "ISSUED" && isGst || status === "CANCELLED";

  const save = async (issue = false) => {
    if (!cust.customerName.trim()) {
      toast({ title: "Error", description: "Customer name is required", variant: "destructive" });
      return;
    }
    if (!items.some((it) => it.particulars.trim() && Number(it.unitPrice) > 0)) {
      toast({ title: "Error", description: "Add at least one product line with a price", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        docType, docDate, ...cust, ...extra,
        balanceReceived: Number(balanceReceived) || 0,
        terms, authorisedSignatory: signatory,
        items: items
          .filter((it) => it.particulars.trim())
          .map((it) => ({
            particulars: it.particulars, hsnCode: it.hsnCode,
            quantity: Number(it.quantity) || 0, unit: it.unit,
            unitPrice: Number(it.unitPrice) || 0, gstRate: Number(it.gstRate) || 0,
          })),
      };
      const res = await fetch(
        savedId ? `/api/billing/documents/${savedId}` : "/api/billing/documents",
        {
          method: savedId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed to save", variant: "destructive" });
        return;
      }
      const { document } = await res.json();
      let id = document.id;
      if (issue) {
        const ir = await fetch(`/api/billing/documents/${id}/issue`, { method: "POST" });
        if (ir.ok) setStatus("ISSUED");
      }
      toast({ title: "Saved", description: `${TITLES[docType]} ${document.docNumber} saved` });
      setSavedId(id);
      if (!documentId) router.push(`/admin/billing/document/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${savedId ? "Edit" : "New"} ${TITLES[docType]}`}
        subtitle={savedId ? `Status: ${status}` : "Fill customer and product details"}
        icon={FileText}
        actions={
          <div className="flex gap-2">
            {savedId && (
              <Button
                variant="outline"
                onClick={() => window.open(`/print/${docType === "QUOTATION" ? "quotation" : "invoice"}/${savedId}`, "_blank")}
                className="bg-white text-violet-700"
              >
                <Download className="mr-2 h-4 w-4" /> Download PDF
              </Button>
            )}
          </div>
        }
      />

      {locked && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="pt-4 text-sm text-amber-900">
            This document is {status.toLowerCase()} and can no longer be edited.
          </CardContent>
        </Card>
      )}

      {/* Document + customer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-violet-200">
          <CardHeader><CardTitle className="text-violet-900">Document</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Date</Label>
              <Input type="date" value={docDate} onChange={(e) => setDocDate(e.target.value)} disabled={locked} />
            </div>
            {showGst && (
              <div className="text-sm">
                GST type:{" "}
                <Badge variant="outline" className="ml-1">
                  {isInterState ? "Inter-state (IGST)" : "Intra-state (CGST + SGST)"}
                </Badge>
                {!companyStateCode && (
                  <p className="text-xs text-amber-700 mt-1">Set your company state code in Settings for correct CGST/SGST vs IGST.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-violet-200">
          <CardHeader><CardTitle className="text-violet-900">Customer</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <div className="space-y-1 col-span-2">
              <Label>Customer Name *</Label>
              <Input value={cust.customerName} onChange={(e) => setCust({ ...cust, customerName: e.target.value })} disabled={locked} />
            </div>
            <div className="space-y-1">
              <Label>Company</Label>
              <Input value={cust.customerCompany} onChange={(e) => setCust({ ...cust, customerCompany: e.target.value })} disabled={locked} />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input value={cust.customerPhone} onChange={(e) => setCust({ ...cust, customerPhone: e.target.value })} disabled={locked} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input value={cust.customerEmail} onChange={(e) => setCust({ ...cust, customerEmail: e.target.value })} disabled={locked} />
            </div>
            <div className="space-y-1">
              <Label>State</Label>
              <Input value={cust.customerState} onChange={(e) => setCust({ ...cust, customerState: e.target.value })} disabled={locked} />
            </div>
            {showGst && (
              <>
                <div className="space-y-1">
                  <Label>State Code</Label>
                  <Input value={cust.customerStateCode} onChange={(e) => setCust({ ...cust, customerStateCode: e.target.value })} placeholder="e.g. 33" disabled={locked} />
                </div>
                <div className="space-y-1">
                  <Label>GSTIN</Label>
                  <Input value={cust.customerGstin} onChange={(e) => setCust({ ...cust, customerGstin: e.target.value })} disabled={locked} />
                </div>
              </>
            )}
            <div className="space-y-1 col-span-2">
              <Label>Billing Address</Label>
              <Textarea rows={2} value={cust.billingAddress} onChange={(e) => setCust({ ...cust, billingAddress: e.target.value })} disabled={locked} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Optional product header fields */}
      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900 text-base">Product Reference (optional)</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-3 gap-3">
          <div className="space-y-1"><Label>Model</Label><Input value={extra.itemModel} onChange={(e) => setExtra({ ...extra, itemModel: e.target.value })} disabled={locked} /></div>
          <div className="space-y-1"><Label>Serial Number</Label><Input value={extra.itemSerial} onChange={(e) => setExtra({ ...extra, itemSerial: e.target.value })} disabled={locked} /></div>
          <div className="space-y-1"><Label>Product</Label><Input value={extra.itemProductType} onChange={(e) => setExtra({ ...extra, itemProductType: e.target.value })} disabled={locked} /></div>
        </CardContent>
      </Card>

      {/* Particulars */}
      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Product Particulars</CardTitle></CardHeader>
        <CardContent>
          <ParticularsTable items={items} setItems={setItems} showGst={showGst} showHsn={isGst} />
        </CardContent>
      </Card>

      {/* Totals + terms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-violet-200">
          <CardHeader><CardTitle className="text-violet-900">Terms & Signatory</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Terms & Conditions</Label>
              <Textarea rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} disabled={locked} />
            </div>
            <div className="space-y-1">
              <Label>Authorised Signatory</Label>
              <Input value={signatory} onChange={(e) => setSignatory(e.target.value)} disabled={locked} />
            </div>
            {isInvoice && (
              <div className="space-y-1">
                <Label>Balance Received (₹)</Label>
                <Input type="number" min={0} value={balanceReceived} onChange={(e) => setBalanceReceived(e.target.value)} disabled={locked} />
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-violet-200">
          <CardHeader><CardTitle className="text-violet-900">Summary</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Subtotal" value={formatINR(totals.subTotal)} />
            {showGst && !isInterState && (
              <>
                <Row label="CGST" value={formatINR(totals.cgstTotal)} />
                <Row label="SGST" value={formatINR(totals.sgstTotal)} />
              </>
            )}
            {showGst && isInterState && <Row label="IGST" value={formatINR(totals.igstTotal)} />}
            {totals.roundOff !== 0 && <Row label="Round Off" value={formatINR(totals.roundOff)} />}
            <div className="flex justify-between border-t pt-2 text-base font-bold text-violet-800">
              <span>Grand Total</span><span>{formatINR(totals.grandTotal)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {!locked && (
        <div className="flex gap-3">
          <Button onClick={() => save(false)} disabled={saving} className="bg-violet-600 hover:bg-violet-700">
            <Save className="mr-2 h-4 w-4" /> {saving ? "Saving…" : "Save Draft"}
          </Button>
          <Button onClick={() => save(true)} disabled={saving} variant="outline">
            <CheckCircle2 className="mr-2 h-4 w-4" /> Save & Issue
          </Button>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}
