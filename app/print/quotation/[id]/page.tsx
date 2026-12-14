"use client";

import { use } from "react";
import { DocumentPrint } from "@/components/billing/document-print";

export default function QuotationPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DocumentPrint id={id} />;
}
