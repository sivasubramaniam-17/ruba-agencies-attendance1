"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentForm } from "@/components/billing/document-form";

export default function NewGstInvoicePage() {
  return (
    <BillingPage>
      <DocumentForm docType="GST_INVOICE" />
    </BillingPage>
  );
}
