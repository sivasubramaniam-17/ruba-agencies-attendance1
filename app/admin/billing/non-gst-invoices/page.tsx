"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentList } from "@/components/billing/document-list";

export default function NonGstInvoicesPage() {
  return (
    <BillingPage>
      <DocumentList docType="NON_GST_INVOICE" title="Without GST Invoices" newHref="/admin/billing/non-gst-invoices/new" />
    </BillingPage>
  );
}
