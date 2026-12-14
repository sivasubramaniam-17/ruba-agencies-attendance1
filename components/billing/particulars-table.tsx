"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2 } from "lucide-react";
import { formatINR } from "@/lib/money";

export interface LineItem {
  particulars: string;
  hsnCode: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  gstRate: string;
}

export const emptyLine = (gstRate = ""): LineItem => ({
  particulars: "",
  hsnCode: "",
  quantity: "1",
  unit: "",
  unitPrice: "",
  gstRate,
});

export function ParticularsTable({
  items,
  setItems,
  showGst,
  showHsn,
}: {
  items: LineItem[];
  setItems: (items: LineItem[]) => void;
  showGst: boolean;
  showHsn: boolean;
}) {
  const update = (i: number, key: keyof LineItem, value: string) => {
    const next = items.slice();
    next[i] = { ...next[i], [key]: value };
    setItems(next);
  };
  const addRow = () => setItems([...items, emptyLine(showGst ? items[0]?.gstRate ?? "" : "")]);
  const removeRow = (i: number) => setItems(items.filter((_, idx) => idx !== i));
  const lineAmount = (it: LineItem) => (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);

  return (
    <div className="space-y-3">
      <div className="rounded-md border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-violet-50 text-violet-900">
            <tr>
              <th className="p-2 text-left w-10">#</th>
              <th className="p-2 text-left">Product Particulars</th>
              {showHsn && <th className="p-2 text-left w-28">HSN/SAC</th>}
              <th className="p-2 text-right w-20">Qty</th>
              <th className="p-2 text-left w-20">Unit</th>
              <th className="p-2 text-right w-28">Unit Price</th>
              {showGst && <th className="p-2 text-right w-20">GST %</th>}
              <th className="p-2 text-right w-28">Amount</th>
              <th className="p-2 w-10" />
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-t">
                <td className="p-2 text-muted-foreground">{i + 1}</td>
                <td className="p-1">
                  <Input value={it.particulars} onChange={(e) => update(i, "particulars", e.target.value)} placeholder="e.g. AC Main Board" />
                </td>
                {showHsn && (
                  <td className="p-1">
                    <Input value={it.hsnCode} onChange={(e) => update(i, "hsnCode", e.target.value)} />
                  </td>
                )}
                <td className="p-1">
                  <Input type="number" min={0} className="text-right" value={it.quantity} onChange={(e) => update(i, "quantity", e.target.value)} />
                </td>
                <td className="p-1">
                  <Input value={it.unit} onChange={(e) => update(i, "unit", e.target.value)} placeholder="Nos" />
                </td>
                <td className="p-1">
                  <Input type="number" min={0} className="text-right" value={it.unitPrice} onChange={(e) => update(i, "unitPrice", e.target.value)} />
                </td>
                {showGst && (
                  <td className="p-1">
                    <Input type="number" min={0} className="text-right" value={it.gstRate} onChange={(e) => update(i, "gstRate", e.target.value)} />
                  </td>
                )}
                <td className="p-2 text-right whitespace-nowrap">{formatINR(lineAmount(it))}</td>
                <td className="p-1 text-center">
                  <Button variant="ghost" size="icon" onClick={() => removeRow(i)} disabled={items.length === 1}>
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button variant="outline" size="sm" onClick={addRow}>
        <Plus className="mr-2 h-4 w-4" /> Add Row
      </Button>
    </div>
  );
}
