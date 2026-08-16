"use server";

import { revalidatePath } from "next/cache";
import crypto from "node:crypto";
import getDb from "./db";
import { requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";
import { adjustInventory } from "./inventory";
import { saveUploadedFile } from "./uploads";

// 200MB — real OGDCL master logs are large composite scanned documents (one
// sample sidetrack log ran 139MB across 43 pages), not typical text PDFs.
// Leaves headroom under next.config.ts's 220mb server-action wire limit.
const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;

function num(formData: FormData, key: string): number | null {
  const v = formData.get(key);
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function addTank(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  const seqRow = db
    .prepare("SELECT COALESCE(MAX(seq), 0) + 1 as next FROM tanks WHERE well_id = ?")
    .get(wellId) as { next: number };

  db.prepare("INSERT INTO tanks (well_id, name, type, capacity_bbl, seq) VALUES (?, ?, ?, ?, ?)").run(
    wellId,
    String(formData.get("name") ?? ""),
    String(formData.get("type") ?? "Active"),
    num(formData, "capacity_bbl") ?? 0,
    seqRow.next
  );

  await logAudit("create", "tank", wellId, `Added tank ${formData.get("name")} on well ${wellId}`);
  revalidatePath(`/wells/${wellId}/tanks`);
}

export async function recordFluidMovement(formData: FormData) {
  await requirePermission("manageInventory");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare(
    `INSERT INTO fluid_movements (well_id, movement_date, type, from_location, to_location, volume_bbl, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    wellId,
    String(formData.get("movement_date") ?? ""),
    String(formData.get("type") ?? "Received"),
    String(formData.get("from_location") ?? "") || null,
    String(formData.get("to_location") ?? "") || null,
    num(formData, "volume_bbl") ?? 0,
    String(formData.get("remarks") ?? "") || null
  );

  await logAudit("create", "fluid_movement", wellId, `${formData.get("type")} ${formData.get("volume_bbl")} bbl on well ${wellId}`);
  revalidatePath(`/wells/${wellId}/tanks`);
}

export async function receiveInventory(formData: FormData) {
  await requirePermission("manageInventory");
  const productId = Number(formData.get("product_id"));
  const qty = num(formData, "qty") ?? 0;
  const date = String(formData.get("txn_date") ?? new Date().toISOString().slice(0, 10));

  adjustInventory(productId, "Receipt", qty, date, null, String(formData.get("remarks") ?? "") || null);

  await logAudit("create", "inventory_transaction", productId, `Received ${qty} units of product ${productId}`);
  revalidatePath("/inventory");
}

export async function setReorderPoint(formData: FormData) {
  await requirePermission("manageInventory");
  const productId = Number(formData.get("product_id"));
  const reorderPoint = num(formData, "reorder_point") ?? 0;
  const db = getDb();
  db.prepare("UPDATE inventory SET reorder_point = ? WHERE product_id = ?").run(reorderPoint, productId);
  revalidatePath("/inventory");
}

export async function addMsdsDocument(formData: FormData) {
  await requirePermission("manageProducts");
  const productId = Number(formData.get("product_id"));
  const db = getDb();

  db.prepare("INSERT INTO msds_documents (product_id, title, url) VALUES (?, ?, ?)").run(
    productId,
    String(formData.get("title") ?? ""),
    String(formData.get("url") ?? "")
  );

  await logAudit("create", "msds_document", productId, `Linked MSDS to product ${productId}`);
  revalidatePath(`/products/${productId}`);
}

export async function addWellDocument(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);
  const db = getDb();

  db.prepare("INSERT INTO well_documents (well_id, title, url) VALUES (?, ?, ?)").run(
    wellId,
    String(formData.get("title") ?? ""),
    String(formData.get("url") ?? "")
  );

  await logAudit("create", "well_document", wellId, `Linked document to well ${wellId}`);
  revalidatePath(`/wells/${wellId}`);
}

const WELL_DOC_TYPES = ["Master Log", "Well Program"] as const;

export async function uploadWellDocument(formData: FormData) {
  await requirePermission("manageWells");
  const wellId = Number(formData.get("well_id"));
  await requireWellAccess(wellId);

  const docType = String(formData.get("doc_type") ?? "");
  if (!WELL_DOC_TYPES.includes(docType as (typeof WELL_DOC_TYPES)[number])) {
    throw new Error("Invalid document type.");
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("A PDF file is required.");
  }
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error("Only PDF files are accepted.");
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(`File is too large (max ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB).`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const relativePath = `wells/${wellId}/${crypto.randomUUID()}.pdf`;
  const fullPath = saveUploadedFile(buffer, relativePath);

  const title = String(formData.get("title") ?? "").trim() || file.name;

  const db = getDb();
  db.prepare(
    "INSERT INTO well_documents (well_id, title, url, doc_type, file_path, mime_type, size_bytes) VALUES (?, ?, '', ?, ?, ?, ?)"
  ).run(wellId, title, docType, fullPath, "application/pdf", file.size);

  await logAudit("create", "well_document", wellId, `Uploaded ${docType} "${title}" to well ${wellId}`);
  revalidatePath(`/wells/${wellId}`);
}
