import { round2 } from "@/lib/money";

export interface RawItem {
  particulars?: string;
  hsnCode?: string | null;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  gstRate: number; // percent, e.g. 18
}

export interface ComputedItem extends RawItem {
  serial: number;
  lineAmount: number;
  lineCgst: number;
  lineSgst: number;
  lineIgst: number;
}

export interface DocumentTotals {
  items: ComputedItem[];
  subTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  roundOff: number;
  grandTotal: number;
}

interface Options {
  isInterState: boolean;
  applyGst: boolean; // false for NON_GST_INVOICE (and GST-less quotations)
  roundToRupee?: boolean;
}

// Single source of truth for billing arithmetic. Always run on the server so the
// stored totals never trust client-submitted numbers.
export function computeTotals(rawItems: RawItem[], opts: Options): DocumentTotals {
  const { isInterState, applyGst, roundToRupee = true } = opts;

  let subTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const items: ComputedItem[] = rawItems.map((it, i) => {
    const qty = Number(it.quantity) || 0;
    const price = Number(it.unitPrice) || 0;
    const rate = applyGst ? Number(it.gstRate) || 0 : 0;
    const lineAmount = round2(qty * price);

    let lineCgst = 0;
    let lineSgst = 0;
    let lineIgst = 0;
    if (applyGst && rate > 0) {
      if (isInterState) {
        lineIgst = round2((lineAmount * rate) / 100);
      } else {
        lineCgst = round2((lineAmount * (rate / 2)) / 100);
        lineSgst = round2((lineAmount * (rate / 2)) / 100);
      }
    }

    subTotal += lineAmount;
    cgstTotal += lineCgst;
    sgstTotal += lineSgst;
    igstTotal += lineIgst;

    return {
      ...it,
      gstRate: rate,
      serial: i + 1,
      lineAmount,
      lineCgst,
      lineSgst,
      lineIgst,
    };
  });

  subTotal = round2(subTotal);
  cgstTotal = round2(cgstTotal);
  sgstTotal = round2(sgstTotal);
  igstTotal = round2(igstTotal);
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);

  const rawGrand = subTotal + taxTotal;
  const grandTotal = roundToRupee ? Math.round(rawGrand) : round2(rawGrand);
  const roundOff = round2(grandTotal - rawGrand);

  return { items, subTotal, cgstTotal, sgstTotal, igstTotal, taxTotal, roundOff, grandTotal };
}
