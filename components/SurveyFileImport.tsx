"use client";

import { useState } from "react";
import { importSurveyStations, SurveyImportResult } from "@/lib/actions-survey";

export function SurveyFileImport({ wellId }: { wellId: number }) {
  const [result, setResult] = useState<SurveyImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("well_id", String(wellId));
      fd.append("file", file);
      const res = await importSurveyStations(fd);
      setResult(res);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  return (
    <div className="app-card space-y-3 p-5">
      <h2 className="text-sm font-semibold text-slate-700">Import survey stations from file</h2>
      <p className="text-xs text-slate-500">
        CSV, tab/whitespace-delimited ASCII, .xlsx, or legacy .xls — expects MD/Inc/Azi columns (header optional;
        if omitted, columns are assumed in that order). MD in metres is auto-converted to feet when the header
        says so. Re-importing updates existing stations at the same MD.
      </p>
      <input
        type="file"
        accept=".csv,.txt,.tsv,.asc,.xlsx,.xls"
        onChange={handleFile}
        disabled={busy}
        className="text-sm"
      />
      {busy && <p className="text-xs text-slate-500">Importing…</p>}
      {result && !result.ok && <p className="text-xs text-red-700">{result.error}</p>}
      {result && result.ok && (
        <p className="text-xs text-emerald-700">
          Imported {result.inserted} new station(s), updated {result.updated}
          {result.skipped > 0 ? `, skipped ${result.skipped} invalid row(s)` : ""}.
        </p>
      )}
    </div>
  );
}
