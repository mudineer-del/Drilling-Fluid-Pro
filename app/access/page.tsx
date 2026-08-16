import { getAllWellAccessGrants, ROLES, ROLE_LABELS, isScopedRole, requirePermission, getServiceCompanyEnabled } from "@/lib/auth";
import { getAppUsers, getWells } from "@/lib/queries";
import { grantWellAccess, revokeWellAccess, setServiceCompanyAccess } from "@/lib/actions-access";

export default async function AccessPage() {
  await requirePermission("manageAccess");
  const grants = getAllWellAccessGrants();
  const users = getAppUsers().filter((u) => isScopedRole(u.role as (typeof ROLES)[number]));
  const wells = getWells();
  const serviceCompanyEnabled = getServiceCompanyEnabled();

  const byUser = new Map<string, typeof grants>();
  for (const g of grants) {
    if (!byUser.has(g.user_name)) byUser.set(g.user_name, []);
    byUser.get(g.user_name)!.push(g);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Access control</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Well access assignments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Site Mud Engineers and the Mud Service Company only see and act on wells they&apos;re assigned to.
          Management (head office) sees every well and owns store, admin, and system functions.
        </p>
      </div>

      <div className="app-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Mud Service Company access</h2>
            <p className="mt-1 text-sm text-slate-500">
              {serviceCompanyEnabled
                ? "The Mud Service Company currently has system access. Withdraw it to lock the role out entirely, on top of the per-well grants below."
                : "Access has been withdrawn — the Mud Service Company cannot sign in to any well or feature until Management grants it again."}
            </p>
          </div>
          <form action={setServiceCompanyAccess}>
            <input type="hidden" name="enabled" value={serviceCompanyEnabled ? "0" : "1"} />
            <button
              type="submit"
              className={
                serviceCompanyEnabled
                  ? "rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                  : "rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              }
            >
              {serviceCompanyEnabled ? "Withdraw access" : "Grant access"}
            </button>
          </form>
        </div>
      </div>

      <div className="app-card p-5">
        <h2 className="text-sm font-bold text-slate-900">Grant access</h2>
        <form action={grantWellAccess} className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">User</label>
            <select name="user_name" className="app-input px-2.5 py-2">
              {users.map((u) => (
                <option key={u.id} value={u.name}>{u.name} ({ROLE_LABELS[u.role as (typeof ROLES)[number]]})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Well</label>
            <select name="well_id" className="app-input px-2.5 py-2">
              {wells.map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            Grant access
          </button>
        </form>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {users.map((u) => (
          <div key={u.id} className="app-card p-4">
            <h3 className="text-sm font-semibold text-slate-800">{u.name}</h3>
            <p className="text-xs text-slate-500">{ROLE_LABELS[u.role as (typeof ROLES)[number]]}</p>
            <ul className="mt-2 space-y-1.5">
              {(byUser.get(u.name) ?? []).map((g) => (
                <li key={g.well_id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-700">{g.well_name}</span>
                  <form action={revokeWellAccess}>
                    <input type="hidden" name="user_name" value={u.name} />
                    <input type="hidden" name="well_id" value={g.well_id} />
                    <button type="submit" className="text-xs text-red-600 hover:underline">Revoke</button>
                  </form>
                </li>
              ))}
              {(byUser.get(u.name) ?? []).length === 0 && (
                <li className="text-sm text-slate-400">No wells assigned — this user cannot see any wells.</li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
