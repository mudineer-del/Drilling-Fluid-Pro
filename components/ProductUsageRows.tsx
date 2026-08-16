"use client";

import { useState } from "react";
import type { Product, Tank } from "@/lib/queries";

interface Row {
  id: number;
  productId: string;
  quantity: string;
  tankId: string;
}

let nextRowId = 1;

export function ProductUsageRows({
  products,
  tanks = [],
  initialRows = [],
}: {
  products: Product[];
  tanks?: Tank[];
  initialRows?: { productId: number; quantity: number; tankId?: number | null }[];
}) {
  const [rows, setRows] = useState<Row[]>(
    initialRows.length > 0
      ? initialRows.map((r) => ({
          id: nextRowId++,
          productId: String(r.productId),
          quantity: String(r.quantity),
          tankId: r.tankId ? String(r.tankId) : "",
        }))
      : [{ id: nextRowId++, productId: "", quantity: "", tankId: "" }]
  );

  function addRow() {
    setRows((rs) => [...rs, { id: nextRowId++, productId: "", quantity: "", tankId: "" }]);
  }

  function removeRow(id: number) {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.id !== id) : rs));
  }

  function updateRow(id: number, field: "productId" | "quantity" | "tankId", value: string) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
  }

  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={row.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            name="product_id"
            value={row.productId}
            onChange={(e) => updateRow(row.id, "productId", e.target.value)}
            className="app-input flex-1 px-3 py-2.5"
          >
            <option value="">Select product…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.unit}, {p.unit_weight_lb} lb/{p.unit}, PKR {p.unit_price}/{p.unit})
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.01"
            name="quantity"
            value={row.quantity}
            onChange={(e) => updateRow(row.id, "quantity", e.target.value)}
            placeholder="Qty"
            className="app-input w-full px-3 py-2.5 sm:w-28"
          />
          {tanks.length > 0 && (
            <select
              name="tank_id"
              value={row.tankId}
              onChange={(e) => updateRow(row.id, "tankId", e.target.value)}
              className="app-input w-full px-3 py-2.5 sm:w-40"
              title="Tank / pit (TCA-03, optional)"
            >
              <option value="">Well-level (no tank)</option>
              {tanks.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => removeRow(row.id)}
            className="self-end px-2 text-slate-400 hover:text-red-600 sm:self-auto"
            aria-label="Remove product row"
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={addRow}
        className="text-sm font-semibold text-blue-700 hover:text-blue-800"
      >
        + Add product
      </button>
    </div>
  );
}
