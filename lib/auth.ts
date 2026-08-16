import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import getDb from "./db";

// Prototype-fidelity RBAC: a role-switcher cookie stands in for a real identity
// provider (SSO/AD). No passwords, no session tokens — swap for real auth
// (NextAuth/Azure AD, per OGDCL IT policy) before this goes anywhere near production.

// Two official ends of the organization: Management (head office — owns
// store, admin, and system functions, and can grant/withdraw Service Company
// access) and the Site Mud Engineer (rig). Service Company is a third-party
// role Management can enable/disable wholesale (see getServiceCompanyEnabled).
export const ROLES = ["SiteMudEngineer", "ServiceCompany", "Management"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SiteMudEngineer: "Site Mud Engineer",
  ServiceCompany: "Mud Service Company",
  Management: "Management (Head Office)",
};

const COOKIE_NAME = "fluidops_session";

export interface CurrentUser {
  name: string;
  role: Role;
}

const DEFAULT_USER: CurrentUser = { name: "Ali Raza", role: "SiteMudEngineer" };

export async function getCurrentUser(): Promise<CurrentUser> {
  const store = await cookies();
  const raw = store.get(COOKIE_NAME)?.value;
  if (!raw) return DEFAULT_USER;
  try {
    const parsed = JSON.parse(raw) as CurrentUser;
    if (parsed.name && ROLES.includes(parsed.role)) return parsed;
  } catch {
    // fall through to default
  }
  return DEFAULT_USER;
}

export async function setCurrentUser(user: CurrentUser) {
  const store = await cookies();
  store.set(COOKIE_NAME, JSON.stringify(user), {
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

// Coarse action-level permissions (what a user can do). Store, system admin,
// and approvals all sit with Management; Service Company shares field data
// entry with the Site Mud Engineer but nothing office-side.
export const PERMISSIONS = {
  editReports: ["SiteMudEngineer", "ServiceCompany", "Management"] as Role[],
  reviewReports: ["Management"] as Role[],
  approveReports: ["Management"] as Role[],
  manageWells: ["Management"] as Role[],
  manageProducts: ["Management"] as Role[],
  manageInventory: ["Management"] as Role[],
  manageTubulars: ["Management"] as Role[],
  manageProgram: ["Management"] as Role[],
  syncErp: ["Management"] as Role[],
  viewAudit: ["Management"] as Role[],
  manageThresholds: ["Management"] as Role[],
  manageAccess: ["Management"] as Role[],
  viewHydraulicsProgram: ["Management"] as Role[],
};

export function can(user: CurrentUser, permission: keyof typeof PERMISSIONS): boolean {
  if (user.role === "ServiceCompany" && !getServiceCompanyEnabled()) return false;
  return PERMISSIONS[permission].includes(user.role);
}

// ---------------------------------------------------------------------------
// Service Company global access toggle. Management can grant or withdraw the
// Mud Service Company's access to the whole system in one switch, on top of
// the per-well grants in user_well_access below.
// ---------------------------------------------------------------------------

const SERVICE_COMPANY_SETTING_KEY = "service_company_enabled";

export function getServiceCompanyEnabled(): boolean {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(SERVICE_COMPANY_SETTING_KEY) as { value: string } | undefined;
  return row?.value !== "0";
}

export function setServiceCompanyEnabled(enabled: boolean) {
  const db = getDb();
  db.prepare(
    "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(SERVICE_COMPANY_SETTING_KEY, enabled ? "1" : "0");
}

export async function requirePermission(permission: keyof typeof PERMISSIONS): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!can(user, permission)) {
    throw new Error(
      `${ROLE_LABELS[user.role]} does not have permission to perform this action (${permission}).`
    );
  }
  return user;
}

// ---------------------------------------------------------------------------
// Well-level access scoping (field roles are restricted to assigned wells;
// office roles see everything). This is separate from action permissions
// above: PERMISSIONS gates *what* a user can do, this gates *which wells*.
// ---------------------------------------------------------------------------

const SCOPED_ROLES: Role[] = ["SiteMudEngineer", "ServiceCompany"];

export function isScopedRole(role: Role): boolean {
  return SCOPED_ROLES.includes(role);
}

export function getAssignedWellIds(userName: string): number[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT well_id FROM user_well_access WHERE user_name = ?")
    .all(userName) as { well_id: number }[];
  return rows.map((r) => r.well_id);
}

// Returns "all" for unscoped (office) roles, or the explicit list of well IDs
// a scoped (field) user may see/act on.
export async function getAccessibleWellIds(): Promise<number[] | "all"> {
  const user = await getCurrentUser();
  if (!isScopedRole(user.role)) return "all";
  if (user.role === "ServiceCompany" && !getServiceCompanyEnabled()) return [];
  return getAssignedWellIds(user.name);
}

export async function hasWellAccess(wellId: number): Promise<boolean> {
  const ids = await getAccessibleWellIds();
  return ids === "all" || ids.includes(wellId);
}

// Call at the top of any well-scoped page/action. Renders a 404 rather than a
// permission error so a scoped user can't distinguish "doesn't exist" from
// "exists but you can't see it".
export async function requireWellAccess(wellId: number): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (isScopedRole(user.role) && !(await hasWellAccess(wellId))) {
    notFound();
  }
  return user;
}

export interface WellAccessGrant {
  user_name: string;
  well_id: number;
  well_name: string;
}

export function getAllWellAccessGrants(): WellAccessGrant[] {
  const db = getDb();
  return db
    .prepare(
      `SELECT uwa.user_name, uwa.well_id, w.name as well_name
       FROM user_well_access uwa JOIN wells w ON w.id = uwa.well_id
       ORDER BY uwa.user_name, w.name`
    )
    .all() as unknown as WellAccessGrant[];
}
