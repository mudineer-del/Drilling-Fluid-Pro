"use client";

import { useMemo, useState } from "react";
import { computeTorqueDrag } from "@/lib/torqueDrag";
import type { ComputedStation } from "@/lib/directionalSurvey";

export function TorqueDragPanel({ stations, defaultMudWeightPpg }: { stations: ComputedStation[]; defaultMudWeightPpg: number }) {
  const [pipeWeightPpf, setPipeWeightPpf] = useState(19.5);
  const [pipeOdIn, setPipeOdIn] = useState(5);
  const [mudWeightPpg, setMudWeightPpg] = useState(defaultMudWeightPpg || 9.8);
  const [frictionFactor, setFrictionFactor] = useState(0.3);

  const result = useMemo(
    () => computeTorqueDrag({ stations, pipeWeightPpf, pipeOdIn, mudWeightPpg, frictionFactor }),
    [stations, pipeWeightPpf, pipeOdIn, mudWeightPpg, frictionFactor]
  );

  return (
    <div className="app-card space-y-4 p-5">
      <h2 className="text-sm font-bold text-slate-900">Torque &amp; drag (simplified soft-string, Johancsik)</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumberField label="Pipe weight (ppf, air)" value={pipeWeightPpf} onChange={setPipeWeightPpf} step={0.5} />
        <NumberField label="Pipe OD (in)" value={pipeOdIn} onChange={setPipeOdIn} step={0.125} />
        <NumberField label="Mud weight (ppg)" value={mudWeightPpg} onChange={setMudWeightPpg} step={0.1} />
        <NumberField label="Friction factor" value={frictionFactor} onChange={setFrictionFactor} step={0.01} />
      </div>

      {result ? (
        <>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Result label="Surface hookload — RIH" value={`${(result.surfaceHookloadRihLb / 1000).toFixed(1)} klb`} />
            <Result label="Surface hookload — POOH" value={`${(result.surfaceHookloadPoohLb / 1000).toFixed(1)} klb`} />
            <Result label="Rotating weight" value={`${(result.surfaceHookloadRotatingLb / 1000).toFixed(1)} klb`} />
            <Result label="Rotating torque" value={`${(result.surfaceTorqueFtLb / 1000).toFixed(1)} k·ft-lb`} />
          </dl>
          <p className="text-xs text-slate-500">Buoyancy factor: {result.buoyancyFactor.toFixed(3)}</p>

          <div className="overflow-x-auto">
            <table className="data-table min-w-full text-xs">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-2 py-1.5">MD (ft)</th>
                  <th className="px-2 py-1.5">Tension RIH (klb)</th>
                  <th className="px-2 py-1.5">Tension POOH (klb)</th>
                  <th className="px-2 py-1.5">Rotating (klb)</th>
                  <th className="px-2 py-1.5">Torque (k·ft-lb)</th>
                </tr>
              </thead>
              <tbody>
                {result.stations.map((s) => (
                  <tr key={s.mdFt}>
                    <td className="px-2 py-1.5">{s.mdFt}</td>
                    <td className="px-2 py-1.5">{(s.tensionRihLb / 1000).toFixed(1)}</td>
                    <td className="px-2 py-1.5">{(s.tensionPoohLb / 1000).toFixed(1)}</td>
                    <td className="px-2 py-1.5">{(s.tensionRotatingLb / 1000).toFixed(1)}</td>
                    <td className="px-2 py-1.5">{(s.cumulativeTorqueRotatingFtLb / 1000).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="text-sm text-slate-500">Add at least two survey stations to compute torque &amp; drag.</p>
      )}

      <p className="text-xs leading-5 text-slate-400">
        Simplified soft-string model (Johancsik et al. 1984): incremental tension/torque integrated from bit to
        surface using each interval&apos;s normal contact force, a constant friction factor, and buoyancy factor
        BF = 1 − MW(ppg)/65.5. Ignores string stiffness and discrete contact points — not a substitute for
        certified torque &amp; drag software.
      </p>
    </div>
  );
}

function NumberField({ label, value, onChange, step = 1 }: { label: string; value: number; onChange: (v: number) => void; step?: number }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type="number" step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="app-input px-2.5 py-2" />
    </div>
  );
}

function Result({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-base font-bold text-slate-900">{value}</dd>
    </div>
  );
}
