import path from "node:path";
import fs from "node:fs";
import { DATA_DIR } from "./db";

// Binary uploads (Master Log / Well Program PDFs) live under data/uploads —
// the same non-web-exposed location the SQLite file already lives in, not
// public/ (which Next.js serves statically with no RBAC check at all).
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

// relativePath must already be sanitized by the caller (no path traversal).
export function saveUploadedFile(buffer: Buffer, relativePath: string): string {
  const fullPath = path.join(UPLOADS_DIR, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, buffer);
  return fullPath;
}
