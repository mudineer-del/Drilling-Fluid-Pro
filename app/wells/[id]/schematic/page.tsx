import Link from "next/link";
import { notFound } from "next/navigation";
import { getCasingStrings, getLatestReportBefore, getWell } from "@/lib/queries";
import { addCasingString } from "@/lib/actions-wellbore";
import { WellboreSchematic } from "@/components/WellboreSchematic";
import { requireWellAccess, can } from "@/lib/auth";

export default async function WellboreSchematicPage({ params }: PageProps<"/wells/[id]/schematic">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const casingStrings = getCasingStrings(wellId, "actual");
  const latestReport = getLatestReportBefore(wellId);
  const totalDepth = latestReport?.depth_md ?? Math.max(0, ...casingStrings.map((c) => c.bottom_depth_ft), 500);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Wellbore construction</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Wellbore schematic</h1>
          <p className="mt-1 text-sm text-slate-500">Casing, liner, and open-hole sections generated from well construction data (DFV-03).</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="app-card p-6">
          <WellboreSchematic casingStrings={casingStrings} totalDepthFt={totalDepth} />
        </div>

        <div className="space-y-4">
          <div className="app-card overflow-x-auto">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2.5 text-left">Type</th>
                  <th className="px-3 py-2.5 text-left">OD (in)</th>
                  <th className="px-3 py-2.5 text-left">ID (in)</th>
                  <th className="px-3 py-2.5 text-left">Weight</th>
                  <th className="px-3 py-2.5 text-left">Grade</th>
                  <th className="px-3 py-2.5 text-left">Top - Bottom (ft)</th>
                </tr>
              </thead>
              <tbody>
                {casingStrings.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2.5 font-medium text-slate-800">{c.type}</td>
                    <td className="px-3 py-2.5 text-slate-600">{c.od_in}</td>
                    <td className="px-3 py-2.5 text-slate-600">{c.id_in}</td>
                    <td className="px-3 py-2.5 text-slate-600">{c.weight_ppf ?? "—"} ppf</td>
                    <td className="px-3 py-2.5 text-slate-600">{c.grade ?? "—"}</td>
                    <td className="px-3 py-2.5 text-slate-600">{c.top_depth_ft} - {c.bottom_depth_ft}</td>
                  </tr>
                ))}
                {casingStrings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-500">No casing strings recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {can(user, "manageWells") && (
            <form action={addCasingString} className="app-card space-y-3 p-4">
              <input type="hidden" name="well_id" value={wellId} />
              <h2 className="text-sm font-semibold text-slate-700">Add casing string</h2>
              <p className="text-xs text-slate-500">
                Reference sizes are in the <Link href="/tubulars" className="text-blue-700 hover:underline">tubular database</Link>.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Type" name="type" placeholder="Surface Casing" />
                <Field label="Grade" name="grade" placeholder="K-55" />
                <Field label="OD (in)" name="od_in" type="number" step="0.001" />
                <Field label="ID (in)" name="id_in" type="number" step="0.001" />
                <Field label="Weight (ppf)" name="weight_ppf" type="number" step="0.1" />
                <div />
                <Field label="Top depth (ft)" name="top_depth_ft" type="number" step="1" />
                <Field label="Bottom depth (ft) / shoe" name="bottom_depth_ft" type="number" step="1" />
              </div>
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
                Add string
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  step,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  step?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type={type} name={name} step={step} placeholder={placeholder} className="app-input px-2.5 py-2" />
    </div>
  );
}
