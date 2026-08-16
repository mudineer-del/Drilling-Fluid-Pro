"use client";

import { useEffect, useMemo, useState } from "react";
import { computeRheology, RheologyResult } from "@/lib/rheology";

export function RheologyPreview({
  defaults,
  onResultChange,
}: {
  defaults?: Partial<Record<"dial_600" | "dial_300" | "dial_200" | "dial_100" | "dial_6" | "dial_3", number | null>>;
  onResultChange?: (result: RheologyResult | null) => void;
}) {
  const [dial600, setDial600] = useState(defaults?.dial_600?.toString() ?? "");
  const [dial300, setDial300] = useState(defaults?.dial_300?.toString() ?? "");
  const [dial200, setDial200] = useState(defaults?.dial_200?.toString() ?? "");
  const [dial100, setDial100] = useState(defaults?.dial_100?.toString() ?? "");
  const [dial6, setDial6] = useState(defaults?.dial_6?.toString() ?? "");
  const [dial3, setDial3] = useState(defaults?.dial_3?.toString() ?? "");

  const num = (s: string) => (s === "" ? null : Number(s));

  const result = useMemo(
    () =>
      computeRheology({
        dial600: num(dial600),
        dial300: num(dial300),
        dial200: num(dial200),
        dial100: num(dial100),
        dial6: num(dial6),
        dial3: num(dial3),
      }),
    [dial600, dial300, dial200, dial100, dial6, dial3]
  );

  useEffect(() => {
    onResultChange?.(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        <DialField label="θ600" name="dial_600" value={dial600} onChange={setDial600} />
        <DialField label="θ300" name="dial_300" value={dial300} onChange={setDial300} />
        <DialField label="θ200" name="dial_200" value={dial200} onChange={setDial200} />
        <DialField label="θ100" name="dial_100" value={dial100} onChange={setDial100} />
        <DialField label="θ6" name="dial_6" value={dial6} onChange={setDial6} />
        <DialField label="θ3" name="dial_3" value={dial3} onChange={setDial3} />
      </div>

      {result && (
        <div className="rounded-lg bg-slate-50 p-3 text-xs">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <span>PV: <strong>{result.pv.toFixed(1)} cP</strong></span>
            <span>YP: <strong>{result.yp.toFixed(1)} lb/100ft²</strong></span>
            <span>AV: <strong>{result.av.toFixed(1)} cP</strong></span>
            {!Number.isNaN(result.lsyp) && <span>LSYP: <strong>{result.lsyp.toFixed(1)} lb/100ft²</strong></span>}
          </div>
          {result.powerLaw && (
            <div className="mt-1.5 text-slate-500">
              Power Law: n = {result.powerLaw.n.toFixed(3)}, K = {result.powerLaw.k.toFixed(3)} eq. cP
            </div>
          )}
          {result.herschelBulkley && (
            <div className="mt-0.5 text-slate-500">
              Herschel-Bulkley: τ₀ = {result.herschelBulkley.tau0.toFixed(1)}, K = {result.herschelBulkley.k.toFixed(3)}, n = {result.herschelBulkley.n.toFixed(3)}
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-slate-400">
        PV/YP are auto-derived from θ600/θ300 when viscometer readings are entered (overrides manual PV/YP below).
      </p>
    </div>
  );
}

function DialField({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input
        type="number"
        step="1"
        min={0}
        name={name}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="app-input px-2 py-1.5 text-sm"
      />
    </div>
  );
}
