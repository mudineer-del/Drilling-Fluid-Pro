import { NextRequest, NextResponse } from "next/server";
import { getProductUsageForReport, getReportsForWell, getWell } from "@/lib/queries";

// Third-party integration endpoint (AS-09): exposes a well's daily reports as
// JSON for external hydraulics/geomechanics tools. Read-only, no auth applied
// here — a production deployment would gate this behind an API key/OAuth
// client credential per OGDCL IT security policy.
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/wells/[id]/reports">) {
  const { id } = await ctx.params;
  const wellId = Number(id);
  const well = getWell(wellId);
  if (!well) {
    return NextResponse.json({ error: "Well not found" }, { status: 404 });
  }

  const reports = getReportsForWell(wellId).map((r) => ({
    ...r,
    products: getProductUsageForReport(r.id),
  }));

  return NextResponse.json({ well, reports });
}
