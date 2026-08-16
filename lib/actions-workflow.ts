"use server";

import { revalidatePath } from "next/cache";
import getDb from "./db";
import { getCurrentUser, requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";
import { getUnsyncedReports } from "./queries";

function num(formData: FormData, key: string): number | null {
  const v = formData.get(key);
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const STAGE_PERMISSION = {
  Reviewed: "reviewReports",
  Approved: "approveReports",
  Rejected: "reviewReports",
} as const;

export async function advanceReportStage(formData: FormData) {
  const reportId = Number(formData.get("report_id"));
  const stage = String(formData.get("stage")) as keyof typeof STAGE_PERMISSION;
  const comment = String(formData.get("comment") ?? "") || null;

  const user = await requirePermission(STAGE_PERMISSION[stage]);
  const db = getDb();

  const target = db.prepare("SELECT well_id FROM daily_reports WHERE id = ?").get(reportId) as
    | { well_id: number }
    | undefined;
  if (!target) throw new Error("Report not found");
  await requireWellAccess(target.well_id);

  db.prepare("UPDATE daily_reports SET status = ? WHERE id = ?").run(stage, reportId);
  db.prepare(
    "INSERT INTO approvals (daily_report_id, stage, actor_name, actor_role, comment) VALUES (?, ?, ?, ?, ?)"
  ).run(reportId, stage, user.name, user.role, comment);

  await logAudit("update", "daily_report", reportId, `${user.name} marked report ${reportId} as ${stage}`);

  revalidatePath(`/wells/${target.well_id}/reports/${reportId}`);
}

export async function syncToErp() {
  const user = await requirePermission("syncErp");
  const db = getDb();
  const unsynced = getUnsyncedReports();

  if (unsynced.length === 0) {
    db.prepare(
      "INSERT INTO erp_sync_log (report_count, total_cost, status, payload_summary) VALUES (0, 0, 'No new data', 'Nothing to sync')"
    ).run();
    revalidatePath("/erp");
    return;
  }

  const totalCost = unsynced.reduce((sum, r) => sum + (r.daily_cost ?? 0), 0);
  const summary = `Cost postings for ${unsynced.length} daily report(s): ${unsynced
    .map((r) => `#${r.id} (${r.report_date})`)
    .join(", ")}`;

  db.prepare(
    "INSERT INTO erp_sync_log (report_count, total_cost, status, payload_summary) VALUES (?, ?, 'Success', ?)"
  ).run(unsynced.length, totalCost, summary);

  const ids = unsynced.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");
  db.prepare(`UPDATE daily_reports SET erp_synced = 1 WHERE id IN (${placeholders})`).run(...ids);

  await logAudit("sync", "erp", null, `${user.name} synced ${unsynced.length} reports (PKR ${totalCost.toLocaleString()}) to ERP`);
  revalidatePath("/erp");
}

export async function addFormationTop(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare(
    "INSERT INTO formation_tops (well_id, formation_name, top_depth_ft, pressure_gradient_psift, remarks) VALUES (?, ?, ?, ?, ?)"
  ).run(
    wellId,
    String(formData.get("formation_name") ?? ""),
    num(formData, "top_depth_ft") ?? 0,
    num(formData, "pressure_gradient_psift"),
    String(formData.get("remarks") ?? "") || null
  );

  await logAudit("create", "formation_top", wellId, `Added formation top on well ${wellId}`);
  revalidatePath(`/wells/${wellId}/formations`);
}

export async function saveFluidProgram(formData: FormData) {
  await requirePermission("manageProgram");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare(
    `INSERT INTO fluid_programs (well_id, planned_depth_ft, planned_mud_weight_ppg, planned_pv, planned_yp, planned_total_cost, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(well_id) DO UPDATE SET
       planned_depth_ft = excluded.planned_depth_ft,
       planned_mud_weight_ppg = excluded.planned_mud_weight_ppg,
       planned_pv = excluded.planned_pv,
       planned_yp = excluded.planned_yp,
       planned_total_cost = excluded.planned_total_cost,
       notes = excluded.notes`
  ).run(
    wellId,
    num(formData, "planned_depth_ft"),
    num(formData, "planned_mud_weight_ppg"),
    num(formData, "planned_pv"),
    num(formData, "planned_yp"),
    num(formData, "planned_total_cost"),
    String(formData.get("notes") ?? "") || null
  );

  await logAudit("update", "fluid_program", wellId, `Updated fluid program targets for well ${wellId}`);
  revalidatePath(`/wells/${wellId}/recap`);
}

export async function addDailyAction(formData: FormData) {
  await requirePermission("editReports");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare(
    "INSERT INTO daily_actions (well_id, action_date, action_text, status) VALUES (?, ?, ?, 'Open')"
  ).run(wellId, String(formData.get("action_date") ?? ""), String(formData.get("action_text") ?? ""));

  await logAudit("create", "daily_action", wellId, `Logged action on well ${wellId}`);
  revalidatePath(`/wells/${wellId}`);
}

export async function toggleActionStatus(formData: FormData) {
  await requirePermission("editReports");
  const actionId = Number(formData.get("action_id"));
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  const current = db.prepare("SELECT status FROM daily_actions WHERE id = ?").get(actionId) as
    | { status: string }
    | undefined;
  const next = current?.status === "Open" ? "Done" : "Open";
  db.prepare("UPDATE daily_actions SET status = ? WHERE id = ?").run(next, actionId);
  revalidatePath(`/wells/${wellId}`);
}

export async function saveSearch(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const query = String(formData.get("query") ?? "").trim();
  if (!name || !query) return;
  const db = getDb();
  db.prepare("INSERT INTO saved_searches (name, query) VALUES (?, ?)").run(name, query);
  revalidatePath("/");
}
