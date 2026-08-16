import Link from "next/link";
import { notFound } from "next/navigation";
import { getLatestReportBefore, getSurveyStations, getWell } from "@/lib/queries";
import { computeMinimumCurvature } from "@/lib/directionalSurvey";
import { addSurveyStation } from "@/lib/actions-survey";
import { SurveyPlanView, SurveySectionView } from "@/components/SurveyPlot";
import { SurveyFileImport } from "@/components/SurveyFileImport";
import { TorqueDragPanel } from "@/components/TorqueDragPanel";
import { requireWellAccess, can } from "@/lib/auth";

export default async function SurveyPage({ params }: PageProps<"/wells/[id]/survey">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const rawStations = getSurveyStations(wellId);
  const computed = computeMinimumCurvature(rawStations.map((s) => ({ id: s.id, mdFt: s.md_ft, incDeg: s.inc_deg, aziDeg: s.azi_deg })));
  const latestReport = getLatestReportBefore(wellId);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Wellbore trajectory</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Directional survey &amp; torque/drag</h1>
        <p className="mt-1 text-sm text-slate-500">
          Minimum-curvature trajectory (TVD, Northing, Easting, dogleg severity) and a simplified soft-string
          torque &amp; drag estimate.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="app-card p-5">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Plan view</h2>
          <SurveyPlanView stations={computed} />
        </div>
        <div className="app-card p-5">
          <h2 className="mb-2 text-sm font-semibold text-slate-700">Section view</h2>
          <SurveySectionView stations={computed} />
        </div>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2.5">MD (ft)</th>
              <th className="px-3 py-2.5">Inc (°)</th>
              <th className="px-3 py-2.5">Azi (°)</th>
              <th className="px-3 py-2.5">TVD (ft)</th>
              <th className="px-3 py-2.5">Northing (ft)</th>
              <th className="px-3 py-2.5">Easting (ft)</th>
              <th className="px-3 py-2.5">DLS (°/100ft)</th>
            </tr>
          </thead>
          <tbody>
            {computed.map((s) => (
              <tr key={s.mdFt}>
                <td className="px-3 py-2.5 font-medium text-slate-800">{s.mdFt}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.incDeg}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.aziDeg}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.tvdFt.toFixed(1)}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.northingFt.toFixed(1)}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.eastingFt.toFixed(1)}</td>
                <td className="px-3 py-2.5 text-slate-600">{s.dlsDeg100ft.toFixed(2)}</td>
              </tr>
            ))}
            {computed.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">No survey stations recorded.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {can(user, "manageWells") && (
        <>
          <form action={addSurveyStation} className="app-card grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
            <input type="hidden" name="well_id" value={wellId} />
            <Field label="MD (ft)" name="md_ft" />
            <Field label="Inclination (°)" name="inc_deg" />
            <Field label="Azimuth (°)" name="azi_deg" />
            <div className="flex items-end">
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Add station</button>
            </div>
          </form>
          <SurveyFileImport wellId={wellId} />
        </>
      )}

      <TorqueDragPanel stations={computed} defaultMudWeightPpg={latestReport?.mud_weight_ppg ?? 9.8} />
    </div>
  );
}

function Field({ label, name }: { label: string; name: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type="number" step="0.1" name={name} className="app-input px-2.5 py-2" />
    </div>
  );
}
