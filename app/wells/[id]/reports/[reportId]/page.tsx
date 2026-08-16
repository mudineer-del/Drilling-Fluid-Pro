import Link from "next/link";
import { notFound } from "next/navigation";
import { checkThresholdBreaches, getApprovalsForReport, getProductUsageWithTank, getReport, getWell } from "@/lib/queries";
import { computeReactiveSolids } from "@/lib/calculations";
import { computeRheology, computeGelProgression } from "@/lib/rheology";
import { PrintButton } from "@/components/PrintButton";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { advanceReportStage } from "@/lib/actions-workflow";
import { requireWellAccess, can } from "@/lib/auth";

const STATUS_STYLES: Record<string, string> = {
  Submitted: "bg-slate-100 text-slate-700",
  Reviewed: "bg-blue-100 text-blue-800",
  Approved: "bg-emerald-100 text-emerald-800",
  Rejected: "bg-red-100 text-red-800",
};

export default async function DailyReportViewPage({
  params,
}: PageProps<"/wells/[id]/reports/[reportId]">) {
  const { id, reportId } = await params;
  const well = getWell(Number(id));
  const report = getReport(Number(reportId));
  if (!well || !report || report.well_id !== well.id) notFound();
  const user = await requireWellAccess(well.id);

  const usage = getProductUsageWithTank(report.id);
  const breaches = checkThresholdBreaches(report);
  const reactiveSolids = computeReactiveSolids({ lgsPct: report.lgs_pct ?? 0, mbtPpb: report.mbt_ppb });
  const rheology = computeRheology({
    dial600: report.dial_600,
    dial300: report.dial_300,
    dial200: report.dial_200,
    dial100: report.dial_100,
    dial6: report.dial_6,
    dial3: report.dial_3,
  });
  const gelProgression = computeGelProgression(report.gel_10s, report.gel_10m);
  const approvals = getApprovalsForReport(report.id);

  return (
    <div className="max-w-4xl space-y-6 print:max-w-none">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/wells/${well.id}`} className="text-sm text-blue-700 hover:underline">
          ← Back to {well.name}
        </Link>
        <div className="flex gap-2">
          <a
            href={`/api/wells/${well.id}/reports/${report.id}/csv`}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Export CSV
          </a>
          <PrintButton />
        </div>
      </div>

      {breaches.length > 0 && (
        <div className="app-card border-red-200 bg-red-50/70 p-4 print:hidden">
          <h2 className="text-sm font-bold text-red-900">Threshold alerts (AS-04)</h2>
          <ul className="mt-1.5 space-y-1 text-sm text-red-800">
            {breaches.map((b) => (
              <li key={b.paramKey}>
                {b.label}: {b.value}{b.unit} is outside the configured range
                {b.min != null && b.max != null ? ` (${b.min}–${b.max}${b.unit})` : b.max != null ? ` (max ${b.max}${b.unit})` : ` (min ${b.min}${b.unit})`}.
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="app-card space-y-6 p-6 sm:p-8">
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Operational record</p>
          <h1 className="text-xl font-bold tracking-tight text-slate-950">Daily fluid report</h1>
            <p className="text-sm text-slate-500">
              {well.name} · {well.field ?? "—"} · Rig {well.rig ?? "—"}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLES[report.status] ?? "bg-slate-100 text-slate-700"}`}>
                {report.status}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {report.source === "rig-offline" ? "Rig-site (offline capture)" : "Office"}
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                {report.mud_system}
              </span>
              {report.created_by && (
                <span className="text-xs text-slate-400">by {report.created_by} ({report.created_by_role})</span>
              )}
            </div>
          </div>
          <div className="text-right text-sm text-slate-600">
            <div className="font-medium">{report.report_date}</div>
            <div>MD {report.depth_md ?? "—"} ft / TVD {report.depth_tvd ?? "—"} ft</div>
            <div>Hole {report.hole_size ?? "—"} in · {report.mud_type ?? "—"}</div>
          </div>
        </div>

        <ReportGrid
          title="Mud Properties"
          items={[
            ["Mud Weight", report.mud_weight_ppg, "ppg"],
            ["Funnel Viscosity", report.funnel_viscosity_s, "s/qt"],
            ["PV", report.pv_cp, "cP"],
            ["YP", report.yp_lb100ft2, "lb/100ft²"],
            ["Gel 10s / 10m", `${report.gel_10s ?? "—"} / ${report.gel_10m ?? "—"}`, ""],
            ["API Filtrate", report.api_filtrate_ml, "ml"],
            ["HTHP Filtrate", report.hthp_filtrate_ml, "ml"],
            ["HTHP Test Temp", report.hthp_temp_f, "°F"],
            ["Filter Cake", report.cake_32in, "32nd in"],
            ["pH", report.ph, ""],
            ["MBT", report.mbt_ppb, "ppb"],
            ["Chlorides", report.chlorides_mgl, "mg/L"],
            ["Calcium", report.calcium_mgl, "mg/L"],
          ]}
        />

        {report.mud_system !== "WBM" && (
          <ReportGrid
            title={`${report.mud_system === "OBM" ? "Oil-Based" : "Synthetic-Based"} Mud Parameters`}
            items={[
              ["Electrical Stability", report.electrical_stability_v, "V"],
              ["Alkalinity, Whole Mud (Pom)", report.alkalinity_pom, ""],
              ["Excess Lime", report.excess_lime_ppb, "lb/bbl"],
            ]}
          />
        )}

        {rheology && (
          <div className="rounded-lg bg-slate-50 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Rheology model (from θ600/θ300{report.dial_6 != null ? "/θ6/θ3" : ""})
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><div className="text-xs text-slate-500">Apparent viscosity</div><div className="font-medium text-slate-800">{rheology.av.toFixed(1)} cP</div></div>
              {!Number.isNaN(rheology.lsyp) && (
                <div><div className="text-xs text-slate-500">LSYP</div><div className="font-medium text-slate-800">{rheology.lsyp.toFixed(1)} lb/100ft²</div></div>
              )}
              {rheology.powerLaw && (
                <div><div className="text-xs text-slate-500">Power Law (n, K)</div><div className="font-medium text-slate-800">{rheology.powerLaw.n.toFixed(3)}, {rheology.powerLaw.k.toFixed(3)}</div></div>
              )}
              {rheology.herschelBulkley && (
                <div><div className="text-xs text-slate-500">Herschel-Bulkley (τ₀, K, n)</div><div className="font-medium text-slate-800">{rheology.herschelBulkley.tau0.toFixed(1)}, {rheology.herschelBulkley.k.toFixed(3)}, {rheology.herschelBulkley.n.toFixed(3)}</div></div>
              )}
            </div>
            {gelProgression && (
              <p className="mt-2 text-xs text-slate-500">
                Gel progression: <span className="font-medium text-slate-700">{gelProgression}</span>
                {gelProgression === "progressive" && " — elevated swab/surge and barite-sag risk; verify before tripping."}
              </p>
            )}
          </div>
        )}

        {report.ecd_ppg != null && (
          <div className="rounded-lg bg-slate-50 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Hydraulics (TCA-05 full suite)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div><div className="text-xs text-slate-500">ECD</div><div className="font-medium text-slate-800">{report.ecd_ppg?.toFixed(2)} ppg</div></div>
              <div><div className="text-xs text-slate-500">Drill string loss</div><div className="font-medium text-slate-800">{report.pipe_pressure_loss_psi?.toFixed(0) ?? "—"} psi</div></div>
              <div><div className="text-xs text-slate-500">Bit pressure drop</div><div className="font-medium text-slate-800">{report.bit_pressure_loss_psi?.toFixed(0) ?? "—"} psi</div></div>
              <div><div className="text-xs text-slate-500">Annular loss</div><div className="font-medium text-slate-800">{report.annular_pressure_loss_psi?.toFixed(0) ?? "—"} psi</div></div>
              <div><div className="text-xs text-slate-500">Jet velocity</div><div className="font-medium text-slate-800">{report.jet_velocity_fts?.toFixed(0) ?? "—"} ft/s</div></div>
              <div><div className="text-xs text-slate-500">HHP at bit</div><div className="font-medium text-slate-800">{report.hydraulic_horsepower_bit?.toFixed(0) ?? "—"}</div></div>
              <div><div className="text-xs text-slate-500">Calculated system pressure</div><div className="font-medium text-slate-800">{report.calculated_system_pressure_psi?.toFixed(0) ?? "—"} psi</div></div>
              <div><div className="text-xs text-slate-500">Calculated pump flow</div><div className="font-medium text-slate-800">{report.calculated_pump_flow_gpm?.toFixed(0) ?? "—"} gpm</div></div>
            </div>
            {report.surface_loss_diagnostic_psi != null && (
              <p className="mt-2 text-xs text-slate-500">
                Measured SPP − calculated system pressure: <span className="font-medium text-slate-700">{report.surface_loss_diagnostic_psi.toFixed(0)} psi</span> (surface loss + model residual)
              </p>
            )}
          </div>
        )}

        <ReportGrid
          title="Solids Analysis"
          items={[
            ["Retort Water", report.retort_water_pct, "%"],
            ["Retort Oil", report.retort_oil_pct, "%"],
            ["Total Solids", report.total_solids_pct?.toFixed(2), "%"],
            ["Low-Gravity Solids (LGS)", report.lgs_pct?.toFixed(2), "%"],
            ["High-Gravity Solids (HGS)", report.hgs_pct?.toFixed(2), "%"],
            ["Sand", report.sand_pct, "%"],
          ]}
        />

        {reactiveSolids && (
          <div className="rounded-lg bg-slate-50 p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Reactive vs. inert solids (MBT-based)
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Reactive clay (bentonite)</div>
                <div className="font-medium text-slate-800">{reactiveSolids.reactiveClayLbBbl.toFixed(1)} lb/bbl</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Excess (drilled) solids</div>
                <div className="font-medium text-slate-800">{reactiveSolids.excessSolidsLbBbl.toFixed(1)} lb/bbl</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Total LGS</div>
                <div className="font-medium text-slate-800">{reactiveSolids.totalLgsLbBbl.toFixed(1)} lb/bbl</div>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              MBT read as lb/bbl bentonite equivalent; excess solids = total LGS (from retort) minus reactive clay.
            </p>
          </div>
        )}

        <ReportGrid
          title="Volumes"
          items={[
            ["Active Volume", report.active_vol_bbl, "bbl"],
            ["Reserve Volume", report.reserve_vol_bbl, "bbl"],
            ["Volume Built", report.vol_built_bbl, "bbl"],
            ["Volume Lost", report.vol_lost_bbl, "bbl"],
          ]}
        />

        <div>
          <h2 className="mb-2 text-sm font-bold text-slate-900">
            Products & Concentration
          </h2>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="data-table min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-medium">Product</th>
                  <th className="px-3 py-2 font-medium">Tank / pit</th>
                  <th className="px-3 py-2 font-medium">Quantity</th>
                  <th className="px-3 py-2 font-medium">Unit Cost</th>
                  <th className="px-3 py-2 font-medium">Total Cost</th>
                  <th className="px-3 py-2 font-medium">Resulting Concentration</th>
                </tr>
              </thead>
              <tbody>
                {usage.map((u) => (
                  <tr key={u.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">{u.product_name}</td>
                    <td className="px-3 py-2 text-slate-500">{u.tank_name ?? "Well-level (TCA-03)"}</td>
                    <td className="px-3 py-2">
                      {u.quantity} {u.unit}
                    </td>
                    <td className="px-3 py-2">PKR {u.unit_cost.toLocaleString()}</td>
                    <td className="px-3 py-2">PKR {u.total_cost.toLocaleString()}</td>
                    <td className="px-3 py-2">
                      {u.concentration_ppb?.toFixed(2) ?? "—"} lb/bbl
                    </td>
                  </tr>
                ))}
                {usage.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                      No products recorded for this day.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4">
          <div>
            <div className="text-xs text-slate-500">Daily Fluid Cost</div>
            <div className="text-lg font-semibold">
              PKR {report.daily_cost?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? "0"}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Cumulative Well Cost</div>
            <div className="text-lg font-semibold">
              PKR{" "}
              {report.cumulative_cost?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ??
                "0"}
            </div>
          </div>
        </div>

        {report.remarks && (
          <div className="border-t border-slate-200 pt-4">
            <div className="text-xs text-slate-500 mb-1">Remarks / Daily Actions</div>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{report.remarks}</p>
          </div>
        )}
      </div>

      <div className="app-card space-y-4 p-5 print:hidden">
        <h2 className="text-sm font-bold text-slate-900">Approval workflow (AS-07)</h2>
        {approvals.length > 0 && (
          <ol className="space-y-1.5 text-sm text-slate-600">
            {approvals.map((a) => (
              <li key={a.id}>
                <span className="font-semibold text-slate-800">{a.stage}</span> by {a.actor_name} ({a.actor_role}) — {a.ts}
                {a.comment && <span className="text-slate-500"> — &ldquo;{a.comment}&rdquo;</span>}
              </li>
            ))}
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          {report.status === "Submitted" && can(user, "reviewReports") && (
            <StageForm stage="Reviewed" reportId={report.id} label="Mark reviewed" tone="blue" />
          )}
          {report.status === "Reviewed" && can(user, "approveReports") && (
            <StageForm stage="Approved" reportId={report.id} label="Approve" tone="emerald" />
          )}
          {(report.status === "Submitted" || report.status === "Reviewed") && can(user, "reviewReports") && (
            <StageForm stage="Rejected" reportId={report.id} label="Reject" tone="red" />
          )}
          {report.status === "Approved" && <p className="text-sm text-emerald-700">Fully approved — no further action needed.</p>}
        </div>
      </div>
    </div>
  );
}

function StageForm({ stage, reportId, label, tone }: { stage: "Reviewed" | "Approved" | "Rejected"; reportId: number; label: string; tone: "blue" | "emerald" | "red" }) {
  const tones = {
    blue: "bg-blue-700 hover:bg-blue-800",
    emerald: "bg-emerald-600 hover:bg-emerald-700",
    red: "bg-red-600 hover:bg-red-700",
  };
  return (
    <form action={advanceReportStage} className="flex items-center gap-2">
      <input type="hidden" name="report_id" value={reportId} />
      <input type="hidden" name="stage" value={stage} />
      {stage === "Reviewed" ? (
        <button type="submit" className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${tones[tone]}`}>
          {label}
        </button>
      ) : (
        <ConfirmSubmitButton
          confirmText={
            stage === "Approved"
              ? "Approve this daily report? This posts the record as final for cost/ERP purposes."
              : "Reject this daily report? The submitter will need to review and resubmit."
          }
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${tones[tone]}`}
        >
          {label}
        </ConfirmSubmitButton>
      )}
    </form>
  );
}

function ReportGrid({
  title,
  items,
}: {
  title: string;
  items: [string, string | number | null | undefined, string][];
}) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-bold text-slate-900">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {items.map(([label, value, unit]) => (
          <div key={label} className="rounded-md bg-slate-50 px-3 py-2">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="text-sm font-medium text-slate-800">
              {value ?? "—"} {value != null && unit}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
