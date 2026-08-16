import Link from "next/link";
import { getReportsForWell, getWells } from "@/lib/queries";
import { TrendChart } from "@/components/TrendChart";
import { getAccessibleWellIds } from "@/lib/auth";

export default async function CompareWellsPage({ searchParams }: PageProps<"/wells/compare">) {
  const sp = await searchParams;
  const raw = sp.well_id;
  const idList = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  const selectedIds = idList.map((s) => Number(s)).filter((n) => Number.isFinite(n)).slice(0, 5);

  const accessibleIds = await getAccessibleWellIds();
  const allWells = getWells().filter((w) => accessibleIds === "all" || accessibleIds.includes(w.id));
  const selectedWells = allWells.filter((w) => selectedIds.includes(w.id));

  const allDates = new Set<string>();
  const perWellReports = selectedWells.map((w) => {
    const reports = getReportsForWell(w.id);
    reports.forEach((r) => allDates.add(r.report_date));
    return { well: w, reports };
  });
  const sortedDates = [...allDates].sort();

  const buildSeries = (key: "mud_weight_ppg" | "daily_cost" | "total_solids_pct") =>
    sortedDates.map((date) => {
      const row: Record<string, number | string> = { date: date.slice(5) };
      for (const { well, reports } of perWellReports) {
        const match = reports.find((r) => r.report_date === date);
        row[`well_${well.id}`] = match ? (match[key] ?? 0) : 0;
      }
      return row;
    });

  const wellSeries = selectedWells.map((w) => ({ key: `well_${w.id}`, label: w.name }));

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Analysis</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Well comparison</h1>
        <p className="mt-1 text-sm text-slate-500">Compare fluid performance across up to five wells simultaneously (WDM-05).</p>
      </div>

      <form action="/wells/compare" className="app-card p-5">
        <h2 className="text-sm font-semibold text-slate-700">Select wells (up to 5)</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {allWells.map((w) => (
            <label key={w.id} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" name="well_id" value={w.id} defaultChecked={selectedIds.includes(w.id)} />
              {w.name}
            </label>
          ))}
        </div>
        <CompareSubmit />
      </form>

      {selectedWells.length > 0 && (
        <>
          <div className="app-card overflow-x-auto">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left">Well</th>
                  <th className="px-4 py-2.5 text-left">Reports</th>
                  <th className="px-4 py-2.5 text-left">Latest MW (ppg)</th>
                  <th className="px-4 py-2.5 text-left">Latest depth (ft)</th>
                  <th className="px-4 py-2.5 text-left">Total cost (PKR)</th>
                </tr>
              </thead>
              <tbody>
                {perWellReports.map(({ well, reports }) => {
                  const latest = reports[reports.length - 1];
                  const total = reports.reduce((s, r) => s + (r.daily_cost ?? 0), 0);
                  return (
                    <tr key={well.id}>
                      <td className="px-4 py-2.5">
                        <Link href={`/wells/${well.id}`} className="font-medium text-blue-700 hover:underline">{well.name}</Link>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{reports.length}</td>
                      <td className="px-4 py-2.5 text-slate-600">{latest?.mud_weight_ppg ?? "—"}</td>
                      <td className="px-4 py-2.5 text-slate-600">{latest?.depth_md ?? "—"}</td>
                      <td className="px-4 py-2.5 text-slate-600">{total.toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <TrendChart data={buildSeries("mud_weight_ppg")} series={wellSeries} yLabel="Mud weight by well" unit="ppg" />
            <TrendChart data={buildSeries("total_solids_pct")} series={wellSeries} yLabel="Total solids by well" unit="%" />
            <TrendChart data={buildSeries("daily_cost")} series={wellSeries} yLabel="Daily cost by well" unit="PKR" />
          </div>
        </>
      )}
    </div>
  );
}

function CompareSubmit() {
  return (
    <button type="submit" className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
      Compare
    </button>
  );
}
