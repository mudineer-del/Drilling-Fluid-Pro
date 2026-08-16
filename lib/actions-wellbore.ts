"use server";

import { revalidatePath } from "next/cache";
import getDb from "./db";
import { requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";

function num(formData: FormData, key: string): number | null {
  const v = formData.get(key);
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function addCasingString(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  const seqRow = db
    .prepare("SELECT COALESCE(MAX(seq), 0) + 1 as next FROM casing_strings WHERE well_id = ?")
    .get(wellId) as { next: number };

  db.prepare(
    `INSERT INTO casing_strings (well_id, seq, type, od_in, id_in, weight_ppf, grade, top_depth_ft, bottom_depth_ft)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    wellId,
    seqRow.next,
    String(formData.get("type") ?? ""),
    num(formData, "od_in") ?? 0,
    num(formData, "id_in") ?? 0,
    num(formData, "weight_ppf"),
    String(formData.get("grade") ?? "") || null,
    num(formData, "top_depth_ft") ?? 0,
    num(formData, "bottom_depth_ft") ?? 0
  );

  await logAudit("create", "casing_string", wellId, `Added ${formData.get("type")} string on well ${wellId}`);
  revalidatePath(`/wells/${wellId}/schematic`);
}

export async function addTubular(formData: FormData) {
  await requirePermission("manageTubulars");
  const db = getDb();

  db.prepare(
    `INSERT INTO tubulars (category, size_in, weight_ppf, grade, od_in, id_in, drift_in)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    String(formData.get("category") ?? ""),
    num(formData, "size_in") ?? 0,
    num(formData, "weight_ppf") ?? 0,
    String(formData.get("grade") ?? ""),
    num(formData, "od_in") ?? 0,
    num(formData, "id_in") ?? 0,
    num(formData, "drift_in")
  );

  await logAudit("create", "tubular", null, `Added tubular reference ${formData.get("category")}`);
  revalidatePath("/tubulars");
}
