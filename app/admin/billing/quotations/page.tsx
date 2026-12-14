"use client";

import { BillingPage } from "@/components/billing/billing-page";
import { DocumentList } from "@/components/billing/document-list";

export default function QuotationsPage() {
  return (
    <BillingPage>
      <DocumentList docType="QUOTATION" title="Quotations" newHref="/admin/billing/quotations/new" />
    </BillingPage>
  );
}
