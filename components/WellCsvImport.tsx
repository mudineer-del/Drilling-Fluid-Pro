"use client";

import { useState } from "react";
import { importWells } from "@/lib/actions";

function parseCsv(text: string): string[][] {
  return text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(",").map((cell) => cell.trim()));
}

export function WellCsvImport() {
  const [result, setResult] = useState<{ inserted: number; skipped: number } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const text = await file.text();
      const rows = parseCsv(text);
      const [header, ...dataRows] = rows;
      const colIndex = (col: string) => header.findIndex((h) => h.toLowerCase() === col);

      const fd = new FormData();
      for (const row of dataRows) {
        if (row.every((c) => !c)) continue;
        fd.append("name", row[colIndex("name")] ?? "");
        fd.append("field", row[colIndex("field")] ?? "");
        fd.append("rig", row[colIndex("rig")] ?? "");
        fd.append("status", row[colIndex("status")] || "Active");
        fd.append("spud_date", row[colIndex("spud_date")] ?? "");
      }
      const res = await importWells(fd);
      setResult(res);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="app-card space-y-3 p-5">
      <h2 className="text-sm font-semibold text-slate-700">Import wells from CSV (WDM-04)</h2>
      <p className="text-xs text-slate-500">Expected columns: name, field, rig, status, spud_date.</p>
      <input type="file" accept=".csv,text/csv" onChange={handleFile} disabled={busy} className="text-sm" />
      {busy && <p className="text-xs text-slate-500">Importing…</p>}
      {result && (
        <p className="text-xs text-emerald-700">
          Imported {result.inserted} well(s){result.skipped > 0 ? `, skipped ${result.skipped} (duplicate name or invalid row)` : ""}.
        </p>
      )}
    </div>
  );
}
