import { getAuditLog } from "@/lib/audit";
import { requirePermission } from "@/lib/auth";

export default async function AuditPage() {
  await requirePermission("viewAudit");
  const entries = getAuditLog();

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Internal control</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Audit log</h1>
        <p className="mt-1 text-sm text-slate-500">
          Immutable record of data entries, edits, approvals, and sign-ins (AS-03).
        </p>
      </div>

      <div className="app-card overflow-x-auto">
        <table className="data-table min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left">Time</th>
              <th className="px-4 py-3 text-left">User</th>
              <th className="px-4 py-3 text-left">Role</th>
              <th className="px-4 py-3 text-left">Action</th>
              <th className="px-4 py-3 text-left">Entity</th>
              <th className="px-4 py-3 text-left">Summary</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-3 whitespace-nowrap text-slate-500">{e.ts}</td>
                <td className="px-4 py-3 font-medium text-slate-800">{e.user_name ?? "—"}</td>
                <td className="px-4 py-3 text-slate-600">{e.user_role ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {e.action}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {e.entity_type}
                  {e.entity_id != null ? ` #${e.entity_id}` : ""}
                </td>
                <td className="px-4 py-3 text-slate-600">{e.summary ?? "—"}</td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  No activity recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
