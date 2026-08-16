import getDb from "./db";
import { computeSolids, computeConcentration } from "./calculations";
import { computeRheology } from "./rheology";
import { computeHydraulics, parseNozzleSizes32nds } from "./hydraulics";
import { getLatestReportBefore, getLatestUsageForProduct } from "./queries";
import { adjustInventory } from "./inventory";

export interface DailyReportInput {
  well_id: number;
  report_date: string;
  depth_md: number | null;
  depth_tvd: number | null;
  hole_size: number | null;
  mud_type: string | null;
  mud_system: "WBM" | "OBM" | "SBM";
  mud_weight_ppg: number | null;
  funnel_viscosity_s: number | null;
  pv_cp: number | null;
  yp_lb100ft2: number | null;
  gel_10s: number | null;
  gel_10m: number | null;
  dial_600: number | null;
  dial_300: number | null;
  dial_200: number | null;
  dial_100: number | null;
  dial_6: number | null;
  dial_3: number | null;
  api_filtrate_ml: number | null;
  hthp_filtrate_ml: number | null;
  hthp_temp_f: number | null;
  cake_32in: number | null;
  ph: number | null;
  mbt_ppb: number | null;
  chlorides_mgl: number | null;
  calcium_mgl: number | null;
  electrical_stability_v: number | null;
  alkalinity_pom: number | null;
  excess_lime_ppb: number | null;
  retort_water_pct: number | null;
  retort_oil_pct: number | null;
  sand_pct: number | null;
  active_vol_bbl: number | null;
  reserve_vol_bbl: number | null;
  vol_built_bbl: number | null;
  vol_lost_bbl: number | null;
  remarks: string | null;
  products: { product_id: number; quantity: number; tank_id: number | null }[];
  // Hydraulics suite (TCA-05 full) — required for the office form path,
  // null for the reduced offline quick-entry path (see SaveMeta.source).
  flow_rate_gpm: number | null;
  standpipe_pressure_psi: number | null;
  drill_pipe_od_in: number | null;
  drill_pipe_id_in: number | null;
  bit_size_in: number | null;
  bit_type: string | null;
  nozzle_sizes_32nds: string | null;
  pump_liner_size_in: number | null;
  pump_stroke_len_in: number | null;
  pump_efficiency_pct: number | null;
  pump_spm: number | null;
}

export interface SaveMeta {
  source: "office" | "rig-offline";
  userName: string;
  userRole: string;
}

