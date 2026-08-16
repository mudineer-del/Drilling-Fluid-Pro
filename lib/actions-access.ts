"use server";

import { revalidatePath } from "next/cache";
import getDb from "./db";
import { requirePermission, setServiceCompanyEnabled } from "./auth";
import { logAudit } from "./audit";

export async function grantWellAccess(formData: FormData) {
  await requirePermission("manageAccess");
  const userName = String(formData.get("user_name") ?? "").trim();
  const wellId = Number(formData.get("well_id"));
  if (!userName || !wellId) throw new Error("User and well are required");

  const db = getDb();
  db.prepare("INSERT OR IGNORE INTO user_well_access (user_name, well_id) VALUES (?, ?)").run(userName, wellId);

  await logAudit("grant", "well_access", wellId, `Granted ${userName} access to well ${wellId}`);
  revalidatePath("/access");
}

export async function revokeWellAccess(formData: FormData) {
  await requirePermission("manageAccess");
  const userName = String(formData.get("user_name") ?? "");
  const wellId = Number(formData.get("well_id"));

  const db = getDb();
  db.prepare("DELETE FROM user_well_access WHERE user_name = ? AND well_id = ?").run(userName, wellId);

  await logAudit("revoke", "well_access", wellId, `Revoked ${userName} access to well ${wellId}`);
  revalidatePath("/access");
}

export async function setServiceCompanyAccess(formData: FormData) {
  await requirePermission("manageAccess");
  const enabled = String(formData.get("enabled")) === "1";

  setServiceCompanyEnabled(enabled);

  await logAudit(
    enabled ? "grant" : "revoke",
    "service_company_access",
    null,
    enabled ? "Granted Mud Service Company access to the system" : "Withdrew Mud Service Company access from the system"
  );
  revalidatePath("/access");
}
