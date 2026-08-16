import Link from "next/link";
import { notFound } from "next/navigation";
import { format, subDays } from "date-fns";
import { getFluidProgram, getReportsInRange, getWell } from "@/lib/queries";
import { saveFluidProgram } from "@/lib/actions-workflow";
import { requireWellAccess, can } from "@/lib/auth";

export default async function RecapPage({
  params,
  searchParams,
}: PageProps<"/wells/[id]/recap">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const sp = await searchParams;
  const end = typeof sp.end === "string" ? sp.end : format(new Date(), "yyyy-MM-dd");
  const start = typeof sp.start === "string" ? sp.start : format(subDays(new Date(end), 6), "yyyy-MM-dd");

  const reports = getReportsInRange(wellId, start, end);
  const program = getFluidProgram(wellId);

  const avg = (sel: (r: (typeof reports)[number]) => number | null) => {
    const vals = reports.map(sel).filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const avgMw = avg((r) => r.mud_weight_ppg);
  const avgPv = avg((r) => r.pv_cp);
  const avgYp = avg((r) => r.yp_lb100ft2);
  const totalCost = reports.reduce((s, r) => s + (r.daily_cost ?? 0), 0);
  const totalBuilt = reports.reduce((s, r) => s + (r.vol_built_bbl ?? 0), 0);
  const totalLost = reports.reduce((s, r) => s + (r.vol_lost_bbl ?? 0), 0);
  const latestDepth = reports.length ? reports[reports.length - 1].depth_md : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Reporting</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Recap review</h1>
        <p className="mt-1 text-sm text-slate-500">
          Flexible, user-defined interval recap (PRS-01/03) with planned-vs-actual comparison (PRS-02).
        </p>
      </div>

      <form className="app-card flex flex-wrap items-end gap-3 p-4" action={`/wells/${wellId}/recap`}>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">From</label>
          <input type="date" name="start" defaultValue={start} className="app-input px-2.5 py-2" />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">To</label>
          <input type="date" name="end" defaultValue={end} className="app-input px-2.5 py-2" />
        </div>
        <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Update recap</button>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Reports in range" value={String(reports.length)} />
        <Stat label="Avg mud weight" value={avgMw != null ? `${avgMw.toFixed(2)} ppg` : "—"} />
        <Stat label="Avg PV / YP" value={avgPv != null && avgYp != null ? `${avgPv.toFixed(1)} / ${avgYp.toFixed(1)}` : "—"} />
        <Stat label="Total fluid cost" value={`PKR ${totalCost.toLocaleString()}`} />
        <Stat label="Volume built" value={`${totalBuilt.toFixed(0)} bbl`} />
        <Stat label="Volume lost" value={`${totalLost.toFixed(0)} bbl`} />
        <Stat label="Latest depth" value={latestDepth != null ? `${latestDepth} ft` : "—"} />
        <Stat label="Volume variance" value={`${(totalBuilt - totalLost).toFixed(0)} bbl`} />
      </div>

      <div className="app-card p-5">
        <h2 className="text-sm font-bold text-slate-900">Planned vs. actual (PRS-02)</h2>
        {program ? (
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="py-1.5 pr-4 font-medium">Parameter</th>
                <th className="py-1.5 pr-4 font-medium">Planned</th>
                <th className="py-1.5 pr-4 font-medium">Actual (range avg / total)</th>
                <th className="py-1.5 font-medium">Variance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <PlanRow label="Depth (ft)" planned={program.planned_depth_ft} actual={latestDepth} />
              <PlanRow label="Mud weight (ppg)" planned={program.planned_mud_weight_ppg} actual={avgMw} />
              <PlanRow label="PV" planned={program.planned_pv} actual={avgPv} />
              <PlanRow label="YP" planned={program.planned_yp} actual={avgYp} />
              <PlanRow label="Total cost (PKR)" planned={program.planned_total_cost} actual={totalCost} />
            </tbody>
          </table>
        ) : (
          <p className="mt-2 text-sm text-slate-500">No fluid program targets set for this well yet.</p>
        )}
        {program?.notes && <p className="mt-3 text-xs text-slate-500">Notes: {program.notes}</p>}

        {can(user, "manageProgram") && (
          <form action={saveFluidProgram} className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <input type="hidden" name="well_id" value={wellId} />
            <PlanField label="Planned depth (ft)" name="planned_depth_ft" defaultValue={program?.planned_depth_ft} />
            <PlanField label="Planned MW (ppg)" name="planned_mud_weight_ppg" step="0.1" defaultValue={program?.planned_mud_weight_ppg} />
            <PlanField label="Planned PV" name="planned_pv" defaultValue={program?.planned_pv} />
            <PlanField label="Planned YP" name="planned_yp" defaultValue={program?.planned_yp} />
            <PlanField label="Planned total cost (PKR)" name="planned_total_cost" defaultValue={program?.planned_total_cost} />
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
              <input name="notes" defaultValue={program?.notes ?? ""} className="app-input px-2.5 py-2" />
            </div>
            <div className="col-span-2 sm:col-span-3">
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Save program targets</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="app-card p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-bold text-slate-900">{value}</div>
    </div>
  );
}

function PlanRow({ label, planned, actual }: { label: string; planned: number | null; actual: number | null }) {
  const variance = planned != null && actual != null ? actual - planned : null;
  const variancePct = planned ? (variance! / planned) * 100 : null;
  return (
    <tr>
      <td className="py-2 pr-4 font-medium text-slate-800">{label}</td>
      <td className="py-2 pr-4 text-slate-600">{planned ?? "—"}</td>
      <td className="py-2 pr-4 text-slate-600">{actual != null ? actual.toFixed(1) : "—"}</td>
      <td className={`py-2 font-medium ${variance != null && variance > 0 ? "text-amber-700" : variance != null && variance < 0 ? "text-blue-700" : "text-slate-500"}`}>
        {variance != null ? `${variance > 0 ? "+" : ""}${variance.toFixed(1)}${variancePct != null ? ` (${variancePct.toFixed(0)}%)` : ""}` : "—"}
      </td>
    </tr>
  );
}

function PlanField({ label, name, step = "1", defaultValue }: { label: string; name: string; step?: string; defaultValue?: number | null }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type="number" step={step} name={name} defaultValue={defaultValue ?? undefined} className="app-input px-2.5 py-2" />
    </div>
  );
}
