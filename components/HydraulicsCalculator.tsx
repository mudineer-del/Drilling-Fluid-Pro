"use client";

import { useMemo, useState } from "react";
import { computeHoleCleaning } from "@/lib/holeCleaning";
import { computeHydraulics, parseNozzleSizes32nds } from "@/lib/hydraulics";

export function HydraulicsCalculator() {
  const [flowRateGpm, setFlowRateGpm] = useState(450);
  const [holeOrCasingIdIn, setHoleOrCasingIdIn] = useState(12.25);
  const [pipeOdIn, setPipeOdIn] = useState(5);
  const [pipeIdIn, setPipeIdIn] = useState(4.276);
  const [mudWeightPpg, setMudWeightPpg] = useState(9.8);
  const [pvCp, setPvCp] = useState(16);
  const [ypLb100ft2, setYpLb100ft2] = useState(20);
  const [depthMdFt, setDepthMdFt] = useState(3800);
  const [depthTvdFt, setDepthTvdFt] = useState(3800);
  const [tripSpeedFtMin, setTripSpeedFtMin] = useState(0);
  const [ropFtHr, setRopFtHr] = useState(60);
  const [cuttingSizeIn, setCuttingSizeIn] = useState(0.25);
  const [cuttingSg, setCuttingSg] = useState(2.6);
  const [holeAngleDeg, setHoleAngleDeg] = useState(0);

  const [bitSizeIn, setBitSizeIn] = useState(12.25);
  const [nozzleSizesText, setNozzleSizesText] = useState("12,12,12");
  const [pumpLinerSizeIn, setPumpLinerSizeIn] = useState(6);
  const [pumpStrokeLenIn, setPumpStrokeLenIn] = useState(12);
  const [pumpEfficiencyPct, setPumpEfficiencyPct] = useState(90);
  const [pumpSpm, setPumpSpm] = useState(80);
  const [standpipePressurePsi, setStandpipePressurePsi] = useState(2800);

  const nozzles = useMemo(() => parseNozzleSizes32nds(nozzleSizesText), [nozzleSizesText]);

  const result = useMemo(
    () =>
      computeHydraulics({
        flowRateGpm,
        holeOrCasingIdIn,
        pipeOdIn,
        pipeIdIn,
        mudWeightPpg,
        pvCp,
        ypLb100ft2,
        depthMdFt,
        depthTvdFt,
        tripSpeedFtMin,
        bitSizeIn,
        nozzleSizes32nds: nozzles,
        pumpLinerSizeIn,
        pumpStrokeLenIn,
        pumpEfficiencyPct,
        pumpSpm,
        standpipePressurePsi,
      }),
    [
      flowRateGpm, holeOrCasingIdIn, pipeOdIn, pipeIdIn, mudWeightPpg, pvCp, ypLb100ft2,
      depthMdFt, depthTvdFt, tripSpeedFtMin, bitSizeIn, nozzles, pumpLinerSizeIn, pumpStrokeLenIn,
      pumpEfficiencyPct, pumpSpm, standpipePressurePsi,
    ]
  );

  const holeCleaning = useMemo(
    () =>
      computeHoleCleaning({
        ropFtHr,
        holeDiameterIn: holeOrCasingIdIn,
        annularVelocityFtMin: result.annularVelocityFtMin,
        mudWeightPpg,
        cuttingSizeIn,
        cuttingSg,
        holeAngleDeg,
      }),
    [ropFtHr, holeOrCasingIdIn, result.annularVelocityFtMin, mudWeightPpg, cuttingSizeIn, cuttingSg, holeAngleDeg]
  );

  const ratingColor = {
    Good: "bg-emerald-100 text-emerald-800",
    Marginal: "bg-amber-100 text-amber-800",
    Poor: "bg-red-100 text-red-800",
  }[holeCleaning.rating];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <div className="app-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-700">Annulus &amp; string inputs</h2>
          <NumberField label="Flow rate (gpm)" value={flowRateGpm} onChange={setFlowRateGpm} />
          <NumberField label="Hole / casing ID (in)" value={holeOrCasingIdIn} onChange={setHoleOrCasingIdIn} step={0.125} />
          <NumberField label="Drill pipe OD (in)" value={pipeOdIn} onChange={setPipeOdIn} step={0.125} />
          <NumberField label="Drill pipe ID (in)" value={pipeIdIn} onChange={setPipeIdIn} step={0.001} />
          <NumberField label="Mud weight (ppg)" value={mudWeightPpg} onChange={setMudWeightPpg} step={0.1} />
          <NumberField label="Plastic viscosity, PV (cP)" value={pvCp} onChange={setPvCp} />
          <NumberField label="Yield point, YP (lb/100ft²)" value={ypLb100ft2} onChange={setYpLb100ft2} />
          <NumberField label="Depth MD (ft)" value={depthMdFt} onChange={setDepthMdFt} step={10} />
          <NumberField label="Depth TVD (ft)" value={depthTvdFt} onChange={setDepthTvdFt} step={10} />
          <NumberField label="Pipe tripping speed (ft/min, 0 = circulating only)" value={tripSpeedFtMin} onChange={setTripSpeedFtMin} step={5} />
        </div>

        <div className="app-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-slate-700">Bit, nozzles &amp; pump</h2>
          <NumberField label="Bit size (in)" value={bitSizeIn} onChange={setBitSizeIn} step={0.125} />
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nozzle sizes (32nds, comma-separated, up to 3)</label>
            <input
              type="text"
              value={nozzleSizesText}
              onChange={(e) => setNozzleSizesText(e.target.value)}
              className="app-input px-2.5 py-2"
              placeholder="12,12,12"
            />
          </div>
          <NumberField label="Standpipe pressure, measured (psi)" value={standpipePressurePsi} onChange={setStandpipePressurePsi} step={10} />
          <NumberField label="Pump liner size (in)" value={pumpLinerSizeIn} onChange={setPumpLinerSizeIn} step={0.125} />
          <NumberField label="Pump stroke length (in)" value={pumpStrokeLenIn} onChange={setPumpStrokeLenIn} step={0.5} />
          <NumberField label="Pump efficiency (%)" value={pumpEfficiencyPct} onChange={setPumpEfficiencyPct} step={1} />
          <NumberField label="Strokes per minute (SPM)" value={pumpSpm} onChange={setPumpSpm} step={1} />
        </div>

        <div className="app-card space-y-3 p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Hole-cleaning inputs</h3>
          <NumberField label="ROP (ft/hr)" value={ropFtHr} onChange={setRopFtHr} step={5} />
          <NumberField label="Hole angle (deg from vertical)" value={holeAngleDeg} onChange={setHoleAngleDeg} step={5} />
          <NumberField label="Cutting size (in)" value={cuttingSizeIn} onChange={setCuttingSizeIn} step={0.05} />
          <NumberField label="Cutting SG" value={cuttingSg} onChange={setCuttingSg} step={0.1} />
        </div>
      </div>

      <div className="space-y-4">
        <div className="app-card p-5">
          <h2 className="text-sm font-semibold text-slate-700">Annulus &amp; ECD</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <Result label="Annular velocity" value={`${result.annularVelocityFtMin.toFixed(0)} ft/min`} />
            <Result label="Pipe velocity" value={`${result.pipeVelocityFtMin.toFixed(0)} ft/min`} />
            <Result label="Annular pressure loss" value={`${result.annularPressureLossPsi.toFixed(0)} psi`} />
            <Result label="ECD" value={`${result.ecdPpg.toFixed(2)} ppg`} />
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Flow regime:</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {result.regime} (NRe ≈ {result.reynoldsNumber.toFixed(0)})
            </span>
          </div>
          {result.tripEcdPpg != null && (
            <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              ECD while tripping (surge, clinging constant 0.45): <strong>{result.tripEcdPpg.toFixed(2)} ppg</strong>
            </div>
          )}
        </div>

        <div className="app-card p-5">
          <h2 className="text-sm font-semibold text-slate-700">System pressure breakdown</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <Result label="Drill string loss" value={result.pipePressureLossPsi != null ? `${result.pipePressureLossPsi.toFixed(0)} psi` : "—"} />
            <Result label="Bit pressure drop" value={result.bit ? `${result.bit.pressureLossPsi.toFixed(0)} psi` : "—"} />
            <Result label="Annular loss" value={`${result.annularPressureLossPsi.toFixed(0)} psi`} />
            <Result label="Calculated system pressure" value={result.calculatedSystemPressurePsi != null ? `${result.calculatedSystemPressurePsi.toFixed(0)} psi` : "—"} />
          </dl>
          {result.surfaceLossDiagnosticPsi != null && (
            <div className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              Measured SPP − calculated system pressure: <strong>{result.surfaceLossDiagnosticPsi.toFixed(0)} psi</strong>
              <span className="ml-1 text-xs text-slate-500">(surface loss + model residual — watch for drift over time)</span>
            </div>
          )}
        </div>

        <div className="app-card p-5">
          <h2 className="text-sm font-semibold text-slate-700">Bit hydraulics &amp; pump output</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <Result label="Total flow area (TFA)" value={result.bit ? `${result.bit.tfaIn2.toFixed(3)} in²` : "—"} />
            <Result label="Jet velocity" value={result.bit ? `${result.bit.jetVelocityFts.toFixed(0)} ft/s` : "—"} />
            <Result label="Hydraulic horsepower at bit" value={result.bit ? `${result.bit.hhp.toFixed(0)} HHP` : "—"} />
            <Result label="Calculated pump flow" value={result.pump ? `${result.pump.calculatedFlowGpm.toFixed(0)} gpm` : "—"} />
          </dl>
        </div>

        <div className="app-card p-5">
          <h2 className="text-sm font-semibold text-slate-700">Hole cleaning (cuttings transport)</h2>
          <dl className="mt-3 grid grid-cols-2 gap-4">
            <Result label="Slip velocity" value={`${holeCleaning.slipVelocityFtMin.toFixed(0)} ft/min`} />
            <Result label="Cuttings generation" value={`${holeCleaning.cuttingsGenRateBblHr.toFixed(2)} bbl/hr`} />
            <Result label="Transport ratio" value={holeCleaning.transportRatio.toFixed(2)} />
            <Result label="Required (this angle)" value={holeCleaning.requiredRatio.toFixed(2)} />
          </dl>
          <div className="mt-4 flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Rating:</span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ratingColor}`}>{holeCleaning.rating}</span>
          </div>
        </div>

        <p className="text-xs leading-5 text-slate-400">
          Bingham-plastic laminar / power-law turbulent field approximation (oilfield units), regime switched at
          NRe ≈ 2100. Surge ECD uses a simplified piston/clinging-constant model. Bit hydraulics assume up to 3
          nozzles (sizes in 32nds of an inch). Pump output assumes a triplex, single-acting pump. Hole cleaning
          uses a simplified Moore-correlation slip velocity and a transport-ratio rating derated through the
          30–60° critical angle window. Verify against certified hydraulics/transport software before relying on
          this operationally.
        </p>
      </div>
    </div>
  );
}

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="app-input px-2.5 py-2"
      />
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-lg font-bold text-slate-900">{value}</dd>
    </div>
  );
}
