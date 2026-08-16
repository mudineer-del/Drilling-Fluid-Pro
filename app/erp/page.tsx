import { getErpSyncLog, getUnsyncedReports } from "@/lib/queries";
import { syncToErp } from "@/lib/actions-workflow";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { requirePermission } from "@/lib/auth";

export default async function ErpPage() {
  await requirePermission("syncErp");
  const log = getErpSyncLog();
  const unsynced = getUnsyncedReports();

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Integrations</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">ERP / SAP integration</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cost, procurement, and invoicing data exchange interface (AS-08). This is a <strong>simulated</strong>{" "}
          sync — a real deployment would post to OGDCL&apos;s SAP endpoint via the agreed integration protocol
          instead of writing to a local log.
        </p>
      </div>

      <div className="app-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="text-sm font-semibold text-slate-800">{unsynced.length} report(s) pending sync</div>
          <p className="text-xs text-slate-500">Daily fluid cost postings not yet sent to ERP.</p>
        </div>
        <form action={syncToErp}>
          <ConfirmSubmitButton
            confirmText={`Sync ${unsynced.length} report(s) to ERP? This posts cost data as final and cannot be undone from here.`}
            className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
          >
            Sync to ERP
          </ConfirmSubmitButton>
        </form>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left">Time</th>
              <th className="px-4 py-3 text-left">Reports</th>
              <th className="px-4 py-3 text-left">Total cost</th>
              <th className="px-4 py-3 text-left">Status</th>
              <th className="px-4 py-3 text-left">Payload summary</th>
            </tr>
          </thead>
          <tbody>
            {log.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-3 whitespace-nowrap text-slate-500">{l.ts}</td>
                <td className="px-4 py-3 text-slate-600">{l.report_count}</td>
                <td className="px-4 py-3 text-slate-600">PKR {l.total_cost.toLocaleString()}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">{l.status}</span>
                </td>
                <td className="px-4 py-3 text-slate-600">{l.payload_summary ?? "—"}</td>
              </tr>
            ))}
            {log.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No sync history yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
