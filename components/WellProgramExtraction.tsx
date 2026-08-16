"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  extractWellProgramLocal,
  extractWellProgramAI,
  saveWellProgramData,
  WellProgramExtractResult,
} from "@/lib/actions-wellprogram";
import type { ExtractedCasing, ExtractedFormation, ExtractedMudProgram, WellProgramExtractionResult } from "@/lib/wellProgramTypes";
import type { WellDocument } from "@/lib/queries";

const EMPTY_RESULT: WellProgramExtractionResult = { formations: [], casing: [], mudProgram: null, warnings: [] };

function blankCasing(): ExtractedCasing {
  return { type: "", od_in: 0, id_in: 0, weight_ppf: null, grade: null, top_depth_ft: 0, bottom_depth_ft: 0 };
}
function blankFormation(): ExtractedFormation {
  return { formation_name: "", top_depth_ft: 0, pressure_gradient_psift: null, remarks: null };
}

export function WellProgramExtraction({ wellId, documents }: { wellId: number; documents: WellDocument[] }) {
  const router = useRouter();
  const wellProgramDocs = documents.filter((d) => d.doc_type === "Well Program");

  const [documentId, setDocumentId] = useState<number | null>(wellProgramDocs[0]?.id ?? null);
  const [busy, setBusy] = useState<"local" | "ai" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [data, setData] = useState<WellProgramExtractionResult>(EMPTY_RESULT);
  const [touched, setTouched] = useState(false);

  async function runExtraction(method: "local" | "ai") {
    if (documentId == null) return;
    setBusy(method);
    setError(null);
    setSaved(false);
    try {
      const result: WellProgramExtractResult =
        method === "local" ? await extractWellProgramLocal(documentId) : await extractWellProgramAI(documentId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setData(result.data);
      setTouched(true);
    } finally {
      setBusy(null);
    }
  }

  async function handleSave() {
    setBusy("save");
    setError(null);
    try {
      const result = await saveWellProgramData(wellId, data);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  function updateCasing(idx: number, patch: Partial<ExtractedCasing>) {
    setData((d) => ({ ...d, casing: d.casing.map((c, i) => (i === idx ? { ...c, ...patch } : c)) }));
  }
  function updateFormation(idx: number, patch: Partial<ExtractedFormation>) {
    setData((d) => ({ ...d, formations: d.formations.map((f, i) => (i === idx ? { ...f, ...patch } : f)) }));
  }
  function updateMud(patch: Partial<ExtractedMudProgram>) {
    setData((d) => ({
      ...d,
      mudProgram: {
        planned_depth_ft: null,
        planned_mud_weight_ppg: null,
        planned_pv: null,
        planned_yp: null,
        planned_total_cost: null,
        notes: null,
        ...d.mudProgram,
        ...patch,
      },
    }));
  }

  const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  return (
    <div className="app-card space-y-4 p-5">
      <div>
        <h2 className="text-sm font-bold text-slate-900">Extract from uploaded Well Program PDF</h2>
        <p className="mt-1 text-xs text-slate-500">
          Extracted data is staged here for review and editing — nothing is saved until you click &quot;Save as planned
          program&quot;. Local extraction is free and reads only embedded text (won&apos;t work on scanned pages). AI
          extraction (Claude) can also read scanned/image pages but requires an API key configured on the server.
        </p>
      </div>

      {wellProgramDocs.length === 0 ? (
        <p className="text-sm text-slate-500">Upload a &quot;Well Program&quot; PDF above first.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Well Program document</label>
              <select
                value={documentId ?? ""}
                onChange={(e) => setDocumentId(Number(e.target.value))}
                disabled={busy !== null}
                className="app-input px-2 py-1.5 text-sm"
              >
                {wellProgramDocs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => runExtraction("local")}
              disabled={busy !== null || documentId == null}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy === "local" ? "Extracting…" : "Extract (Local, free)"}
            </button>
            <button
              type="button"
              onClick={() => runExtraction("ai")}
              disabled={busy !== null || documentId == null}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {busy === "ai" ? "Extracting…" : "Extract (AI — Claude)"}
            </button>
            {touched && (
              <button
                type="button"
                onClick={handleSave}
                disabled={busy !== null}
                className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {busy === "save" ? "Saving…" : "Save as planned program"}
              </button>
            )}
          </div>

          {error && <p className="text-xs text-red-700">{error}</p>}
          {saved && <p className="text-xs text-emerald-700">Saved. The Actual tab now compares against this planned data.</p>}

          {data.warnings.length > 0 && (
            <ul className="list-inside list-disc space-y-0.5 text-xs text-amber-700">
              {data.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </>
      )}

      {touched && (
        <div className="space-y-5 border-t border-slate-100 pt-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Casing design</h3>
              <button
                type="button"
                onClick={() => setData((d) => ({ ...d, casing: [...d.casing, blankCasing()] }))}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                + Add row
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1 pr-2">Type</th>
                    <th className="py-1 pr-2">OD (in)</th>
                    <th className="py-1 pr-2">ID (in)</th>
                    <th className="py-1 pr-2">Weight (ppf)</th>
                    <th className="py-1 pr-2">Grade</th>
                    <th className="py-1 pr-2">Top (ft)</th>
                    <th className="py-1 pr-2">Bottom (ft)</th>
                    <th className="py-1"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.casing.map((c, i) => (
                    <tr key={i}>
                      <td className="py-1 pr-2">
                        <input value={c.type} onChange={(e) => updateCasing(i, { type: e.target.value })} className="app-input w-28 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" step="0.001" value={c.od_in} onChange={(e) => updateCasing(i, { od_in: Number(e.target.value) })} className="app-input w-20 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" step="0.001" value={c.id_in} onChange={(e) => updateCasing(i, { id_in: Number(e.target.value) })} className="app-input w-20 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" step="0.1" value={c.weight_ppf ?? ""} onChange={(e) => updateCasing(i, { weight_ppf: numOrNull(e.target.value) })} className="app-input w-20 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input value={c.grade ?? ""} onChange={(e) => updateCasing(i, { grade: e.target.value || null })} className="app-input w-20 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" value={c.top_depth_ft} onChange={(e) => updateCasing(i, { top_depth_ft: Number(e.target.value) })} className="app-input w-24 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" value={c.bottom_depth_ft} onChange={(e) => updateCasing(i, { bottom_depth_ft: Number(e.target.value) })} className="app-input w-24 px-1.5 py-1" />
                      </td>
                      <td className="py-1">
                        <button type="button" onClick={() => setData((d) => ({ ...d, casing: d.casing.filter((_, j) => j !== i) }))} className="text-red-600 hover:underline">
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.casing.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-3 text-center text-slate-400">
                        No casing rows.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Formation tops</h3>
              <button
                type="button"
                onClick={() => setData((d) => ({ ...d, formations: [...d.formations, blankFormation()] }))}
                className="text-xs font-medium text-blue-700 hover:underline"
              >
                + Add row
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-xs">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1 pr-2">Formation</th>
                    <th className="py-1 pr-2">Top depth (ft)</th>
                    <th className="py-1 pr-2">Gradient (psi/ft)</th>
                    <th className="py-1 pr-2">Remarks</th>
                    <th className="py-1"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.formations.map((f, i) => (
                    <tr key={i}>
                      <td className="py-1 pr-2">
                        <input value={f.formation_name} onChange={(e) => updateFormation(i, { formation_name: e.target.value })} className="app-input w-32 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" value={f.top_depth_ft} onChange={(e) => updateFormation(i, { top_depth_ft: Number(e.target.value) })} className="app-input w-24 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input type="number" step="0.01" value={f.pressure_gradient_psift ?? ""} onChange={(e) => updateFormation(i, { pressure_gradient_psift: numOrNull(e.target.value) })} className="app-input w-24 px-1.5 py-1" />
                      </td>
                      <td className="py-1 pr-2">
                        <input value={f.remarks ?? ""} onChange={(e) => updateFormation(i, { remarks: e.target.value || null })} className="app-input w-36 px-1.5 py-1" />
                      </td>
                      <td className="py-1">
                        <button type="button" onClick={() => setData((d) => ({ ...d, formations: d.formations.filter((_, j) => j !== i) }))} className="text-red-600 hover:underline">
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {data.formations.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-3 text-center text-slate-400">
                        No formation rows.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Mud program targets</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MudField label="Planned depth (ft)" value={data.mudProgram?.planned_depth_ft ?? null} onChange={(v) => updateMud({ planned_depth_ft: v })} />
              <MudField label="Planned MW (ppg)" step="0.1" value={data.mudProgram?.planned_mud_weight_ppg ?? null} onChange={(v) => updateMud({ planned_mud_weight_ppg: v })} />
              <MudField label="Planned PV" value={data.mudProgram?.planned_pv ?? null} onChange={(v) => updateMud({ planned_pv: v })} />
              <MudField label="Planned YP" value={data.mudProgram?.planned_yp ?? null} onChange={(v) => updateMud({ planned_yp: v })} />
              <MudField label="Planned total cost (PKR)" value={data.mudProgram?.planned_total_cost ?? null} onChange={(v) => updateMud({ planned_total_cost: v })} />
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
                <input
                  value={data.mudProgram?.notes ?? ""}
                  onChange={(e) => updateMud({ notes: e.target.value || null })}
                  className="app-input px-2.5 py-2"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MudField({ label, step = "1", value, onChange }: { label: string; step?: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value.trim() === "" ? null : Number(e.target.value))}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}
