"use client";

import { useEffect, useState } from "react";

const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0);

interface Item {
  serial: number; particulars: string; hsnCode: string | null; quantity: number;
  unit: string | null; unitPrice: number; gstRate: number; lineAmount: number;
}
interface Doc {
  docType: "QUOTATION" | "GST_INVOICE" | "NON_GST_INVOICE";
  docNumber: string; docDate: string; status: string;
  customerName: string; customerCompany: string | null; customerPhone: string | null;
  customerEmail: string | null; billingAddress: string | null; customerState: string | null;
  customerStateCode: string | null; customerGstin: string | null; placeOfSupply: string | null;
  isInterState: boolean;
  companyName: string | null; companyAddress: string | null; companyPhone: string | null;
  companyEmail: string | null; companyGstin: string | null; bankDetails: string | null;
  itemModel: string | null; itemSerial: string | null; itemProductType: string | null;
  subTotal: number; cgstTotal: number; sgstTotal: number; igstTotal: number;
  roundOff: number; grandTotal: number; amountInWords: string | null;
  balanceReceived: number; balanceDue: number;
  terms: string | null; authorisedSignatory: string | null;
  items: Item[];
}

const TITLE: Record<Doc["docType"], string> = {
  QUOTATION: "QUOTATION",
  GST_INVOICE: "TAX INVOICE",
  NON_GST_INVOICE: "BILL OF SUPPLY",
};

