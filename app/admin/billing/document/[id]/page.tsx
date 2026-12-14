"use client";

import { use } from "react";
import useSWR from "swr";
import { BillingPage } from "@/components/billing/billing-page";
import { DocumentForm } from "@/components/billing/document-form";

const fetcher = (url: string) => fetch(url).then((r) => r.json());

export default function EditDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  // Fetch (deduped with the form's own fetch) to know the docType for labels/flags.
  const { data, isLoading } = useSWR<{ document: { docType: "QUOTATION" | "GST_INVOICE" | "NON_GST_INVOICE" } }>(
    `/api/billing/documents/${id}`,
    fetcher
  );

  return (
    <BillingPage>
      {isLoading || !data?.document ? (
        <div className="text-center py-10 text-muted-foreground">Loading document…</div>
      ) : (
        <DocumentForm docType={data.document.docType} documentId={id} />
      )}
    </BillingPage>
  );
}
