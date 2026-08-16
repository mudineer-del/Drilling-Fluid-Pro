import { NextResponse } from "next/server";
import { getProductUsageForReport, getReport, getWell } from "@/lib/queries";

function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Custom report export (RA-01): a single daily report as CSV.
export async function GET(_req: Request, ctx: RouteContext<"/api/wells/[id]/reports/[reportId]/csv">) {
  const { id, reportId } = await ctx.params;
  const well = getWell(Number(id));
  const report = getReport(Number(reportId));
  if (!well || !report || report.well_id !== well.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const usage = getProductUsageForReport(report.id);

  const fieldRows = Object.entries(report).map(([k, v]) => `${k},${csvEscape(v)}`);
  const usageHeader = "\nproduct,quantity,unit,unit_cost,total_cost,concentration_ppb";
  const usageRows = usage.map(
    (u) => `${csvEscape(u.product_name)},${u.quantity},${csvEscape(u.unit)},${u.unit_cost},${u.total_cost},${u.concentration_ppb ?? ""}`
  );

  const csv = ["field,value", ...fieldRows, usageHeader, ...usageRows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${well.name}-${report.report_date}.csv"`,
    },
  });
}
