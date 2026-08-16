"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import getDb from "./db";
import { requirePermission, requireWellAccess } from "./auth";
import { logAudit } from "./audit";
import { saveDailyReport, DailyReportInput } from "./reportService";

function num(formData: FormData, key: string): number | null {
  const v = formData.get(key);
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function createWell(formData: FormData) {
  await requirePermission("manageWells");
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Well name is required");

  const result = db
    .prepare("INSERT INTO wells (name, field, rig, status, spud_date) VALUES (?, ?, ?, ?, ?)")
    .run(
      name,
      String(formData.get("field") ?? "").trim() || null,
      String(formData.get("rig") ?? "").trim() || null,
      String(formData.get("status") ?? "Active"),
      String(formData.get("spud_date") ?? "") || null
    );

  await logAudit("create", "well", Number(result.lastInsertRowid), `Created well "${name}"`);

  revalidatePath("/");
  redirect("/");
}

export async function createProduct(formData: FormData) {
  await requirePermission("manageProducts");
  const db = getDb();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Product name is required");

  try {
    const result = db
      .prepare(
        "INSERT INTO products (name, category, unit, unit_weight_lb, unit_price) VALUES (?, ?, ?, ?, ?)"
      )
      .run(
        name,
        String(formData.get("category") ?? "").trim() || null,
        String(formData.get("unit") ?? "sack"),
        num(formData, "unit_weight_lb") ?? 100,
        num(formData, "unit_price") ?? 0
      );
    db.prepare("INSERT INTO inventory (product_id, qty_on_hand, reorder_point) VALUES (?, 0, 0)").run(
      Number(result.lastInsertRowid)
    );
    await logAudit("create", "product", Number(result.lastInsertRowid), `Created product "${name}"`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("UNIQUE")) {
      throw new Error(`A product named "${name}" already exists.`);
    }
    throw err;
  }

  revalidatePath("/products");
  redirect("/products");
}

export interface ReportFormState {
  error?: string;
}

export async function createDailyReport(
  _prevState: ReportFormState,
  formData: FormData
): Promise<ReportFormState> {
  const wellId = Number(formData.get("well_id"));
  let reportId: number;

  try {
    const user = await requirePermission("editReports");
    const reportDate = String(formData.get("report_date"));
    if (!wellId || !reportDate) throw new Error("Well and report date are required.");
    await requireWellAccess(wellId);

    const productIds = formData.getAll("product_id").map(String);
    const quantities = formData.getAll("quantity").map(String);
    const tankIds = formData.getAll("tank_id").map(String);

    const products = productIds.map((pid, i) => ({
      product_id: Number(pid),
      quantity: Number(quantities[i]),
      tank_id: tankIds[i] ? Number(tankIds[i]) : null,
    }));

    const input: DailyReportInput = {
      well_id: wellId,
      report_date: reportDate,
      depth_md: num(formData, "depth_md"),
      depth_tvd: num(formData, "depth_tvd"),
      hole_size: num(formData, "hole_size"),
      mud_type: String(formData.get("mud_type") ?? "") || null,
      mud_system: (["WBM", "OBM", "SBM"].includes(String(formData.get("mud_system"))) ? String(formData.get("mud_system")) : "WBM") as "WBM" | "OBM" | "SBM",
      mud_weight_ppg: num(formData, "mud_weight_ppg"),
      funnel_viscosity_s: num(formData, "funnel_viscosity_s"),
      pv_cp: num(formData, "pv_cp"),
      yp_lb100ft2: num(formData, "yp_lb100ft2"),
      gel_10s: num(formData, "gel_10s"),
      gel_10m: num(formData, "gel_10m"),
      dial_600: num(formData, "dial_600"),
      dial_300: num(formData, "dial_300"),
      dial_200: num(formData, "dial_200"),
      dial_100: num(formData, "dial_100"),
      dial_6: num(formData, "dial_6"),
      dial_3: num(formData, "dial_3"),
      api_filtrate_ml: num(formData, "api_filtrate_ml"),
      hthp_filtrate_ml: num(formData, "hthp_filtrate_ml"),
      hthp_temp_f: num(formData, "hthp_temp_f"),
      cake_32in: num(formData, "cake_32in"),
      ph: num(formData, "ph"),
      mbt_ppb: num(formData, "mbt_ppb"),
      chlorides_mgl: num(formData, "chlorides_mgl"),
      calcium_mgl: num(formData, "calcium_mgl"),
      electrical_stability_v: num(formData, "electrical_stability_v"),
      alkalinity_pom: num(formData, "alkalinity_pom"),
      excess_lime_ppb: num(formData, "excess_lime_ppb"),
      retort_water_pct: num(formData, "retort_water_pct"),
      retort_oil_pct: num(formData, "retort_oil_pct"),
      sand_pct: num(formData, "sand_pct"),
      active_vol_bbl: num(formData, "active_vol_bbl"),
      reserve_vol_bbl: num(formData, "reserve_vol_bbl"),
      vol_built_bbl: num(formData, "vol_built_bbl"),
      vol_lost_bbl: num(formData, "vol_lost_bbl"),
      remarks: String(formData.get("remarks") ?? "") || null,
      products,
      flow_rate_gpm: num(formData, "flow_rate_gpm"),
      standpipe_pressure_psi: num(formData, "standpipe_pressure_psi"),
      drill_pipe_od_in: num(formData, "drill_pipe_od_in"),
      drill_pipe_id_in: num(formData, "drill_pipe_id_in"),
      bit_size_in: num(formData, "bit_size_in"),
      bit_type: String(formData.get("bit_type") ?? "") || null,
      nozzle_sizes_32nds: String(formData.get("nozzle_sizes_32nds") ?? "") || null,
      pump_liner_size_in: num(formData, "pump_liner_size_in"),
      pump_stroke_len_in: num(formData, "pump_stroke_len_in"),
      pump_efficiency_pct: num(formData, "pump_efficiency_pct"),
      pump_spm: num(formData, "pump_spm"),
    };

    const result = saveDailyReport(input, {
      source: "office",
      userName: user.name,
      userRole: user.role,
    });
    reportId = result.reportId;
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }

  revalidatePath(`/wells/${wellId}`);
  redirect(`/wells/${wellId}/reports/${reportId}`);
}

export async function importWells(formData: FormData): Promise<{ inserted: number; skipped: number }> {
  await requirePermission("manageWells");
  const db = getDb();
  const names = formData.getAll("name").map(String);
  const fields = formData.getAll("field").map(String);
  const rigs = formData.getAll("rig").map(String);
  const statuses = formData.getAll("status").map(String);
  const spudDates = formData.getAll("spud_date").map(String);

  let inserted = 0;
  let skipped = 0;
  const insert = db.prepare(
    "INSERT INTO wells (name, field, rig, status, spud_date) VALUES (?, ?, ?, ?, ?)"
  );
  for (let i = 0; i < names.length; i++) {
    if (!names[i]) continue;
    try {
      insert.run(names[i], fields[i] || null, rigs[i] || null, statuses[i] || "Active", spudDates[i] || null);
      inserted++;
    } catch {
      skipped++;
    }
  }

  await logAudit("import", "well", null, `Imported ${inserted} well(s) via CSV, skipped ${skipped}`);
  revalidatePath("/");
  return { inserted, skipped };
}

export type QuickReportResult = { ok: true; reportId: number } | { ok: false; error: string };

export async function createDailyReportQuick(formData: FormData): Promise<QuickReportResult> {
  // Rig-site quick entry: a reduced field set for AS-02 offline capture demo.
  // Called directly (not via <form action>) so the offline queue can replay it.
  // Distinguishes validation failures (returned, not queued for retry) from
  // network failures (the call itself throws before reaching here, which is
  // what tells the offline queue to hold and retry).
  const user = await requirePermission("editReports");
  const wellId = Number(formData.get("well_id"));
  const reportDate = String(formData.get("report_date"));
  await requireWellAccess(wellId);

  const input: DailyReportInput = {
    well_id: wellId,
    report_date: reportDate,
    depth_md: num(formData, "depth_md"),
    depth_tvd: null,
    hole_size: null,
    mud_type: null,
    mud_system: "WBM",
    mud_weight_ppg: num(formData, "mud_weight_ppg"),
    funnel_viscosity_s: null,
    pv_cp: num(formData, "pv_cp"),
    yp_lb100ft2: num(formData, "yp_lb100ft2"),
    gel_10s: null,
    gel_10m: null,
    dial_600: null,
    dial_300: null,
    dial_200: null,
    dial_100: null,
    dial_6: null,
    dial_3: null,
    api_filtrate_ml: num(formData, "api_filtrate_ml"),
    hthp_filtrate_ml: null,
    hthp_temp_f: null,
    cake_32in: null,
    ph: num(formData, "ph"),
    mbt_ppb: null,
    chlorides_mgl: null,
    calcium_mgl: null,
    electrical_stability_v: null,
    alkalinity_pom: null,
    excess_lime_ppb: null,
    retort_water_pct: num(formData, "retort_water_pct"),
    retort_oil_pct: num(formData, "retort_oil_pct"),
    sand_pct: num(formData, "sand_pct"),
    active_vol_bbl: num(formData, "active_vol_bbl"),
    reserve_vol_bbl: null,
    vol_built_bbl: null,
    vol_lost_bbl: null,
    remarks: String(formData.get("remarks") ?? "") || null,
    products: [],
    // Hydraulics suite fields stay out of the reduced offline quick-entry
    // set on purpose — validateReportInput only requires them for source
    // "office", so these nulls are valid here.
    flow_rate_gpm: null,
    standpipe_pressure_psi: null,
    drill_pipe_od_in: null,
    drill_pipe_id_in: null,
    bit_size_in: null,
    bit_type: null,
    nozzle_sizes_32nds: null,
    pump_liner_size_in: null,
    pump_stroke_len_in: null,
    pump_efficiency_pct: null,
    pump_spm: null,
  };

  try {
    const result = saveDailyReport(input, { source: "rig-offline", userName: user.name, userRole: user.role });
    return { ok: true, reportId: result.reportId };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
