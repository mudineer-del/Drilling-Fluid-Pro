"use client";

import { useMemo, useState } from "react";

export function EngineeringTools() {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <DisplacementCalc />
      <DilutionCalc />
      <WeightUpCalc />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="app-card space-y-4 p-5">
      <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
      {children}
    </div>
  );
}

function NumberField({ label, value, onChange, step = 1, unit }: { label: string; value: number; onChange: (v: number) => void; step?: number; unit?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">
        {label} {unit && <span className="text-slate-400">({unit})</span>}
      </label>
      <input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="app-input px-2.5 py-2" />
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-base font-bold text-slate-900">{value}</div>
    </div>
  );
}

function DisplacementCalc() {
  const [idIn, setIdIn] = useState(8.681);
  const [lengthFt, setLengthFt] = useState(2600);

  const capacityBblFt = idIn ** 2 / 1029.4;
  const volumeBbl = capacityBblFt * lengthFt;

  return (
    <Card title="Displacement (TCA-06)">
      <NumberField label="Internal diameter" value={idIn} onChange={setIdIn} step={0.001} unit="in" />
      <NumberField label="Length" value={lengthFt} onChange={setLengthFt} step={10} unit="ft" />
      <Result label="Capacity" value={`${capacityBblFt.toFixed(4)} bbl/ft`} />
      <Result label="Volume to displace" value={`${volumeBbl.toFixed(1)} bbl`} />
    </Card>
  );
}

function DilutionCalc() {
  const [volumeBbl, setVolumeBbl] = useState(870);
  const [currentPct, setCurrentPct] = useState(22);
  const [targetPct, setTargetPct] = useState(18);

  const result = useMemo(() => {
    if (targetPct <= 0 || targetPct >= currentPct) return null;
    const finalVolume = (volumeBbl * currentPct) / targetPct;
    const dilutionNeeded = finalVolume - volumeBbl;
    return { finalVolume, dilutionNeeded };
  }, [volumeBbl, currentPct, targetPct]);

  return (
    <Card title="Dilution (TCA-06)">
      <NumberField label="Current volume" value={volumeBbl} onChange={setVolumeBbl} unit="bbl" />
      <NumberField label="Current concentration" value={currentPct} onChange={setCurrentPct} step={0.1} unit="%" />
      <NumberField label="Target concentration" value={targetPct} onChange={setTargetPct} step={0.1} unit="%" />
      {result ? (
        <>
          <Result label="Dilution fluid to add" value={`${result.dilutionNeeded.toFixed(1)} bbl`} />
          <Result label="Resulting system volume" value={`${result.finalVolume.toFixed(1)} bbl`} />
        </>
      ) : (
        <p className="text-xs text-amber-700">Target must be lower than current and greater than 0%.</p>
      )}
    </Card>
  );
}

function WeightUpCalc() {
  const [volumeBbl, setVolumeBbl] = useState(870);
  const [currentMw, setCurrentMw] = useState(9.8);
  const [targetMw, setTargetMw] = useState(10.5);
  const [sackWeightLb, setSackWeightLb] = useState(100);

  const BARITE_SG = 4.2;

  const result = useMemo(() => {
    if (targetMw <= currentMw || targetMw >= 35) return null;
    const baritePerBblLb = (1470 * (targetMw - currentMw)) / (35 - targetMw);
    const totalLb = baritePerBblLb * volumeBbl;
    const sacks = totalLb / sackWeightLb;
    // Volume the added barite itself occupies (SG 4.2, 350 lb/bbl reference) —
    // the closed-form formula above already balances mass exactly against
    // this larger final volume, so no iteration is needed.
    const addedVolumeBbl = totalLb / (BARITE_SG * 350);
    const finalVolumeBbl = volumeBbl + addedVolumeBbl;
    return { baritePerBblLb, totalLb, sacks, addedVolumeBbl, finalVolumeBbl };
  }, [volumeBbl, currentMw, targetMw, sackWeightLb]);

  return (
    <Card title="Weight-up / barite addition (TCA-06)">
      <NumberField label="System volume" value={volumeBbl} onChange={setVolumeBbl} unit="bbl" />
      <NumberField label="Current mud weight" value={currentMw} onChange={setCurrentMw} step={0.1} unit="ppg" />
      <NumberField label="Target mud weight" value={targetMw} onChange={setTargetMw} step={0.1} unit="ppg" />
      <NumberField label="Sack weight" value={sackWeightLb} onChange={setSackWeightLb} unit="lb" />
      {result ? (
        <>
          <Result label="Barite required" value={`${result.baritePerBblLb.toFixed(1)} lb/bbl`} />
          <Result label="Total barite" value={`${result.totalLb.toFixed(0)} lb (${result.sacks.toFixed(1)} sacks)`} />
          <Result label="Resulting system volume" value={`${result.finalVolumeBbl.toFixed(1)} bbl (+${result.addedVolumeBbl.toFixed(1)} bbl)`} />
        </>
      ) : (
        <p className="text-xs text-amber-700">Target mud weight must be higher than current and below 35 ppg (barite SG limit).</p>
      )}
    </Card>
  );
}
