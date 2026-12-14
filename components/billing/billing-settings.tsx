"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { Settings, Save } from "lucide-react";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

const FIELDS = [
  "companyName", "companyAddress", "companyPhone", "companyEmail",
  "companyGstin", "companyState", "companyStateCode",
  "bankName", "bankAccountNo", "bankIfsc", "bankBranch",
  "defaultGstRate", "quotationPrefix", "invoicePrefix", "nonGstPrefix",
  "defaultQuotationTerms", "defaultInvoiceTerms",
] as const;

type Form = Record<(typeof FIELDS)[number], string> & {
  workingHoursStart: string;
  workingHoursEnd: string;
};

const empty: Form = {
  companyName: "", companyAddress: "", companyPhone: "", companyEmail: "",
  companyGstin: "", companyState: "", companyStateCode: "",
  bankName: "", bankAccountNo: "", bankIfsc: "", bankBranch: "",
  defaultGstRate: "18", quotationPrefix: "QUO", invoicePrefix: "INV", nonGstPrefix: "BOS",
  defaultQuotationTerms: "", defaultInvoiceTerms: "",
  workingHoursStart: "09:00", workingHoursEnd: "17:00",
};

export function BillingSettings() {
  const { toast } = useToast();
  const { data, mutate } = useSWR<{ settings: Record<string, unknown> | null }>("/api/admin/settings", fetcher, {
    revalidateOnFocus: false,
  });
  const [form, setForm] = useState<Form>(empty);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const s = data?.settings as Record<string, unknown> | null;
    if (!s) return;
    const next = { ...empty };
    for (const k of Object.keys(next) as (keyof Form)[]) {
      if (s[k] !== undefined && s[k] !== null) next[k] = String(s[k]);
    }
    setForm(next);
  }, [data]);

  const set = (k: keyof Form, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      // Include working hours (required by the settings endpoint) unchanged.
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        toast({ title: "Saved", description: "Billing settings updated" });
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const Text = ({ k, label, placeholder }: { k: keyof Form; label: string; placeholder?: string }) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} />
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing Settings"
        subtitle="Company tax details, bank info, defaults and numbering"
        icon={Settings}
        actions={
          <Button onClick={save} disabled={saving} className="bg-white font-semibold text-violet-700 hover:bg-violet-50">
            <Save className="mr-2 h-4 w-4" /> {saving ? "Saving…" : "Save"}
          </Button>
        }
      />

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Company & Tax</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Text k="companyName" label="Company Name" />
          <Text k="companyGstin" label="Company GSTIN" />
          <Text k="companyAddress" label="Address" />
          <Text k="companyPhone" label="Phone" />
          <Text k="companyEmail" label="Email" />
          <Text k="companyState" label="State" />
          <Text k="companyStateCode" label="State Code" placeholder="e.g. 33" />
          <Text k="defaultGstRate" label="Default GST Rate (%)" />
        </CardContent>
      </Card>

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Bank Details</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Text k="bankName" label="Bank Name" />
          <Text k="bankAccountNo" label="Account Number" />
          <Text k="bankIfsc" label="IFSC" />
          <Text k="bankBranch" label="Branch" />
        </CardContent>
      </Card>

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Numbering & Default Terms</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Text k="quotationPrefix" label="Quotation Prefix" />
            <Text k="invoicePrefix" label="Invoice Prefix" />
            <Text k="nonGstPrefix" label="Bill of Supply Prefix" />
          </div>
          <p className="text-xs text-muted-foreground">
            Numbers are generated as PREFIX/FY/001 and reset each financial year (e.g. INV/2026-27/044).
          </p>
          <div className="space-y-1">
            <Label>Default Quotation Terms</Label>
            <Textarea rows={3} value={form.defaultQuotationTerms} onChange={(e) => set("defaultQuotationTerms", e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Default Invoice Terms</Label>
            <Textarea rows={3} value={form.defaultInvoiceTerms} onChange={(e) => set("defaultInvoiceTerms", e.target.value)} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
