"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentForm } from "@/components/billing/document-form";

export default function NewNonGstInvoicePage() {
  return (
    <BillingPage>
      <DocumentForm docType="NON_GST_INVOICE" />
    </BillingPage>
  );
}
