"use client";

import { useMemo, useState } from "react";
import { computeHydraulics, parseNozzleSizes32nds } from "@/lib/hydraulics";
import type { Tubular } from "@/lib/queries";

export function HydraulicsPreview({
  mudWeightPpg,
  holeSizeIn,
  depthMdFt,
  depthTvdFt,
  pvCp,
  ypLb100ft2,
  drillPipeOdIn,
  drillPipeIdIn,
  onDrillPipeChange,
  tubulars,
  defaults,
}: {
  mudWeightPpg: number | null;
  holeSizeIn: number | null;
  depthMdFt: number | null;
  depthTvdFt: number | null;
  pvCp: number | null;
  ypLb100ft2: number | null;
  drillPipeOdIn: string;
  drillPipeIdIn: string;
  onDrillPipeChange: (od: string, id: string) => void;
  tubulars: Tubular[];
  defaults?: Partial<{
    flow_rate_gpm: number | null;
    standpipe_pressure_psi: number | null;
    bit_size_in: number | null;
    bit_type: string | null;
    nozzle_sizes_32nds: string | null;
    pump_liner_size_in: number | null;
    pump_stroke_len_in: number | null;
    pump_efficiency_pct: number | null;
    pump_spm: number | null;
  }>;
}) {
  const [flowRateGpm, setFlowRateGpm] = useState(defaults?.flow_rate_gpm?.toString() ?? "");
  const [standpipePressurePsi, setStandpipePressurePsi] = useState(defaults?.standpipe_pressure_psi?.toString() ?? "");
  const [bitSizeIn, setBitSizeIn] = useState(defaults?.bit_size_in?.toString() ?? "");
  const [bitType, setBitType] = useState(defaults?.bit_type ?? "");
  const [nozzleSizesText, setNozzleSizesText] = useState(defaults?.nozzle_sizes_32nds ?? "");
  const [pumpLinerSizeIn, setPumpLinerSizeIn] = useState(defaults?.pump_liner_size_in?.toString() ?? "");
  const [pumpStrokeLenIn, setPumpStrokeLenIn] = useState(defaults?.pump_stroke_len_in?.toString() ?? "");
  const [pumpEfficiencyPct, setPumpEfficiencyPct] = useState(defaults?.pump_efficiency_pct?.toString() ?? "");
  const [pumpSpm, setPumpSpm] = useState(defaults?.pump_spm?.toString() ?? "");

  const num = (s: string) => (s === "" ? null : Number(s));

  const result = useMemo(() => {
    if (!mudWeightPpg || !holeSizeIn || !depthMdFt || !num(drillPipeOdIn) || !num(drillPipeIdIn) || !num(flowRateGpm)) {
      return null;
    }
    return computeHydraulics({
      flowRateGpm: num(flowRateGpm) ?? 0,
      holeOrCasingIdIn: holeSizeIn,
      pipeOdIn: num(drillPipeOdIn) ?? 0,
      pipeIdIn: num(drillPipeIdIn) ?? 0,
      mudWeightPpg,
      pvCp: pvCp ?? 0,
      ypLb100ft2: ypLb100ft2 ?? 0,
      depthMdFt,
      depthTvdFt,
      bitSizeIn: num(bitSizeIn),
      nozzleSizes32nds: parseNozzleSizes32nds(nozzleSizesText),
      pumpLinerSizeIn: num(pumpLinerSizeIn),
      pumpStrokeLenIn: num(pumpStrokeLenIn),
      pumpEfficiencyPct: num(pumpEfficiencyPct),
      pumpSpm: num(pumpSpm),
      standpipePressurePsi: num(standpipePressurePsi),
    });
  }, [
    mudWeightPpg, holeSizeIn, depthMdFt, depthTvdFt, pvCp, ypLb100ft2, drillPipeOdIn, drillPipeIdIn,
    flowRateGpm, bitSizeIn, nozzleSizesText, pumpLinerSizeIn, pumpStrokeLenIn, pumpEfficiencyPct, pumpSpm,
    standpipePressurePsi,
  ]);

  const drillPipeOptions = tubulars.filter((t) => t.category.toLowerCase().includes("drill pipe"));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumField label="Flow rate (gpm)" name="flow_rate_gpm" value={flowRateGpm} onChange={setFlowRateGpm} required />
        <NumField label="Standpipe pressure (psi)" name="standpipe_pressure_psi" value={standpipePressurePsi} onChange={setStandpipePressurePsi} required />
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Drill pipe (quick-fill)</label>
          <select
            className="app-input px-2.5 py-2"
            defaultValue=""
            onChange={(e) => {
              const t = drillPipeOptions.find((o) => String(o.id) === e.target.value);
              if (t) onDrillPipeChange(String(t.od_in), String(t.id_in));
            }}
          >
            <option value="">Select size…</option>
            {drillPipeOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.size_in}&quot; {t.weight_ppf}ppf {t.grade}
              </option>
            ))}
          </select>
        </div>
        <TextField label="Drill pipe OD (in)" name="drill_pipe_od_in" value={drillPipeOdIn} onChange={(v) => onDrillPipeChange(v, drillPipeIdIn)} required />
        <TextField label="Drill pipe ID (in)" name="drill_pipe_id_in" value={drillPipeIdIn} onChange={(v) => onDrillPipeChange(drillPipeOdIn, v)} required />
        <NumField label="Bit size (in)" name="bit_size_in" value={bitSizeIn} onChange={setBitSizeIn} required />
        <TextField label="Bit type (optional)" name="bit_type" value={bitType} onChange={setBitType} />
        <TextField label="Nozzle sizes (32nds, e.g. 12,12,12)" name="nozzle_sizes_32nds" value={nozzleSizesText} onChange={setNozzleSizesText} required />
        <NumField label="Pump liner size (in)" name="pump_liner_size_in" value={pumpLinerSizeIn} onChange={setPumpLinerSizeIn} required />
        <NumField label="Pump stroke length (in)" name="pump_stroke_len_in" value={pumpStrokeLenIn} onChange={setPumpStrokeLenIn} required />
        <NumField label="Pump efficiency (%, optional — defaults to 90)" name="pump_efficiency_pct" value={pumpEfficiencyPct} onChange={setPumpEfficiencyPct} />
        <NumField label="Strokes per minute (SPM)" name="pump_spm" value={pumpSpm} onChange={setPumpSpm} required />
      </div>

      {result ? (
        <div className="rounded-lg bg-slate-50 p-3 text-xs">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <span>ECD: <strong>{result.ecdPpg.toFixed(2)} ppg</strong></span>
            <span>Annular loss: <strong>{result.annularPressureLossPsi.toFixed(0)} psi</strong></span>
            <span>Pipe loss: <strong>{result.pipePressureLossPsi != null ? `${result.pipePressureLossPsi.toFixed(0)} psi` : "—"}</strong></span>
            <span>Bit ΔP: <strong>{result.bit ? `${result.bit.pressureLossPsi.toFixed(0)} psi` : "—"}</strong></span>
            <span>Jet velocity: <strong>{result.bit ? `${result.bit.jetVelocityFts.toFixed(0)} ft/s` : "—"}</strong></span>
            <span>HHP at bit: <strong>{result.bit ? result.bit.hhp.toFixed(0) : "—"}</strong></span>
            <span>Calc. system pressure: <strong>{result.calculatedSystemPressurePsi != null ? `${result.calculatedSystemPressurePsi.toFixed(0)} psi` : "—"}</strong></span>
            <span>Calc. pump flow: <strong>{result.pump ? `${result.pump.calculatedFlowGpm.toFixed(0)} gpm` : "—"}</strong></span>
          </div>
          {result.surfaceLossDiagnosticPsi != null && (
            <div className="mt-1.5 text-slate-500">
              Measured SPP − calculated system pressure: {result.surfaceLossDiagnosticPsi.toFixed(0)} psi (surface loss + residual)
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-400">
          Fill in mud weight, hole size, depth MD, drill pipe OD/ID, and flow rate above to see the live hydraulics preview.
        </p>
      )}
      <p className="text-xs text-slate-400">
        Full hydraulics suite (TCA-05): annular + drill-string pressure loss, ECD, bit/nozzle hydraulics, and pump
        output — a simplified field approximation, not a substitute for certified hydraulics software.
      </p>
    </div>
  );
}

function NumField({ label, name, value, onChange, required }: { label: string; name: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="number"
        step="any"
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}

function TextField({ label, name, value, onChange, required }: { label: string; name: string; value: string; onChange: (v: string) => void; required?: boolean }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="text"
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}
