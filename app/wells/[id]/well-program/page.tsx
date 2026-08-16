import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getWell,
  getWellDocuments,
  getCasingStrings,
  getFormationTops,
  getFluidProgram,
  getReportsForWell,
  CasingString,
  FormationTop,
} from "@/lib/queries";
import { requireWellAccess, can } from "@/lib/auth";
import { WellProgramExtraction } from "@/components/WellProgramExtraction";

function matchFormations(planned: FormationTop[], actual: FormationTop[]) {
  const actualByName = new Map(actual.map((a) => [a.formation_name.trim().toLowerCase(), a]));
  const usedActual = new Set<string>();
  const matched = planned.map((p) => {
    const key = p.formation_name.trim().toLowerCase();
    const a = actualByName.get(key);
    if (a) usedActual.add(key);
    return { name: p.formation_name, plannedDepth: p.top_depth_ft, actualDepth: a ? a.top_depth_ft : null };
  });
  const actualOnly = actual.filter((a) => !usedActual.has(a.formation_name.trim().toLowerCase()));
  return { matched, actualOnly };
}

export default async function WellProgramPage({
  params,
  searchParams,
}: PageProps<"/wells/[id]/well-program">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const sp = await searchParams;
  const tab = sp.tab === "actual" ? "actual" : "program";

  const documents = getWellDocuments(wellId);
  const plannedCasing = getCasingStrings(wellId, "planned");
  const actualCasing = getCasingStrings(wellId, "actual");
  const plannedFormations = getFormationTops(wellId, "planned");
  const actualFormations = getFormationTops(wellId, "actual");
  const program = getFluidProgram(wellId);
  const reports = getReportsForWell(wellId);

  const avg = (sel: (r: (typeof reports)[number]) => number | null) => {
    const vals = reports.map(sel).filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const avgMw = avg((r) => r.mud_weight_ppg);
  const avgPv = avg((r) => r.pv_cp);
  const avgYp = avg((r) => r.yp_lb100ft2);
  const totalCost = reports.reduce((s, r) => s + (r.daily_cost ?? 0), 0);
  const latestDepth = reports.length ? reports[reports.length - 1].depth_md : null;

  const { matched: formationComparison, actualOnly: unplannedFormations } = matchFormations(
    plannedFormations,
    actualFormations
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Well planning</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Well program</h1>
        <p className="mt-1 text-sm text-slate-500">
          Extracted casing, formation, and mud program data from the uploaded Well Program document, and how it compares to what actually happened on the well.
        </p>
      </div>

      <div className="flex gap-2 text-xs">
        <TabLink href={`/wells/${wellId}/well-program`} active={tab === "program"}>Program</TabLink>
        <TabLink href={`/wells/${wellId}/well-program?tab=actual`} active={tab === "actual"}>Actual</TabLink>
      </div>

      {tab === "program" ? (
        <div className="space-y-6">
          {can(user, "manageWells") && <WellProgramExtraction wellId={wellId} documents={documents} />}

          <div className="app-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Planned casing design</h2>
            <CasingTable rows={plannedCasing} emptyLabel="No planned casing saved yet — extract from a Well Program PDF above." />
          </div>

          <div className="app-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Planned formation tops</h2>
            <FormationTable rows={plannedFormations} emptyLabel="No planned formation tops saved yet." />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="app-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Fluid program: planned vs. actual (well-to-date)</h2>
            {program ? (
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-4 font-medium">Parameter</th>
                    <th className="py-1.5 pr-4 font-medium">Planned</th>
                    <th className="py-1.5 pr-4 font-medium">Actual (avg / total)</th>
                    <th className="py-1.5 font-medium">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <VarianceRow label="Depth (ft)" planned={program.planned_depth_ft} actual={latestDepth} />
                  <VarianceRow label="Mud weight (ppg)" planned={program.planned_mud_weight_ppg} actual={avgMw} />
                  <VarianceRow label="PV" planned={program.planned_pv} actual={avgPv} />
                  <VarianceRow label="YP" planned={program.planned_yp} actual={avgYp} />
                  <VarianceRow label="Total cost (PKR)" planned={program.planned_total_cost} actual={totalCost} />
                </tbody>
              </table>
            ) : (
              <p className="mt-2 text-sm text-slate-500">No fluid program targets set — extract from a Well Program PDF, or set them on the Recap page.</p>
            )}
          </div>

          <div className="app-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Casing: planned vs. as-run</h2>
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Planned</h3>
                <CasingTable rows={plannedCasing} emptyLabel="No planned casing." compact />
              </div>
              <div>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">As-run</h3>
                <CasingTable rows={actualCasing} emptyLabel="No casing run yet." compact />
              </div>
            </div>
          </div>

          <div className="app-card p-5">
            <h2 className="text-sm font-bold text-slate-900">Formation tops: planned vs. actual</h2>
            {formationComparison.length === 0 && unplannedFormations.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No formation data yet.</p>
            ) : (
              <table className="mt-3 w-full text-sm">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="py-1.5 pr-4 font-medium">Formation</th>
                    <th className="py-1.5 pr-4 font-medium">Planned top (ft)</th>
                    <th className="py-1.5 pr-4 font-medium">Actual top (ft)</th>
                    <th className="py-1.5 font-medium">Variance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {formationComparison.map((f, i) => (
                    <VarianceRow key={i} label={f.name} planned={f.plannedDepth} actual={f.actualDepth} />
                  ))}
                  {unplannedFormations.map((f) => (
                    <tr key={f.id}>
                      <td className="py-2 pr-4 font-medium text-slate-800">{f.formation_name}</td>
                      <td className="py-2 pr-4 text-slate-400">—</td>
                      <td className="py-2 pr-4 text-slate-600">{f.top_depth_ft}</td>
                      <td className="py-2 text-slate-500">unplanned</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1.5 font-medium ${
        active ? "border-blue-700 bg-blue-700 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
      }`}
    >
      {children}
    </Link>
  );
}

function CasingTable({ rows, emptyLabel, compact = false }: { rows: CasingString[]; emptyLabel: string; compact?: boolean }) {
  if (rows.length === 0) return <p className="mt-2 text-sm text-slate-500">{emptyLabel}</p>;
  return (
    <div className="mt-2 overflow-x-auto">
      <table className={`min-w-full ${compact ? "text-xs" : "text-sm"}`}>
        <thead className="text-left text-slate-500">
          <tr>
            <th className="py-1.5 pr-3 font-medium">Type</th>
            <th className="py-1.5 pr-3 font-medium">OD (in)</th>
            <th className="py-1.5 pr-3 font-medium">ID (in)</th>
            <th className="py-1.5 pr-3 font-medium">Weight</th>
            <th className="py-1.5 pr-3 font-medium">Grade</th>
            <th className="py-1.5 pr-3 font-medium">Top (ft)</th>
            <th className="py-1.5 font-medium">Bottom (ft)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((c) => (
            <tr key={c.id}>
              <td className="py-1.5 pr-3 text-slate-800">{c.type}</td>
              <td className="py-1.5 pr-3 text-slate-600">{c.od_in}</td>
              <td className="py-1.5 pr-3 text-slate-600">{c.id_in}</td>
              <td className="py-1.5 pr-3 text-slate-600">{c.weight_ppf ?? "—"}</td>
              <td className="py-1.5 pr-3 text-slate-600">{c.grade ?? "—"}</td>
              <td className="py-1.5 pr-3 text-slate-600">{c.top_depth_ft}</td>
              <td className="py-1.5 text-slate-600">{c.bottom_depth_ft}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormationTable({ rows, emptyLabel }: { rows: FormationTop[]; emptyLabel: string }) {
  if (rows.length === 0) return <p className="mt-2 text-sm text-slate-500">{emptyLabel}</p>;
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="text-left text-slate-500">
          <tr>
            <th className="py-1.5 pr-4 font-medium">Formation</th>
            <th className="py-1.5 pr-4 font-medium">Top depth (ft)</th>
            <th className="py-1.5 pr-4 font-medium">Gradient (psi/ft)</th>
            <th className="py-1.5 font-medium">Remarks</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((f) => (
            <tr key={f.id}>
              <td className="py-1.5 pr-4 text-slate-800">{f.formation_name}</td>
              <td className="py-1.5 pr-4 text-slate-600">{f.top_depth_ft}</td>
              <td className="py-1.5 pr-4 text-slate-600">{f.pressure_gradient_psift ?? "—"}</td>
              <td className="py-1.5 text-slate-600">{f.remarks ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VarianceRow({ label, planned, actual }: { label: string; planned: number | null; actual: number | null }) {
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
