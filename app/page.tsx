import Link from "next/link";
import { getLowStockInventory, getOverdueWells, getReportsForWell, getSavedSearches, getWells } from "@/lib/queries";
import { saveSearch } from "@/lib/actions-workflow";
import { WellCsvImport } from "@/components/WellCsvImport";
import { can, getAccessibleWellIds, getCurrentUser } from "@/lib/auth";

const statusStyles: Record<string, string> = {
  Active: "bg-emerald-100 text-emerald-800",
  Suspended: "bg-amber-100 text-amber-800",
  Completed: "bg-slate-200 text-slate-700",
};

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const user = await getCurrentUser();
  const accessibleIds = await getAccessibleWellIds();
  const wells = getWells(q).filter((w) => accessibleIds === "all" || accessibleIds.includes(w.id));
  const allReports = wells.flatMap((well) => getReportsForWell(well.id));
  const activeWells = wells.filter((well) => well.status === "Active").length;
  const totalCost = allReports.reduce((sum, report) => sum + (report.daily_cost ?? 0), 0);
  const latestReport = [...allReports].sort((a, b) => b.report_date.localeCompare(a.report_date))[0];
  const lowStock = getLowStockInventory();
  const overdueWells = getOverdueWells().filter((w) => accessibleIds === "all" || accessibleIds.includes(w.id));
  const savedSearches = getSavedSearches();

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Operations overview</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Well performance</h1>
          <p className="mt-1 text-sm text-slate-500">A live view of field activity and drilling fluid reporting.</p>
        </div>
        {can(user, "manageWells") && (
          <div className="flex gap-2">
            <a
              href="/api/wells/export"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Export CSV
            </a>
            <Link
              href="/wells/new"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-blue-900/15 hover:-translate-y-0.5 hover:bg-blue-800"
            >
              <span className="text-lg leading-none">+</span> New well
            </Link>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Total wells" value={wells.length} detail={`${activeWells} currently active`} tone="blue" />
        <MetricCard label="Active wells" value={activeWells} detail="Across current field plan" tone="teal" />
        <MetricCard label="Daily reports" value={allReports.length} detail={latestReport ? `Latest ${latestReport.report_date}` : "No reports yet"} tone="amber" />
        <MetricCard label="Fluid cost to date" value={`PKR ${totalCost.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} detail="From recorded daily reports" tone="slate" />
      </div>

      {(lowStock.length > 0 || overdueWells.length > 0) && (
        <div className="app-card border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-sm font-bold text-amber-900">Alerts (AS-04)</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-amber-900">
            {overdueWells.map((w) => (
              <li key={`overdue-${w.id}`}>
                <Link href={`/wells/${w.id}`} className="font-semibold underline">{w.name}</Link> has no daily report submitted in the last day.
              </li>
            ))}
            {lowStock.map((i) => (
              <li key={`stock-${i.product_id}`}>
                <Link href="/inventory" className="font-semibold underline">{i.product_name}</Link> is low on stock: {i.qty_on_hand} {i.unit}s on hand (reorder at {i.reorder_point}).
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Well register</h2>
          <p className="mt-0.5 text-sm text-slate-500">Search and manage active well records.</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <form className="flex w-full gap-2 sm:w-auto" action="/">
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Search by well name, field, or rig..."
            className="app-input w-full px-3 py-2.5 sm:w-80"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            Search
          </button>
          </form>
          {q && (
            <form action={saveSearch} className="flex items-center gap-2 text-xs">
              <input type="hidden" name="query" value={q} />
              <input name="name" placeholder="Save this search as…" className="app-input px-2 py-1.5 text-xs" />
              <button type="submit" className="whitespace-nowrap text-blue-700 hover:underline">Save (WDM-02)</button>
            </form>
          )}
        </div>
      </div>

      {savedSearches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {savedSearches.map((s) => (
            <Link
              key={s.id}
              href={`/?q=${encodeURIComponent(s.query)}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700"
            >
              {s.name}
            </Link>
          ))}
        </div>
      )}

      <div className="app-card overflow-hidden">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-5 py-3.5 text-left">Well</th>
              <th className="px-5 py-3.5 text-left">Field</th>
              <th className="px-5 py-3.5 text-left">Rig</th>
              <th className="px-5 py-3.5 text-left">Spud date</th>
              <th className="px-5 py-3.5 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {wells.map((w) => (
              <tr key={w.id}>
                <td className="px-5 py-4">
                  <Link href={`/wells/${w.id}`} className="font-semibold text-slate-900 hover:text-blue-700">
                    {w.name}
                  </Link>
                </td>
                <td className="px-5 py-4 text-slate-600">{w.field ?? "—"}</td>
                <td className="px-5 py-4 text-slate-600">{w.rig ?? "—"}</td>
                <td className="px-5 py-4 text-slate-600">{w.spud_date ?? "—"}</td>
                <td className="px-5 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                      statusStyles[w.status] ?? "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {w.status}
                  </span>
                </td>
              </tr>
            ))}
            {wells.length === 0 && (
              <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <div className="text-2xl">⌕</div>
                    <div className="mt-2 font-semibold text-slate-800">No wells found</div>
                    <p className="mt-1 text-sm text-slate-500">Try a different search term or add a new well.</p>
                  </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {can(user, "manageWells") && <WellCsvImport />}
    </div>
  );
}

function MetricCard({ label, value, detail, tone }: { label: string; value: string | number; detail: string; tone: "blue" | "teal" | "amber" | "slate" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    slate: "bg-slate-100 text-slate-700",
  };
  return (
    <div className="app-card min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${tones[tone].split(" ")[0].replace("bg-", "bg-")}`} />
      </div>
      <div className="mt-3 truncate text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{value}</div>
      <p className="mt-1 truncate text-xs text-slate-500">{detail}</p>
    </div>
  );
}
