import { computeTotals, type RawItem } from "@/lib/billing/calc";
import { amountInWords } from "@/lib/billing/words";
import type { BillingDocType } from "@prisma/client";

type Settings = {
  companyName?: string | null;
  companyAddress?: string | null;
  companyPhone?: string | null;
  companyEmail?: string | null;
  companyGstin?: string | null;
  companyState?: string | null;
  companyStateCode?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankIfsc?: string | null;
  bankBranch?: string | null;
};

export function composeBankDetails(s: Settings): string | null {
  const parts = [
    s.bankName ? `Bank: ${s.bankName}` : null,
    s.bankAccountNo ? `A/C: ${s.bankAccountNo}` : null,
    s.bankIfsc ? `IFSC: ${s.bankIfsc}` : null,
    s.bankBranch ? `Branch: ${s.bankBranch}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join("  |  ") : null;
}

export interface DocPayload {
  docType: BillingDocType;
  docDate?: string;
  customerName: string;
  customerCompany?: string;
  customerPhone?: string;
  customerEmail?: string;
  billingAddress?: string;
  customerState?: string;
  customerStateCode?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  itemModel?: string;
  itemSerial?: string;
  itemProductType?: string;
  balanceReceived?: number;
  terms?: string;
  authorisedSignatory?: string;
  notes?: string;
  items: RawItem[];
}

// Build the full set of persisted fields (totals, tax split, company snapshot,
// amount in words) from a request payload. Used by both create and edit so the
// server is always the single source of truth for the numbers.
export function buildDocumentData(payload: DocPayload, settings: Settings) {
  const applyGst = payload.docType !== "NON_GST_INVOICE";

  // Interstate when both state codes are known and differ.
  const companyStateCode = settings.companyStateCode ?? null;
  const custCode = payload.customerStateCode?.trim() || null;
  const isInterState = Boolean(
    applyGst && companyStateCode && custCode && companyStateCode !== custCode
  );

  const totals = computeTotals(payload.items || [], { isInterState, applyGst });
  const balanceReceived = Number(payload.balanceReceived) || 0;

  return {
    scalars: {
      docDate: payload.docDate ? new Date(payload.docDate) : new Date(),
      customerName: payload.customerName.trim(),
      customerCompany: payload.customerCompany || null,
      customerPhone: payload.customerPhone || null,
      customerEmail: payload.customerEmail || null,
      billingAddress: payload.billingAddress || null,
      customerState: payload.customerState || null,
      customerStateCode: custCode,
      customerGstin: payload.customerGstin || null,
      placeOfSupply: payload.placeOfSupply || payload.customerState || null,
      isInterState,
      // Company snapshot
      companyName: settings.companyName ?? null,
      companyAddress: settings.companyAddress ?? null,
      companyPhone: settings.companyPhone ?? null,
      companyEmail: settings.companyEmail ?? null,
      companyGstin: settings.companyGstin ?? null,
      companyState: settings.companyState ?? null,
      companyStateCode,
      bankDetails: composeBankDetails(settings),
      itemModel: payload.itemModel || null,
      itemSerial: payload.itemSerial || null,
      itemProductType: payload.itemProductType || null,
      subTotal: totals.subTotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      taxTotal: totals.taxTotal,
      roundOff: totals.roundOff,
      grandTotal: totals.grandTotal,
      amountInWords: amountInWords(totals.grandTotal),
      balanceReceived,
      balanceDue: Math.max(0, Math.round((totals.grandTotal - balanceReceived) * 100) / 100),
      terms: payload.terms || null,
      authorisedSignatory: payload.authorisedSignatory || null,
      notes: payload.notes || null,
    },
    items: totals.items.map((it) => ({
      serial: it.serial,
      particulars: (it.particulars || "").trim(),
      hsnCode: it.hsnCode || null,
      quantity: Number(it.quantity) || 0,
      unit: it.unit || null,
      unitPrice: Number(it.unitPrice) || 0,
      gstRate: it.gstRate,
      lineAmount: it.lineAmount,
      lineCgst: it.lineCgst,
      lineSgst: it.lineSgst,
      lineIgst: it.lineIgst,
    })),
  };
}
