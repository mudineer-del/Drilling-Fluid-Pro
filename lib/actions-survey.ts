"use server";

import { revalidatePath } from "next/cache";
import getDb from "./db";
import { requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";
import { parseSurveyFile } from "./surveyImport";

export async function addSurveyStation(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare("INSERT INTO directional_surveys (well_id, md_ft, inc_deg, azi_deg) VALUES (?, ?, ?, ?)").run(
    wellId,
    Number(formData.get("md_ft")) || 0,
    Number(formData.get("inc_deg")) || 0,
    Number(formData.get("azi_deg")) || 0
  );

  await logAudit("create", "directional_survey", wellId, `Added survey station on well ${wellId}`);
  revalidatePath(`/wells/${wellId}/survey`);
}

export type SurveyImportResult =
  | { ok: true; inserted: number; updated: number; skipped: number }
  | { ok: false; error: string };

export async function importSurveyStations(formData: FormData): Promise<SurveyImportResult> {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "A survey file is required." };
  }

  let rows;
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    rows = await parseSurveyFile(buffer, file.name);
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
  if (rows.length === 0) {
    return { ok: false, error: "No valid MD/Inc/Azi rows were found in the file." };
  }

  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO directional_surveys (well_id, md_ft, inc_deg, azi_deg) VALUES (?, ?, ?, ?)
    ON CONFLICT(well_id, md_ft) DO UPDATE SET inc_deg = excluded.inc_deg, azi_deg = excluded.azi_deg
  `);
  const existing = new Set(
    (db.prepare("SELECT md_ft FROM directional_surveys WHERE well_id = ?").all(wellId) as { md_ft: number }[]).map(
      (r) => r.md_ft
    )
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  for (const row of rows) {
    if (row.inc_deg < 0 || row.inc_deg > 180 || row.azi_deg < 0 || row.azi_deg > 360 || row.md_ft < 0) {
      skipped++;
      continue;
    }
    upsert.run(wellId, row.md_ft, row.inc_deg, row.azi_deg);
    if (existing.has(row.md_ft)) updated++;
    else inserted++;
  }

  await logAudit(
    "import",
    "directional_survey",
    wellId,
    `Imported survey file for well ${wellId}: ${inserted} inserted, ${updated} updated, ${skipped} skipped`
  );
  revalidatePath(`/wells/${wellId}/survey`);
  return { ok: true, inserted, updated, skipped };
}
