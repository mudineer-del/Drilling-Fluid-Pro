import { NextResponse } from "next/server";
import { getWells } from "@/lib/queries";

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Well export (WDM-06): full well register as CSV for offline use or transfer
// to another company database.
export async function GET() {
  const wells = getWells();
  const header = "name,field,rig,status,spud_date";
  const rows = wells.map((w) => [w.name, w.field, w.rig, w.status, w.spud_date].map(csvEscape).join(","));
  const csv = [header, ...rows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="wells-export.csv"`,
    },
  });
}
