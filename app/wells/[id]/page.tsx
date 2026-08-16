import Link from "next/link";
import { notFound } from "next/navigation";
import { getDailyActions, getReportsForWell, getWell, getWellDocuments } from "@/lib/queries";
import { TrendChart } from "@/components/TrendChart";
import { addDailyAction, toggleActionStatus } from "@/lib/actions-workflow";
import { addWellDocument } from "@/lib/actions-inventory";
import { WellDocumentUpload } from "@/components/WellDocumentUpload";
import { requireWellAccess, can } from "@/lib/auth";

export default async function WellDetailPage({ params }: PageProps<"/wells/[id]">) {
  const { id } = await params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) notFound();
  const user = await requireWellAccess(wellId);

  const reports = getReportsForWell(wellId);
  const actions = getDailyActions(wellId);
  const documents = getWellDocuments(wellId);
  const programDocs = documents.filter((d) => d.doc_type !== "Other");
  const otherDocs = documents.filter((d) => d.doc_type === "Other");
  const chartData = reports.map((r) => ({
    date: r.report_date.slice(5),
    mud_weight_ppg: r.mud_weight_ppg ?? 0,
    pv_cp: r.pv_cp ?? 0,
    yp_lb100ft2: r.yp_lb100ft2 ?? 0,
    api_filtrate_ml: r.api_filtrate_ml ?? 0,
    hthp_filtrate_ml: r.hthp_filtrate_ml ?? 0,
    total_solids_pct: r.total_solids_pct ?? 0,
    lgs_pct: r.lgs_pct ?? 0,
    hgs_pct: r.hgs_pct ?? 0,
    daily_cost: r.daily_cost ?? 0,
    cumulative_cost: r.cumulative_cost ?? 0,
  }));

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/" className="text-sm font-medium text-blue-700 hover:text-blue-800">← Back to well register</Link>
          <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Well performance</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{well.name}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {well.field ?? "—"} · Rig {well.rig ?? "—"} · Spud {well.spud_date ?? "—"} · {well.status}
          </p>
        </div>
        <Link
          href={`/wells/${well.id}/reports/new`}
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
        >
          + New Daily Report
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <SubNavLink href={`/wells/${well.id}/schematic`}>Wellbore schematic</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/survey`}>Survey &amp; torque/drag</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/tanks`}>Tanks &amp; fluid movements</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/recap`}>Recap &amp; planned vs actual</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/formations`}>Formation tops</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/well-program`}>Well program</SubNavLink>
        <SubNavLink href={`/wells/${well.id}/quick-entry`}>Rig-site quick entry</SubNavLink>
        {can(user, "viewHydraulicsProgram") && (
          <SubNavLink href={`/wells/${well.id}/hydraulics`}>Hydraulics (Management)</SubNavLink>
        )}
      </div>

      {reports.length === 0 ? (
        <div className="app-card border-dashed p-12 text-center">
          <div className="text-2xl text-slate-400">◌</div>
          <div className="mt-2 font-semibold text-slate-800">No daily reports yet</div>
          <p className="mt-1 text-sm text-slate-500">Start the operational history by recording today&apos;s fluid report.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <TrendChart
              data={chartData}
              series={[{ key: "mud_weight_ppg", label: "Mud Weight" }]}
              yLabel="Mud Weight"
              unit="ppg"
            />
            <TrendChart
              data={chartData}
              series={[
                { key: "pv_cp", label: "PV" },
                { key: "yp_lb100ft2", label: "YP" },
              ]}
              yLabel="Rheology (PV / YP)"
              unit="lb/100ft²"
            />
            <TrendChart
              data={chartData}
              series={[
                { key: "api_filtrate_ml", label: "API Filtrate" },
                { key: "hthp_filtrate_ml", label: "HTHP Filtrate" },
              ]}
              yLabel="Filtration"
              unit="ml"
            />
            <TrendChart
              data={chartData}
              series={[
                { key: "total_solids_pct", label: "Total Solids" },
                { key: "lgs_pct", label: "LGS" },
                { key: "hgs_pct", label: "HGS" },
              ]}
              yLabel="Solids Analysis"
              unit="%"
            />
            <TrendChart
              data={chartData}
              series={[{ key: "daily_cost", label: "Daily Cost" }]}
              yLabel="Daily Fluid Cost"
              unit="PKR"
            />
            <TrendChart
              data={chartData}
              series={[{ key: "cumulative_cost", label: "Cumulative Cost" }]}
              yLabel="Cumulative Fluid Cost"
              unit="PKR"
            />
          </div>

          <div className="app-card overflow-x-auto">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3.5 text-left">Date</th>
                  <th className="px-4 py-3.5 text-left">Depth MD</th>
                  <th className="px-4 py-3.5 text-left">MW (ppg)</th>
                  <th className="px-4 py-3.5 text-left">PV</th>
                  <th className="px-4 py-3.5 text-left">YP</th>
                  <th className="px-4 py-3.5 text-left">API Fl.</th>
                  <th className="px-4 py-3.5 text-left">Solids %</th>
                  <th className="px-4 py-3.5 text-left">Active vol</th>
                  <th className="px-4 py-3.5 text-left">Daily cost</th>
                </tr>
              </thead>
              <tbody>
                {[...reports].reverse().map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/wells/${well.id}/reports/${r.id}`}
                        className="text-blue-700 hover:underline font-medium"
                      >
                        {r.report_date}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{r.depth_md ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-600">{r.mud_weight_ppg ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-600">{r.pv_cp ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-600">{r.yp_lb100ft2 ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-600">{r.api_filtrate_ml ?? "—"}</td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {r.total_solids_pct?.toFixed(1) ?? "—"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{r.active_vol_bbl ?? "—"} bbl</td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {r.daily_cost?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Daily actions &amp; decisions (PRS-04)</h2>
          <div className="app-card divide-y divide-slate-100">
            {actions.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm text-slate-800">{a.action_text}</p>
                  <p className="text-xs text-slate-400">{a.action_date}</p>
                </div>
                <form action={toggleActionStatus}>
                  <input type="hidden" name="action_id" value={a.id} />
                  <input type="hidden" name="well_id" value={wellId} />
                  <button
                    type="submit"
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.status === "Open" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}
                  >
                    {a.status}
                  </button>
                </form>
              </div>
            ))}
            {actions.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No actions logged.</p>}
          </div>
          {can(user, "editReports") && (
            <form action={addDailyAction} className="app-card flex flex-wrap gap-2 p-3">
              <input type="hidden" name="well_id" value={wellId} />
              <input type="date" name="action_date" defaultValue={new Date().toISOString().slice(0, 10)} className="app-input w-40 px-2 py-1.5 text-sm" />
              <input type="text" name="action_text" placeholder="Log an action or decision…" className="app-input flex-1 px-2 py-1.5 text-sm" />
              <button type="submit" className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800">Log</button>
            </form>
          )}
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Master Log &amp; Well Program</h2>
          <div className="app-card divide-y divide-slate-100">
            {programDocs.map((d) => (
              <a
                key={d.id}
                href={`/api/wells/${wellId}/documents/${d.id}/file`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between px-4 py-3 text-sm text-blue-700 hover:bg-slate-50 hover:underline"
              >
                <span>{d.title}</span>
                <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{d.doc_type}</span>
              </a>
            ))}
            {programDocs.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-slate-500">No Master Log or Well Program uploaded yet.</p>
            )}
          </div>
          {can(user, "manageWells") && <WellDocumentUpload wellId={wellId} />}
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-bold text-slate-900">Linked documents (AS-05)</h2>
          <div className="app-card divide-y divide-slate-100">
            {otherDocs.map((d) => (
              <a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="block px-4 py-3 text-sm text-blue-700 hover:bg-slate-50 hover:underline">
                {d.title}
              </a>
            ))}
            {otherDocs.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No documents linked (well plans, contracts, lab certs).</p>}
          </div>
          {can(user, "manageWells") && (
            <form action={addWellDocument} className="app-card flex flex-wrap gap-2 p-3">
              <input type="hidden" name="well_id" value={wellId} />
              <input type="text" name="title" placeholder="Document title" className="app-input flex-1 px-2 py-1.5 text-sm" />
              <input type="url" name="url" placeholder="https://…" className="app-input flex-1 px-2 py-1.5 text-sm" />
              <button type="submit" className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800">Link</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function SubNavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-600 hover:border-blue-300 hover:text-blue-700">
      {children}
    </Link>
  );
}