export function DocumentPrint({ id }: { id: string }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/billing/documents/${id}`);
        if (!res.ok) { setError("Failed to load document"); return; }
        const d = await res.json();
        setDoc(d.document);
      } catch { setError("Failed to load document"); }
    })();
  }, [id]);

  // Use the browser's native print-to-PDF engine: it renders crisp VECTOR text
  // (unlike image-based html2canvas, which drops punctuation and merges words).
  // The save dialog defaults to "Save as PDF".
  const downloadPdf = () => {
    document.title = doc ? doc.docNumber.replace(/\//g, "-") : "document";
    window.print();
  };

  if (error) return <div style={{ padding: 32, color: "#dc2626" }}>{error}</div>;
  if (!doc) return <div style={{ padding: 32, color: "#6b7280" }}>Loading…</div>;

  const isGst = doc.docType === "GST_INVOICE";
  const showGst = doc.docType !== "NON_GST_INVOICE";

  return (
    <div className="wrap">
      <div className="toolbar no-print">
        <button onClick={downloadPdf}>⬇  Download PDF</button>
        <div className="hint">In the dialog, choose <b>Save as PDF</b> as the destination.</div>
      </div>

      <div className="sheet" id="sheet">
        {/* Header */}
        <header className="head">
          <div className="brand">
            <img src="/logo.png" alt="" className="logo" />
            <div>
              <h1>{doc.companyName}</h1>
              {doc.companyAddress && <p>{doc.companyAddress}</p>}
              <p>{[doc.companyPhone && `Ph: ${doc.companyPhone}`, doc.companyEmail].filter(Boolean).join("   ·   ")}</p>
              {doc.companyGstin && <p className="gstin">GSTIN: {doc.companyGstin}</p>}
            </div>
          </div>
          <div className="docbox">
            <div className="doctitle">{TITLE[doc.docType]}</div>
            <table className="metatab">
              <tbody>
                <tr><td>No.</td><td><b>{doc.docNumber}</b></td></tr>
                <tr><td>Date</td><td><b>{doc.docDate.slice(0, 10)}</b></td></tr>
                {doc.status !== "ISSUED" && <tr><td>Status</td><td><b>{doc.status}</b></td></tr>}
              </tbody>
            </table>
          </div>
        </header>
        <div className="accent" />

        {/* Parties */}
        <section className="parties">
          <div className="party">
            <div className="party-h">Bill To</div>
            <div className="pname">{doc.customerName}</div>
            {doc.customerCompany && <div>{doc.customerCompany}</div>}
            {doc.billingAddress && <div>{doc.billingAddress}</div>}
            {doc.customerState && <div>State: {doc.customerState}{doc.customerStateCode ? `  ·  Code: ${doc.customerStateCode}` : ""}</div>}
            {doc.customerPhone && <div>Ph: {doc.customerPhone}</div>}
            {isGst && doc.customerGstin && <div>GSTIN: {doc.customerGstin}</div>}
          </div>
          <div className="party alt">
            <div className="party-h">Details</div>
            {isGst && doc.placeOfSupply && <div>Place of supply: <b>{doc.placeOfSupply}</b></div>}
            {isGst && <div>Tax type: <b>{doc.isInterState ? "Inter-state (IGST)" : "Intra-state (CGST+SGST)"}</b></div>}
            {doc.itemProductType && <div>Product: {doc.itemProductType}</div>}
            {doc.itemModel && <div>Model: {doc.itemModel}</div>}
            {doc.itemSerial && <div>Serial: {doc.itemSerial}</div>}
            {!isGst && !doc.itemProductType && !doc.itemModel && !doc.itemSerial && (
              <div className="muted">—</div>
            )}
          </div>
        </section>

        {/* Items */}
        <div className="tablewrap">
        <table className="grid">
          <thead>
            <tr>
              <th className="c">#</th>
              <th className="left">Product / Particulars</th>
              {isGst && <th className="c">HSN/SAC</th>}
              <th className="c">Qty</th>
              <th className="c">Unit</th>
              <th className="num">Rate</th>
              {isGst && <th className="num">GST%</th>}
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((it) => (
              <tr key={it.serial}>
                <td className="c">{it.serial}</td>
                <td className="left">{it.particulars}</td>
                {isGst && <td className="c">{it.hsnCode || "—"}</td>}
                <td className="c">{it.quantity}</td>
                <td className="c">{it.unit || "—"}</td>
                <td className="num">{inr(it.unitPrice)}</td>
                {isGst && <td className="num">{it.gstRate}%</td>}
                <td className="num">{inr(it.lineAmount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        {/* Lower: words/bank/terms (left) + totals (right) */}
        <section className="lower">
          <div className="lower-left">
            {doc.amountInWords && (
              <div className="words">
                <span>Amount in words</span>
                <b>{doc.amountInWords}</b>
              </div>
            )}
            {doc.bankDetails && (
              <div className="block"><div className="block-h">Bank Details</div><div>{doc.bankDetails}</div></div>
            )}
            {doc.terms && (
              <div className="block"><div className="block-h">Terms &amp; Conditions</div><div className="terms">{doc.terms}</div></div>
            )}
          </div>

          <div className="lower-right">
            <table className="totals">
              <tbody>
                <tr><td>Subtotal</td><td className="num">{inr(doc.subTotal)}</td></tr>
                {showGst && !doc.isInterState && (
                  <>
                    <tr><td>CGST</td><td className="num">{inr(doc.cgstTotal)}</td></tr>
                    <tr><td>SGST</td><td className="num">{inr(doc.sgstTotal)}</td></tr>
                  </>
                )}
                {showGst && doc.isInterState && <tr><td>IGST</td><td className="num">{inr(doc.igstTotal)}</td></tr>}
                {doc.roundOff !== 0 && <tr><td>Round Off</td><td className="num">{inr(doc.roundOff)}</td></tr>}
                {doc.docType !== "QUOTATION" && doc.balanceReceived > 0 && (
                  <tr><td>Received</td><td className="num">{inr(doc.balanceReceived)}</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="grand"><td>Grand Total</td><td className="num">{inr(doc.grandTotal)}</td></tr>
                {doc.docType !== "QUOTATION" && doc.balanceDue > 0 && (
                  <tr className="due"><td>Balance Due</td><td className="num">{inr(doc.balanceDue)}</td></tr>
                )}
              </tfoot>
            </table>
          </div>
        </section>

        <div className="docbottom">
          <div className="sign">
            <div>For <b>{doc.companyName}</b></div>
            <div className="sig-line" />
            <div className="muted">{doc.authorisedSignatory || "Authorised Signatory"}</div>
          </div>
          <div className="pagefoot">This is a computer-generated {TITLE[doc.docType].toLowerCase()}.</div>
        </div>
      </div>

      <style>{`
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { margin: 0; background: #eef0f4; }
        .wrap { font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #1f2937; }
        .toolbar { padding: 16px; text-align: center; }
        .toolbar button {
          background: #4f46e5; color: #fff; border: 0; padding: 11px 26px; border-radius: 10px;
          font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 4px 12px rgba(79,70,229,.35);
        }
        .toolbar button:disabled { opacity: .6; cursor: default; }
        .toolbar .hint { margin-top: 8px; font-size: 12px; color: #6b7280; }

        /* Full A4 page in normal block flow (so tables honour width:100%).
           The signature + footer are pinned to the bottom via absolute positioning. */
        .sheet {
          position: relative;
          width: 210mm; min-height: 297mm;
          margin: 0 auto 28px; padding: 14mm 13mm 46mm; background: #fff;
          border-top: 6px solid #4f46e5; box-shadow: 0 6px 26px rgba(0,0,0,.12);
        }
        .docbottom { position: absolute; left: 13mm; right: 13mm; bottom: 12mm; }

        .head { display: grid; grid-template-columns: 1fr auto; gap: 20px; align-items: flex-start; }
        .brand { display: flex; gap: 14px; align-items: flex-start; }
        .logo { height: 58px; width: 58px; object-fit: contain; border-radius: 6px; }
        .brand h1 { margin: 0; font-size: 23px; color: #4338ca; letter-spacing: .3px; font-weight: 800; }
        .brand p { margin: 2px 0; font-size: 11px; color: #6b7280; }
        .brand .gstin { color: #374151; font-weight: 600; }
        .docbox { text-align: right; min-width: 210px; }
        .doctitle {
          font-size: 18px; font-weight: 800; letter-spacing: 2px; color: #fff;
          background: linear-gradient(135deg,#4f46e5,#7c3aed); padding: 8px 16px; border-radius: 8px; display: inline-block;
        }
        .metatab { margin-left: auto; margin-top: 10px; font-size: 12px; border-collapse: collapse; }
        .metatab td { padding: 2px 6px; }
        .metatab td:first-child { color: #9ca3af; text-align: right; }
        .metatab td:last-child { text-align: right; }

        .accent { height: 3px; background: linear-gradient(90deg,#4f46e5,#7c3aed,#a855f7); border-radius: 3px; margin: 12px 0 16px; }

        .parties { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
        .party { border: 1px solid #e5e7eb; border-radius: 10px; padding: 12px 14px; font-size: 12px; }
        .party.alt { background: #faf9ff; }
        .party-h { font-size: 10.5px; text-transform: uppercase; letter-spacing: 1px; color: #7c3aed; font-weight: 700; margin-bottom: 6px; }
        .party .pname { font-size: 14px; font-weight: 700; color: #111827; }
        .party div { margin: 1px 0; }
        .muted { color: #9ca3af; }

        .tablewrap { width: 100%; }
        table.grid { width: 100%; table-layout: auto; border-collapse: collapse; font-size: 11.5px; }
        table.grid thead th {
          background: #312e81; color: #fff; padding: 9px 10px; font-weight: 600; letter-spacing: .3px;
        }
        table.grid th.left, table.grid td.left { text-align: left; }
        table.grid th.c, table.grid td.c { text-align: center; }
        table.grid th.num, table.grid td.num { text-align: right; white-space: nowrap; }
        table.grid tbody td { padding: 9px 10px; border-bottom: 1px solid #eef0f4; }
        table.grid tbody tr:nth-child(even) { background: #faf9ff; }

        .lower { display: grid; grid-template-columns: 1fr 300px; gap: 20px; margin-top: 16px; }
        .words { background: #f5f3ff; border: 1px solid #e9e5ff; border-radius: 10px; padding: 10px 12px; font-size: 12px; margin-bottom: 12px; }
        .words span { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #7c3aed; margin-bottom: 2px; }
        .block { font-size: 11px; margin-bottom: 10px; }
        .block-h { font-weight: 700; color: #374151; margin-bottom: 2px; }
        .terms { white-space: pre-wrap; color: #4b5563; }

        table.totals { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        table.totals td { padding: 7px 10px; }
        table.totals tbody td:first-child { color: #6b7280; }
        table.totals .num { text-align: right; }
        table.totals tbody tr { border-bottom: 1px solid #f1f1f5; }
        table.totals tfoot .grand td { background: #312e81; color: #fff; font-weight: 800; font-size: 14px; }
        table.totals tfoot .due td { background: #fef2f2; color: #b91c1c; font-weight: 700; }

        /* Signature sits bottom-right; footer line beneath it. */
        .sign { margin-left: auto; width: 240px; text-align: center; font-size: 12px; }
        .sig-line { border-top: 1px solid #374151; margin: 26px 16px 4px; }

        .pagefoot { margin-top: 14px; padding-top: 10px; text-align: center; font-size: 10px; color: #9ca3af; border-top: 1px solid #eee; }

        @media print {
          body { background: #fff; }
          .no-print { display: none !important; }
          /* margin:0 on @page removes the browser's date/URL header & footer;
             the page margins live inside the sheet instead. */
          .sheet { box-shadow: none; margin: 0; width: auto; border-top: 6px solid #4f46e5; padding: 12mm 12mm 44mm; }
          .docbottom { left: 12mm; right: 12mm; bottom: 10mm; }
          table.grid thead { display: table-header-group; }
          tr { page-break-inside: avoid; }
        }
        @page { size: A4; margin: 0; }
      `}</style>
    </div>
  );
}