// Server-side validation — the single source of truth for both the office
// form and the offline-sync path, since client-side HTML validation alone
// can't be trusted (and doesn't run at all for replayed offline entries).
// Hydraulics fields are required for the office path only — the offline
// quick-entry path (AS-02) stays a deliberately reduced field set.
export function validateReportInput(input: DailyReportInput, ctx: { source: SaveMeta["source"] }): string[] {
  const errors: string[] = [];
  const pct = (v: number | null, label: string) => {
    if (v != null && (v < 0 || v > 100)) errors.push(`${label} must be between 0 and 100%.`);
  };

  if (!input.well_id) errors.push("A well is required.");
  if (!input.report_date) errors.push("A report date is required.");
  if (input.mud_weight_ppg != null && (input.mud_weight_ppg <= 0 || input.mud_weight_ppg > 30)) {
    errors.push("Mud weight must be between 0 and 30 ppg.");
  }
  if (input.ph != null && (input.ph < 0 || input.ph > 14)) errors.push("pH must be between 0 and 14.");
  pct(input.retort_water_pct, "Retort water");
  pct(input.retort_oil_pct, "Retort oil");
  pct(input.sand_pct, "Sand");
  if ((input.retort_water_pct ?? 0) + (input.retort_oil_pct ?? 0) > 100) {
    errors.push("Retort water % + retort oil % cannot exceed 100%.");
  }
  if (input.active_vol_bbl != null && input.active_vol_bbl < 0) errors.push("Active volume cannot be negative.");
  if (input.electrical_stability_v != null && input.electrical_stability_v < 0) {
    errors.push("Electrical stability cannot be negative.");
  }
  if (input.excess_lime_ppb != null && input.excess_lime_ppb < 0) errors.push("Excess lime cannot be negative.");
  if (input.depth_md != null && input.depth_tvd != null && input.depth_tvd > input.depth_md) {
    errors.push("TVD cannot exceed MD.");
  }
  for (const p of input.products) {
    if (p.product_id && p.quantity <= 0) errors.push("Product quantities must be greater than 0.");
  }

  if (ctx.source === "office") {
    if (input.depth_md == null || input.depth_md <= 0) errors.push("Depth MD is required for hydraulics.");
    if (input.hole_size == null || input.hole_size <= 0) errors.push("Hole size is required for hydraulics.");
    if (input.flow_rate_gpm == null || input.flow_rate_gpm <= 0 || input.flow_rate_gpm > 2000) {
      errors.push("Flow rate must be between 0 and 2000 gpm.");
    }
    if (input.standpipe_pressure_psi == null || input.standpipe_pressure_psi < 0 || input.standpipe_pressure_psi > 7500) {
      errors.push("Standpipe pressure must be between 0 and 7500 psi.");
    }
    if (input.drill_pipe_od_in == null || input.drill_pipe_od_in <= 0) errors.push("Drill pipe OD is required.");
    if (input.drill_pipe_id_in == null || input.drill_pipe_id_in <= 0) errors.push("Drill pipe ID is required.");
    if (input.drill_pipe_od_in != null && input.drill_pipe_id_in != null && input.drill_pipe_id_in >= input.drill_pipe_od_in) {
      errors.push("Drill pipe ID must be less than drill pipe OD.");
    }
    if (input.drill_pipe_od_in != null && input.hole_size != null && input.drill_pipe_od_in >= input.hole_size) {
      errors.push("Drill pipe OD must be less than hole size.");
    }
    if (input.bit_size_in == null || input.bit_size_in <= 0 || input.bit_size_in > 36) {
      errors.push("Bit size must be between 0 and 36 in.");
    }
    const nozzles = parseNozzleSizes32nds(input.nozzle_sizes_32nds);
    if (nozzles.length === 0) errors.push("At least one nozzle size (32nds) is required.");
    if (nozzles.length > 3) errors.push("No more than 3 nozzle sizes are supported.");
    if (nozzles.some((n) => n <= 0 || n > 32)) errors.push("Nozzle sizes must be between 1 and 32 (32nds of an inch).");
    if (input.pump_liner_size_in == null || input.pump_liner_size_in <= 0 || input.pump_liner_size_in > 10) {
      errors.push("Pump liner size must be between 0 and 10 in.");
    }
    if (input.pump_stroke_len_in == null || input.pump_stroke_len_in <= 0 || input.pump_stroke_len_in > 20) {
      errors.push("Pump stroke length must be between 0 and 20 in.");
    }
    if (input.pump_spm == null || input.pump_spm < 0 || input.pump_spm > 240) {
      errors.push("Pump SPM must be between 0 and 240.");
    }
    if (input.pump_efficiency_pct != null && (input.pump_efficiency_pct <= 0 || input.pump_efficiency_pct > 100)) {
      errors.push("Pump efficiency must be between 0 and 100%.");
    }
  }

  return errors;
}

