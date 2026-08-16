"use server";

import { revalidatePath } from "next/cache";
import fs from "node:fs";
import getDb from "./db";
import { requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";
import { extractWellProgramFromPdf } from "./pdfExtract";
import { extractWellProgramWithAI } from "./aiExtract";
import type { WellProgramExtractionResult } from "./wellProgramTypes";

export type WellProgramExtractResult =
  | { ok: true; wellId: number; data: WellProgramExtractionResult }
  | { ok: false; error: string };

// Looks up the uploaded well-program document, checks access, and returns
// its (well_id, file_path) — shared by both extraction actions below. Never
// writes to the database; extraction results only land in casing_strings /
// formation_tops / fluid_programs via saveWellProgramData, once a human has
// reviewed the staged result in the UI.
async function loadDocumentForExtraction(
  documentId: number
): Promise<{ ok: true; wellId: number; filePath: string; fileName: string } | { ok: false; error: string }> {
  await requirePermission("manageWells");
  const db = getDb();

  const doc = db
    .prepare("SELECT well_id, title, file_path FROM well_documents WHERE id = ?")
    .get(documentId) as { well_id: number; title: string; file_path: string | null } | undefined;
  if (!doc) return { ok: false, error: "Document not found." };

  await requireWellAccess(doc.well_id);

  if (!doc.file_path || !fs.existsSync(doc.file_path)) {
    return { ok: false, error: "The uploaded file could not be found on the server." };
  }

  return { ok: true, wellId: doc.well_id, filePath: doc.file_path, fileName: doc.title || "well-program.pdf" };
}

export async function extractWellProgramLocal(documentId: number): Promise<WellProgramExtractResult> {
  const doc = await loadDocumentForExtraction(documentId);
  if (!doc.ok) return doc;

  const buffer = fs.readFileSync(doc.filePath);
  const data = await extractWellProgramFromPdf(buffer);

  await logAudit(
    "import",
    "well_program_extraction",
    doc.wellId,
    `Local PDF extraction run on well ${doc.wellId} (document ${documentId}): ${data.casing.length} casing, ${data.formations.length} formation, mud program ${data.mudProgram ? "found" : "not found"}`
  );

  return { ok: true, wellId: doc.wellId, data };
}

export async function extractWellProgramAI(documentId: number): Promise<WellProgramExtractResult> {
  const doc = await loadDocumentForExtraction(documentId);
  if (!doc.ok) return doc;

  const data = await extractWellProgramWithAI(doc.filePath, doc.fileName);

  await logAudit(
    "import",
    "well_program_extraction",
    doc.wellId,
    `AI PDF extraction run on well ${doc.wellId} (document ${documentId}): ${data.casing.length} casing, ${data.formations.length} formation, mud program ${data.mudProgram ? "found" : "not found"}`
  );

  return { ok: true, wellId: doc.wellId, data };
}

export async function saveWellProgramData(
  wellId: number,
  data: WellProgramExtractionResult
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requirePermission("manageWells");
  await requireWellAccess(wellId);
  const db = getDb();

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM casing_strings WHERE well_id = ? AND source = 'planned'").run(wellId);
    const insertCasing = db.prepare(
      `INSERT INTO casing_strings (well_id, seq, type, od_in, id_in, weight_ppf, grade, top_depth_ft, bottom_depth_ft, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned')`
    );
    data.casing.forEach((c, i) => {
      insertCasing.run(wellId, i + 1, c.type, c.od_in, c.id_in, c.weight_ppf, c.grade, c.top_depth_ft, c.bottom_depth_ft);
    });

    db.prepare("DELETE FROM formation_tops WHERE well_id = ? AND source = 'planned'").run(wellId);
    const insertFormation = db.prepare(
      `INSERT INTO formation_tops (well_id, formation_name, top_depth_ft, pressure_gradient_psift, remarks, source)
       VALUES (?, ?, ?, ?, ?, 'planned')`
    );
    for (const f of data.formations) {
      insertFormation.run(wellId, f.formation_name, f.top_depth_ft, f.pressure_gradient_psift, f.remarks);
    }

    if (data.mudProgram) {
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
        data.mudProgram.planned_depth_ft,
        data.mudProgram.planned_mud_weight_ppg,
        data.mudProgram.planned_pv,
        data.mudProgram.planned_yp,
        data.mudProgram.planned_total_cost,
        data.mudProgram.notes
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }

  await logAudit(
    "update",
    "well_program",
    wellId,
    `Saved well program data for well ${wellId}: ${data.casing.length} casing, ${data.formations.length} formation top(s)${data.mudProgram ? ", mud program targets" : ""}`
  );

  revalidatePath(`/wells/${wellId}/well-program`);
  revalidatePath(`/wells/${wellId}/recap`);
  return { ok: true };
}
