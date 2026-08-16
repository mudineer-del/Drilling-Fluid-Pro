import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormationTops, getWell, getWells } from "@/lib/queries";
import { addFormationTop } from "@/lib/actions-workflow";
import { requireWellAccess, can } from "@/lib/auth";

export default async function FormationsPage({ params }: PageProps<"/wells/[id]/formations">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const formations = getFormationTops(wellId, "actual");
  const otherWells = getWells().filter((w) => w.id !== wellId && w.field === well.field);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/wells/${wellId}`} className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to {well.name}</Link>
        <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Geology</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">{well.name} — Formation tops</h1>
        <p className="mt-1 text-sm text-slate-500">
          Formation / offset well database (RA-03): links fluid design to formation tops and pressure regimes.
        </p>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left">Formation</th>
              <th className="px-4 py-3 text-left">Top depth (ft)</th>
              <th className="px-4 py-3 text-left">Pressure gradient (psi/ft)</th>
              <th className="px-4 py-3 text-left">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {formations.map((f) => (
              <tr key={f.id}>
                <td className="px-4 py-3 font-medium text-slate-800">{f.formation_name}</td>
                <td className="px-4 py-3 text-slate-600">{f.top_depth_ft}</td>
                <td className="px-4 py-3 text-slate-600">{f.pressure_gradient_psift ?? "—"}</td>
                <td className="px-4 py-3 text-slate-600">{f.remarks ?? "—"}</td>
              </tr>
            ))}
            {formations.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-500">No formation tops recorded.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {can(user, "manageWells") && (
        <form action={addFormationTop} className="app-card grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
          <input type="hidden" name="well_id" value={wellId} />
          <Field label="Formation name" name="formation_name" />
          <Field label="Top depth (ft)" name="top_depth_ft" type="number" step="1" />
          <Field label="Pressure gradient (psi/ft)" name="pressure_gradient_psift" type="number" step="0.001" />
          <Field label="Remarks" name="remarks" />
          <div className="col-span-2 sm:col-span-4">
            <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Add formation top</button>
          </div>
        </form>
      )}

      {otherWells.length > 0 && (
        <div className="app-card p-5">
          <h2 className="text-sm font-bold text-slate-900">Offset wells in {well.field} (RA-02)</h2>
          <p className="mt-1 text-xs text-slate-500">Pull historical data from nearby wells for planning reference.</p>
          <ul className="mt-2 space-y-1">
            {otherWells.map((w) => (
              <li key={w.id}>
                <Link href={`/wells/${w.id}`} className="text-sm text-blue-700 hover:underline">{w.name}</Link>
              </li>
            ))}
          </ul>
          <Link
            href={{ pathname: "/wells/compare", query: { well_id: [wellId, ...otherWells.map((w) => w.id)].slice(0, 5).map(String) } }}
            className="mt-3 inline-block text-sm font-semibold text-blue-700 hover:underline"
          >
            Compare with offset wells →
          </Link>
        </div>
      )}
    </div>
  );
}

function Field({ label, name, type = "text", step }: { label: string; name: string; type?: string; step?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type={type} name={name} step={step} className="app-input px-2.5 py-2" />
    </div>
  );
}
