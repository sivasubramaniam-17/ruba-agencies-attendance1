"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentForm } from "@/components/billing/document-form";

export default function NewQuotationPage() {
  return (
    <BillingPage>
      <DocumentForm docType="QUOTATION" />
    </BillingPage>
  );
}
