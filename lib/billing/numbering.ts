import type { Prisma, BillingDocType } from "@prisma/client";

// Indian financial year (Apr–Mar) for a date, e.g. "2026-27".
export function financialYear(date = new Date()): string {
  const y = date.getFullYear();
  const m = date.getMonth(); // 0-based
  const startYear = m >= 3 ? y : y - 1; // Jan–Mar belong to previous FY
  const endYY = String((startYear + 1) % 100).padStart(2, "0");
  return `${startYear}-${endYY}`;
}

function prefixFor(docType: BillingDocType, settings: {
  quotationPrefix?: string | null;
  invoicePrefix?: string | null;
  nonGstPrefix?: string | null;
}): string {
  if (docType === "QUOTATION") return settings.quotationPrefix || "QUO";
  if (docType === "GST_INVOICE") return settings.invoicePrefix || "INV";
  return settings.nonGstPrefix || "BOS";
}

// Atomically allocate the next document number inside a transaction. Must be
// called with the interactive transaction client so the increment is race-safe.
export async function nextDocNumber(
  tx: Prisma.TransactionClient,
  docType: BillingDocType,
  settings: { quotationPrefix?: string | null; invoicePrefix?: string | null; nonGstPrefix?: string | null },
  date = new Date()
): Promise<string> {
  const fy = financialYear(date);
  const prefix = prefixFor(docType, settings);

  const seq = await tx.documentSequence.upsert({
    where: { docType_financialYear: { docType, financialYear: fy } },
    create: { docType, financialYear: fy, prefix, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });

  const padded = String(seq.lastNumber).padStart(3, "0");
  return `${prefix}/${fy}/${padded}`;
}
