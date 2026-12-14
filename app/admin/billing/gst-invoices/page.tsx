"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentList } from "@/components/billing/document-list";

export default function GstInvoicesPage() {
  return (
    <BillingPage>
      <DocumentList docType="GST_INVOICE" title="GST Invoices" newHref="/admin/billing/gst-invoices/new" />
    </BillingPage>
  );
}
