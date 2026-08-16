import { getTubulars } from "@/lib/queries";
import { addTubular } from "@/lib/actions-wellbore";
import { getCurrentUser, can } from "@/lib/auth";

export default async function TubularsPage() {
  const tubulars = getTubulars();
  const user = await getCurrentUser();

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Reference data</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Tubular database</h1>
        <p className="mt-1 text-sm text-slate-500">
          Casing, liner, and drill-string specifications used when planning wellbore schematics (DFV-02).
        </p>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left">Category</th>
              <th className="px-4 py-3 text-left">Size (in)</th>
              <th className="px-4 py-3 text-left">Weight (ppf)</th>
              <th className="px-4 py-3 text-left">Grade</th>
              <th className="px-4 py-3 text-left">OD (in)</th>
              <th className="px-4 py-3 text-left">ID (in)</th>
              <th className="px-4 py-3 text-left">Drift (in)</th>
            </tr>
          </thead>
          <tbody>
            {tubulars.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium text-slate-800">{t.category}</td>
                <td className="px-4 py-3 text-slate-600">{t.size_in}</td>
                <td className="px-4 py-3 text-slate-600">{t.weight_ppf || "—"}</td>
                <td className="px-4 py-3 text-slate-600">{t.grade}</td>
                <td className="px-4 py-3 text-slate-600">{t.od_in}</td>
                <td className="px-4 py-3 text-slate-600">{t.id_in}</td>
                <td className="px-4 py-3 text-slate-600">{t.drift_in ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {can(user, "manageTubulars") && (
        <div className="max-w-2xl">
          <h2 className="text-base font-bold text-slate-900">Add tubular</h2>
          <form action={addTubular} className="app-card mt-2 grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
            <Field label="Category" name="category" placeholder="Production Casing" />
            <Field label="Size (in)" name="size_in" type="number" step="0.001" />
            <Field label="Weight (ppf)" name="weight_ppf" type="number" step="0.1" />
            <Field label="Grade" name="grade" placeholder="P-110" />
            <Field label="OD (in)" name="od_in" type="number" step="0.001" />
            <Field label="ID (in)" name="id_in" type="number" step="0.001" />
            <Field label="Drift (in)" name="drift_in" type="number" step="0.001" />
            <div className="col-span-2 flex items-end sm:col-span-4">
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                Add tubular
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({ label, name, type = "text", step, placeholder }: { label: string; name: string; type?: string; step?: string; placeholder?: string }) {
  return (
    <div>
      <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
      <input type={type} name={name} step={step} placeholder={placeholder} className="app-input px-2.5 py-2" />
    </div>
  );
}
