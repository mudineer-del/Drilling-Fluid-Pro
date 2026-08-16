import { EngineeringTools } from "@/components/EngineeringTools";

export default function EngineeringToolsPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Engineering tools</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Displacement, dilution &amp; weight-up</h1>
        <p className="mt-1 text-sm text-slate-500">General calculators for everyday mud engineering (TCA-06).</p>
      </div>
      <EngineeringTools />
    </div>
  );
}