// Core insert logic shared by the office server action and the offline-sync
// route handler used by rig-site clients (AS-02). Also deducts warehouse
// inventory for each product issued (RA-04) and writes an audit entry (AS-03).
export function saveDailyReport(input: DailyReportInput, meta: SaveMeta): { reportId: number } {
  const errors = validateReportInput(input, { source: meta.source });
  if (errors.length > 0) throw new Error(errors.join(" "));

  const db = getDb();
  const mudWeightPpg = input.mud_weight_ppg ?? 0;
  const retortWaterPct = input.retort_water_pct ?? 0;
  const retortOilPct = input.retort_oil_pct ?? 0;
  const activeVolBbl = input.active_vol_bbl ?? 0;

  const solids = computeSolids({ mudWeightPpg, retortWaterPct, retortOilPct });

  // When viscometer dial readings are supplied, they're the authoritative
  // source for PV/YP (derived, not manually entered) — see lib/rheology.ts.
  const rheology = computeRheology({
    dial600: input.dial_600,
    dial300: input.dial_300,
    dial200: input.dial_200,
    dial100: input.dial_100,
    dial6: input.dial_6,
    dial3: input.dial_3,
  });
  const pvCp = rheology ? rheology.pv : input.pv_cp;
  const ypLb100ft2 = rheology ? rheology.yp : input.yp_lb100ft2;

  // Hydraulics suite (TCA-05 full) — computed unconditionally (mirrors
  // solids/rheology above); each sub-block (pipe/bit/pump) degrades to null
  // when its inputs are missing, which is always the case for quick-entry.
  const pumpEfficiencyPctUsed = input.pump_efficiency_pct ?? 90;
  const hydraulics = computeHydraulics({
    flowRateGpm: input.flow_rate_gpm ?? 0,
    holeOrCasingIdIn: input.hole_size ?? 0,
    pipeOdIn: input.drill_pipe_od_in ?? 0,
    pipeIdIn: input.drill_pipe_id_in ?? 0,
    mudWeightPpg,
    pvCp: pvCp ?? 0,
    ypLb100ft2: ypLb100ft2 ?? 0,
    depthMdFt: input.depth_md ?? 0,
    depthTvdFt: input.depth_tvd,
    bitSizeIn: input.bit_size_in,
    nozzleSizes32nds: parseNozzleSizes32nds(input.nozzle_sizes_32nds),
    pumpLinerSizeIn: input.pump_liner_size_in,
    pumpStrokeLenIn: input.pump_stroke_len_in,
    pumpEfficiencyPct: pumpEfficiencyPctUsed,
    pumpSpm: input.pump_spm,
    standpipePressurePsi: input.standpipe_pressure_psi,
  });

  const usageRows: { productId: number; tankId: number | null; quantity: number; unitCost: number; totalCost: number }[] = [];
  let dailyCost = 0;
  for (const p of input.products) {
    if (!p.product_id || !p.quantity) continue;
    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(p.product_id) as
      | { unit_price: number; unit_weight_lb: number }
      | undefined;
    if (!product) continue;
    const totalCost = p.quantity * product.unit_price;
    dailyCost += totalCost;
    usageRows.push({
      productId: p.product_id,
      tankId: p.tank_id,
      quantity: p.quantity,
      unitCost: product.unit_price,
      totalCost,
    });
  }

  const prevReport = getLatestReportBefore(input.well_id, input.report_date);
  const cumulativeCost = (prevReport?.cumulative_cost ?? 0) + dailyCost;

  const insertReport = db.prepare(`
    INSERT INTO daily_reports (
      well_id, report_date, depth_md, depth_tvd, hole_size, mud_type, mud_system,
      mud_weight_ppg, funnel_viscosity_s, pv_cp, yp_lb100ft2, gel_10s, gel_10m,
      dial_600, dial_300, dial_200, dial_100, dial_6, dial_3,
      api_filtrate_ml, hthp_filtrate_ml, hthp_temp_f, cake_32in, ph, mbt_ppb, chlorides_mgl, calcium_mgl,
      electrical_stability_v, alkalinity_pom, excess_lime_ppb,
      retort_water_pct, retort_oil_pct, total_solids_pct, lgs_pct, hgs_pct, sand_pct,
      active_vol_bbl, reserve_vol_bbl, vol_built_bbl, vol_lost_bbl,
      daily_cost, cumulative_cost, remarks, status, source, created_by, created_by_role,
      flow_rate_gpm, standpipe_pressure_psi, drill_pipe_od_in, drill_pipe_id_in,
      bit_size_in, bit_type, nozzle_sizes_32nds,
      pump_liner_size_in, pump_stroke_len_in, pump_efficiency_pct, pump_spm,
      ecd_ppg, annular_pressure_loss_psi, pipe_pressure_loss_psi, bit_pressure_loss_psi,
      calculated_system_pressure_psi, calculated_pump_flow_gpm, surface_loss_diagnostic_psi,
      jet_velocity_fts, hydraulic_horsepower_bit
    ) VALUES (@well_id, @report_date, @depth_md, @depth_tvd, @hole_size, @mud_type, @mud_system,
      @mud_weight_ppg, @funnel_viscosity_s, @pv_cp, @yp_lb100ft2, @gel_10s, @gel_10m,
      @dial_600, @dial_300, @dial_200, @dial_100, @dial_6, @dial_3,
      @api_filtrate_ml, @hthp_filtrate_ml, @hthp_temp_f, @cake_32in, @ph, @mbt_ppb, @chlorides_mgl, @calcium_mgl,
      @electrical_stability_v, @alkalinity_pom, @excess_lime_ppb,
      @retort_water_pct, @retort_oil_pct, @total_solids_pct, @lgs_pct, @hgs_pct, @sand_pct,
      @active_vol_bbl, @reserve_vol_bbl, @vol_built_bbl, @vol_lost_bbl,
      @daily_cost, @cumulative_cost, @remarks, @status, @source, @created_by, @created_by_role,
      @flow_rate_gpm, @standpipe_pressure_psi, @drill_pipe_od_in, @drill_pipe_id_in,
      @bit_size_in, @bit_type, @nozzle_sizes_32nds,
      @pump_liner_size_in, @pump_stroke_len_in, @pump_efficiency_pct, @pump_spm,
      @ecd_ppg, @annular_pressure_loss_psi, @pipe_pressure_loss_psi, @bit_pressure_loss_psi,
      @calculated_system_pressure_psi, @calculated_pump_flow_gpm, @surface_loss_diagnostic_psi,
      @jet_velocity_fts, @hydraulic_horsepower_bit)
  `);

  let reportId: number;
  try {
    const result = insertReport.run({
      well_id: input.well_id,
      report_date: input.report_date,
      depth_md: input.depth_md,
      depth_tvd: input.depth_tvd,
      hole_size: input.hole_size,
      mud_type: input.mud_type,
      mud_system: input.mud_system,
      mud_weight_ppg: mudWeightPpg,
      funnel_viscosity_s: input.funnel_viscosity_s,
      pv_cp: pvCp,
      yp_lb100ft2: ypLb100ft2,
      gel_10s: input.gel_10s,
      gel_10m: input.gel_10m,
      dial_600: input.dial_600,
      dial_300: input.dial_300,
      dial_200: input.dial_200,
      dial_100: input.dial_100,
      dial_6: input.dial_6,
      dial_3: input.dial_3,
      api_filtrate_ml: input.api_filtrate_ml,
      hthp_filtrate_ml: input.hthp_filtrate_ml,
      hthp_temp_f: input.hthp_temp_f,
      cake_32in: input.cake_32in,
      ph: input.ph,
      mbt_ppb: input.mbt_ppb,
      chlorides_mgl: input.chlorides_mgl,
      calcium_mgl: input.calcium_mgl,
      electrical_stability_v: input.electrical_stability_v,
      alkalinity_pom: input.alkalinity_pom,
      excess_lime_ppb: input.excess_lime_ppb,
      retort_water_pct: retortWaterPct,
      retort_oil_pct: retortOilPct,
      total_solids_pct: solids.totalSolidsPct,
      lgs_pct: solids.lgsPct,
      hgs_pct: solids.hgsPct,
      sand_pct: input.sand_pct,
      active_vol_bbl: activeVolBbl,
      reserve_vol_bbl: input.reserve_vol_bbl,
      vol_built_bbl: input.vol_built_bbl,
      vol_lost_bbl: input.vol_lost_bbl,
      daily_cost: dailyCost,
      cumulative_cost: cumulativeCost,
      remarks: input.remarks,
      status: "Submitted",
      source: meta.source,
      created_by: meta.userName,
      created_by_role: meta.userRole,
      flow_rate_gpm: input.flow_rate_gpm,
      standpipe_pressure_psi: input.standpipe_pressure_psi,
      drill_pipe_od_in: input.drill_pipe_od_in,
      drill_pipe_id_in: input.drill_pipe_id_in,
      bit_size_in: input.bit_size_in,
      bit_type: input.bit_type,
      nozzle_sizes_32nds: input.nozzle_sizes_32nds,
      pump_liner_size_in: input.pump_liner_size_in,
      pump_stroke_len_in: input.pump_stroke_len_in,
      pump_efficiency_pct: hydraulics.pump ? pumpEfficiencyPctUsed : null,
      pump_spm: input.pump_spm,
      ecd_ppg: hydraulics.ecdPpg,
      annular_pressure_loss_psi: hydraulics.annularPressureLossPsi,
      pipe_pressure_loss_psi: hydraulics.pipePressureLossPsi,
      bit_pressure_loss_psi: hydraulics.bit?.pressureLossPsi ?? null,
      calculated_system_pressure_psi: hydraulics.calculatedSystemPressurePsi,
      calculated_pump_flow_gpm: hydraulics.pump?.calculatedFlowGpm ?? null,
      surface_loss_diagnostic_psi: hydraulics.surfaceLossDiagnosticPsi,
      jet_velocity_fts: hydraulics.bit?.jetVelocityFts ?? null,
      hydraulic_horsepower_bit: hydraulics.bit?.hhp ?? null,
    });
    reportId = Number(result.lastInsertRowid);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("UNIQUE")) {
      throw new Error(`A daily report for ${input.report_date} already exists for this well.`);
    }
    throw err;
  }

  const insertUsage = db.prepare(`
    INSERT INTO product_usage (daily_report_id, product_id, tank_id, quantity, unit_cost, total_cost, concentration_ppb)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const row of usageRows) {
    const prevUsage = getLatestUsageForProduct(input.well_id, row.productId, input.report_date);
    const product = db.prepare("SELECT unit_weight_lb FROM products WHERE id = ?").get(row.productId) as
      | { unit_weight_lb: number }
      | undefined;
    const productAddedLb = row.quantity * (product?.unit_weight_lb ?? 100);
    const concentration = computeConcentration({
      prevConcentrationPpb: prevUsage?.concentration_ppb ?? null,
      prevActiveVolBbl: prevReport?.active_vol_bbl ?? null,
      newActiveVolBbl: activeVolBbl,
      productAddedLb,
    });
    insertUsage.run(reportId, row.productId, row.tankId, row.quantity, row.unitCost, row.totalCost, concentration);

    adjustInventory(
      row.productId,
      "Issue",
      row.quantity,
      input.report_date,
      input.well_id,
      `Used on daily report #${reportId}`
    );
  }

  db.prepare(
    "INSERT INTO audit_log (user_name, user_role, action, entity_type, entity_id, summary) VALUES (?, ?, 'create', 'daily_report', ?, ?)"
  ).run(
    meta.userName,
    meta.userRole,
    reportId,
    `${meta.userName} (${meta.userRole}) submitted report for ${input.report_date} via ${meta.source}`
  );

  return { reportId };
}
