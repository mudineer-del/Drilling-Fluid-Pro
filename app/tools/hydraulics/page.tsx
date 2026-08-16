import { HydraulicsCalculator } from "@/components/HydraulicsCalculator";

export default function HydraulicsPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Engineering tools</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Hydraulics calculator</h1>
        <p className="mt-1 text-sm text-slate-500">
          Equivalent circulating density, annular velocity, and pressure loss estimates (TCA-05).
        </p>
      </div>
      <HydraulicsCalculator />
    </div>
  );
}
