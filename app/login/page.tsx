import { switchUser } from "@/lib/actions-auth";
import { getCurrentUser, ROLES, ROLE_LABELS } from "@/lib/auth";
import { getAppUsers } from "@/lib/queries";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const redirectTo = typeof sp.redirectTo === "string" ? sp.redirectTo : "/";
  const current = await getCurrentUser();
  const users = getAppUsers();

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">Access control</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">Sign in</h1>
        <p className="mt-1 text-sm text-slate-500">
          Prototype role-switcher — stands in for OGDCL SSO/Active Directory (RBAC, AS-01). Currently
          signed in as <strong>{current.name}</strong> ({ROLE_LABELS[current.role]}).
        </p>
      </div>

      <form action={switchUser} className="app-card space-y-4 p-5">
        <input type="hidden" name="redirectTo" value={redirectTo} />
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
          <input name="name" required list="known-users" defaultValue={current.name} className="app-input px-3 py-2.5" />
          <datalist id="known-users">
            {users.map((u) => (
              <option key={u.id} value={u.name} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Role</label>
          <select name="role" defaultValue={current.role} className="app-input px-3 py-2.5">
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
          Sign in
        </button>
      </form>

      <div className="app-card p-5">
        <h2 className="text-sm font-semibold text-slate-700">Seeded accounts</h2>
        <ul className="mt-2 space-y-1 text-sm text-slate-600">
          {users.map((u) => (
            <li key={u.id} className="flex justify-between">
              <span>{u.name}</span>
              <span className="text-slate-400">{ROLE_LABELS[u.role as keyof typeof ROLE_LABELS]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
