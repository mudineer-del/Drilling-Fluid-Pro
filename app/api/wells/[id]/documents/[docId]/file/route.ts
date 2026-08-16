import fs from "node:fs";
import { NextResponse } from "next/server";
import getDb from "@/lib/db";
import { requireWellAccess } from "@/lib/auth";
import type { WellDocument } from "@/lib/queries";

// Serves an uploaded well document's bytes through the same RBAC gate every
// other well-scoped page uses — the file itself lives under data/uploads
// (not public/), so this route is the only way to reach it.
export async function GET(_req: Request, ctx: RouteContext<"/api/wells/[id]/documents/[docId]/file">) {
  const { id, docId } = await ctx.params;
  const wellId = Number(id);
  await requireWellAccess(wellId);

  const db = getDb();
  const doc = db
    .prepare("SELECT * FROM well_documents WHERE id = ? AND well_id = ?")
    .get(Number(docId), wellId) as WellDocument | undefined;

  if (!doc || !doc.file_path || !fs.existsSync(doc.file_path)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const bytes = fs.readFileSync(doc.file_path);
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": doc.mime_type ?? "application/pdf",
      "Content-Disposition": `inline; filename="${doc.title.replace(/[^\w.\- ]/g, "_")}.pdf"`,
    },
  });
}
