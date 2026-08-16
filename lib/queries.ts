import getDb from "./db";

// node:sqlite rows are not plain objects (RSC can't serialize them to Client
// Components), so every read is copied into a plain object/array before use.
function toPlain<T>(row: T): T {
  return { ...row } as T;
}
function toPlainList<T>(rows: T[]): T[] {
  return rows.map(toPlain);
}

export interface Well {
  id: number;
  name: string;
  field: string | null;
  rig: string | null;
  status: string;
  spud_date: string | null;
}

export interface Product {
  id: number;
  name: string;
  category: string | null;
  unit: string;
  unit_weight_lb: number;
  unit_price: number;
}

export interface DailyReport {
  id: number;
  well_id: number;
  report_date: string;
  depth_md: number | null;
  depth_tvd: number | null;
  hole_size: number | null;
  mud_type: string | null;
  mud_system: string;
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
  total_solids_pct: number | null;
  lgs_pct: number | null;
  hgs_pct: number | null;
  sand_pct: number | null;
  active_vol_bbl: number | null;
  reserve_vol_bbl: number | null;
  vol_built_bbl: number | null;
  vol_lost_bbl: number | null;
  daily_cost: number | null;
  cumulative_cost: number | null;
  remarks: string | null;
  status: string;
  source: string;
  erp_synced: number;
  created_by: string | null;
  created_by_role: string | null;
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
  ecd_ppg: number | null;
  annular_pressure_loss_psi: number | null;
  pipe_pressure_loss_psi: number | null;
  bit_pressure_loss_psi: number | null;
  calculated_system_pressure_psi: number | null;
  calculated_pump_flow_gpm: number | null;
  surface_loss_diagnostic_psi: number | null;
  jet_velocity_fts: number | null;
  hydraulic_horsepower_bit: number | null;
}

export interface ProductUsage {
  id: number;
  daily_report_id: number;
  product_id: number;
  product_name: string;
  unit: string;
  tank_id: number | null;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  concentration_ppb: number | null;
}

export function getWells(search?: string): Well[] {
  const db = getDb();
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    return toPlainList(
      db
        .prepare(
          "SELECT * FROM wells WHERE name LIKE ? OR field LIKE ? OR rig LIKE ? ORDER BY name"
        )
        .all(term, term, term) as unknown as Well[]
    );
  }
  return toPlainList(db.prepare("SELECT * FROM wells ORDER BY name").all() as unknown as Well[]);
}

export function getWell(id: number): Well | undefined {
  const db = getDb();
  const row = db.prepare("SELECT * FROM wells WHERE id = ?").get(id) as Well | undefined;
  return row && toPlain(row);
}

export function getReportsForWell(wellId: number): DailyReport[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM daily_reports WHERE well_id = ? ORDER BY report_date ASC")
      .all(wellId) as unknown as DailyReport[]
  );
}

export function getLatestReportBefore(wellId: number, beforeDate?: string): DailyReport | undefined {
  const db = getDb();
  const row = beforeDate
    ? (db
        .prepare(
          "SELECT * FROM daily_reports WHERE well_id = ? AND report_date < ? ORDER BY report_date DESC LIMIT 1"
        )
        .get(wellId, beforeDate) as DailyReport | undefined)
    : (db
        .prepare("SELECT * FROM daily_reports WHERE well_id = ? ORDER BY report_date DESC LIMIT 1")
        .get(wellId) as DailyReport | undefined);
  return row && toPlain(row);
}

export function getReport(id: number): DailyReport | undefined {
  const db = getDb();
  const row = db.prepare("SELECT * FROM daily_reports WHERE id = ?").get(id) as
    | DailyReport
    | undefined;
  return row && toPlain(row);
}

export function getProductUsageForReport(reportId: number): ProductUsage[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare(
        `SELECT pu.*, p.name as product_name, p.unit as unit
         FROM product_usage pu JOIN products p ON p.id = pu.product_id
         WHERE pu.daily_report_id = ?`
      )
      .all(reportId) as unknown as ProductUsage[]
  );
}

export function getProductUsageWithTank(
  reportId: number
): (ProductUsage & { tank_name: string | null })[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare(
        `SELECT pu.*, p.name as product_name, p.unit as unit, t.name as tank_name
         FROM product_usage pu
         JOIN products p ON p.id = pu.product_id
         LEFT JOIN tanks t ON t.id = pu.tank_id
         WHERE pu.daily_report_id = ?`
      )
      .all(reportId) as unknown as (ProductUsage & { tank_name: string | null })[]
  );
}

export function getLatestUsageForProduct(
  wellId: number,
  productId: number,
  beforeDate: string
): { concentration_ppb: number; report_date: string } | undefined {
  const db = getDb();
  return db
    .prepare(
      `SELECT pu.concentration_ppb, dr.report_date
       FROM product_usage pu
       JOIN daily_reports dr ON dr.id = pu.daily_report_id
       WHERE dr.well_id = ? AND pu.product_id = ? AND dr.report_date < ?
       ORDER BY dr.report_date DESC LIMIT 1`
    )
    .get(wellId, productId, beforeDate) as { concentration_ppb: number; report_date: string } | undefined;
}

export function getProducts(): Product[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM products ORDER BY name").all() as unknown as Product[]
  );
}

export function getProduct(id: number): Product | undefined {
  const db = getDb();
  const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id) as Product | undefined;
  return row && toPlain(row);
}

// ---------------------------------------------------------------------------
// Tubular database (DFV-02) & wellbore schematic (DFV-03)
// ---------------------------------------------------------------------------

export interface Tubular {
  id: number;
  category: string;
  size_in: number;
  weight_ppf: number;
  grade: string;
  od_in: number;
  id_in: number;
  drift_in: number | null;
}

export function getTubulars(): Tubular[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM tubulars ORDER BY size_in DESC").all() as unknown as Tubular[]
  );
}

export interface CasingString {
  id: number;
  well_id: number;
  seq: number;
  type: string;
  od_in: number;
  id_in: number;
  weight_ppf: number | null;
  grade: string | null;
  top_depth_ft: number;
  bottom_depth_ft: number;
  source: string;
}

// source is required (not optional/defaulted) so every call site states
// explicitly whether it wants as-run casing or the extracted well-program
// plan — once planned rows exist, an unfiltered query would silently mix
// the two into one schematic.
export function getCasingStrings(wellId: number, source: "actual" | "planned"): CasingString[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM casing_strings WHERE well_id = ? AND source = ? ORDER BY seq ASC")
      .all(wellId, source) as unknown as CasingString[]
  );
}

// ---------------------------------------------------------------------------
// Tank / volume setup (DFV-04)
// ---------------------------------------------------------------------------

export interface Tank {
  id: number;
  well_id: number;
  name: string;
  type: string;
  capacity_bbl: number;
  seq: number;
}

export function getTanksForWell(wellId: number): Tank[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM tanks WHERE well_id = ? ORDER BY seq ASC").all(wellId) as unknown as Tank[]
  );
}

// ---------------------------------------------------------------------------
// Fluid receiving / returning / transferring (DFV-05)
// ---------------------------------------------------------------------------

export interface FluidMovement {
  id: number;
  well_id: number;
  movement_date: string;
  type: string;
  from_location: string | null;
  to_location: string | null;
  volume_bbl: number;
  remarks: string | null;
}

export function getFluidMovements(wellId: number): FluidMovement[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM fluid_movements WHERE well_id = ? ORDER BY movement_date DESC, id DESC")
      .all(wellId) as unknown as FluidMovement[]
  );
}

// ---------------------------------------------------------------------------
// Warehouse / inventory (RA-04)
// ---------------------------------------------------------------------------

export interface InventoryRow {
  product_id: number;
  product_name: string;
  unit: string;
  qty_on_hand: number;
  reorder_point: number;
  warehouse_location: string | null;
}

export function getInventory(): InventoryRow[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare(
        `SELECT i.product_id, p.name as product_name, p.unit as unit, i.qty_on_hand, i.reorder_point, i.warehouse_location
         FROM inventory i JOIN products p ON p.id = i.product_id
         ORDER BY p.name`
      )
      .all() as unknown as InventoryRow[]
  );
}

export function getLowStockInventory(): InventoryRow[] {
  return getInventory().filter((i) => i.qty_on_hand <= i.reorder_point);
}

export interface InventoryTransaction {
  id: number;
  product_id: number;
  product_name: string;
  well_id: number | null;
  well_name: string | null;
  type: string;
  qty: number;
  txn_date: string;
  remarks: string | null;
}

export function getInventoryTransactions(limit = 100): InventoryTransaction[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare(
        `SELECT it.id, it.product_id, p.name as product_name, it.well_id, w.name as well_name,
                it.type, it.qty, it.txn_date, it.remarks
         FROM inventory_transactions it
         JOIN products p ON p.id = it.product_id
         LEFT JOIN wells w ON w.id = it.well_id
         ORDER BY it.id DESC LIMIT ?`
      )
      .all(limit) as unknown as InventoryTransaction[]
  );
}

// ---------------------------------------------------------------------------
// MSDS / digital document linkage (RA-05, AS-05)
// ---------------------------------------------------------------------------

export interface MsdsDocument {
  id: number;
  product_id: number;
  title: string;
  url: string;
  uploaded_at: string;
}

export function getMsdsForProduct(productId: number): MsdsDocument[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM msds_documents WHERE product_id = ? ORDER BY id DESC")
      .all(productId) as unknown as MsdsDocument[]
  );
}

export interface WellDocument {
  id: number;
  well_id: number;
  title: string;
  url: string;
  uploaded_at: string;
  doc_type: string;
  file_path: string | null;
  mime_type: string | null;
  size_bytes: number | null;
}

export function getWellDocuments(wellId: number): WellDocument[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM well_documents WHERE well_id = ? ORDER BY id DESC")
      .all(wellId) as unknown as WellDocument[]
  );
}

// ---------------------------------------------------------------------------
// Formation / offset well database (RA-03)
// ---------------------------------------------------------------------------

export interface FormationTop {
  id: number;
  well_id: number;
  formation_name: string;
  top_depth_ft: number;
  pressure_gradient_psift: number | null;
  remarks: string | null;
  source: string;
}

export function getFormationTops(wellId: number, source: "actual" | "planned"): FormationTop[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM formation_tops WHERE well_id = ? AND source = ? ORDER BY top_depth_ft ASC")
      .all(wellId, source) as unknown as FormationTop[]
  );
}

// ---------------------------------------------------------------------------
// Fluid program: planned vs actual (PRS-02)
// ---------------------------------------------------------------------------

export interface FluidProgram {
  well_id: number;
  planned_depth_ft: number | null;
  planned_mud_weight_ppg: number | null;
  planned_pv: number | null;
  planned_yp: number | null;
  planned_total_cost: number | null;
  notes: string | null;
}

export function getFluidProgram(wellId: number): FluidProgram | undefined {
  const db = getDb();
  const row = db.prepare("SELECT * FROM fluid_programs WHERE well_id = ?").get(wellId) as
    | FluidProgram
    | undefined;
  return row && toPlain(row);
}

// ---------------------------------------------------------------------------
// Configurable approval workflow (AS-07)
// ---------------------------------------------------------------------------

export interface Approval {
  id: number;
  daily_report_id: number;
  stage: string;
  actor_name: string | null;
  actor_role: string | null;
  comment: string | null;
  ts: string;
}

export function getApprovalsForReport(reportId: number): Approval[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM approvals WHERE daily_report_id = ? ORDER BY id ASC")
      .all(reportId) as unknown as Approval[]
  );
}

// ---------------------------------------------------------------------------
// Threshold alerts (AS-04)
// ---------------------------------------------------------------------------

export interface Threshold {
  param_key: string;
  label: string;
  min_value: number | null;
  max_value: number | null;
  unit: string | null;
}

export function getThresholds(): Threshold[] {
  const db = getDb();
  return toPlainList(db.prepare("SELECT * FROM thresholds ORDER BY label").all() as unknown as Threshold[]);
}

export interface ThresholdBreach {
  paramKey: string;
  label: string;
  value: number;
  min: number | null;
  max: number | null;
  unit: string;
}

export function checkThresholdBreaches(report: DailyReport): ThresholdBreach[] {
  const thresholds = getThresholds();
  const values: Record<string, number | null> = {
    api_filtrate_ml: report.api_filtrate_ml,
    hthp_filtrate_ml: report.hthp_filtrate_ml,
    sand_pct: report.sand_pct,
    ph: report.ph,
    total_solids_pct: report.total_solids_pct,
  };
  const breaches: ThresholdBreach[] = [];
  for (const t of thresholds) {
    const v = values[t.param_key];
    if (v == null) continue;
    if ((t.min_value != null && v < t.min_value) || (t.max_value != null && v > t.max_value)) {
      breaches.push({
        paramKey: t.param_key,
        label: t.label,
        value: v,
        min: t.min_value,
        max: t.max_value,
        unit: t.unit ?? "",
      });
    }
  }
  return breaches;
}

export function getOverdueWells(): Well[] {
  const db = getDb();
  const wells = getWells().filter((w) => w.status === "Active");
  const today = new Date();
  return wells.filter((w) => {
    const latest = getLatestReportBefore(w.id);
    if (!latest) return true;
    const daysSince = (today.getTime() - new Date(latest.report_date).getTime()) / 86400000;
    return daysSince > 1.5;
  });
}

// ---------------------------------------------------------------------------
// ERP / SAP integration sync log (AS-08, simulated)
// ---------------------------------------------------------------------------

export interface ErpSyncEntry {
  id: number;
  ts: string;
  report_count: number;
  total_cost: number;
  status: string;
  payload_summary: string | null;
}

export function getErpSyncLog(limit = 50): ErpSyncEntry[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM erp_sync_log ORDER BY id DESC LIMIT ?").all(limit) as unknown as ErpSyncEntry[]
  );
}

export function getUnsyncedReports(): DailyReport[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM daily_reports WHERE erp_synced = 0").all() as unknown as DailyReport[]
  );
}

// ---------------------------------------------------------------------------
// Saved search criteria (WDM-02)
// ---------------------------------------------------------------------------

export interface SavedSearch {
  id: number;
  name: string;
  query: string;
  created_at: string;
}

export function getSavedSearches(): SavedSearch[] {
  const db = getDb();
  return toPlainList(
    db.prepare("SELECT * FROM saved_searches ORDER BY id DESC").all() as unknown as SavedSearch[]
  );
}

// ---------------------------------------------------------------------------
// Daily action tracking (PRS-04)
// ---------------------------------------------------------------------------

export interface DailyAction {
  id: number;
  well_id: number;
  action_date: string;
  action_text: string;
  status: string;
}

export function getDailyActions(wellId: number): DailyAction[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM daily_actions WHERE well_id = ? ORDER BY id DESC")
      .all(wellId) as unknown as DailyAction[]
  );
}

// ---------------------------------------------------------------------------
// App users (role directory, RBAC support)
// ---------------------------------------------------------------------------

export interface AppUser {
  id: number;
  name: string;
  role: string;
}

export function getAppUsers(): AppUser[] {
  const db = getDb();
  return toPlainList(db.prepare("SELECT * FROM app_users ORDER BY name").all() as unknown as AppUser[]);
}

// ---------------------------------------------------------------------------
// Directional survey stations
// ---------------------------------------------------------------------------

export interface SurveyStationRow {
  id: number;
  well_id: number;
  md_ft: number;
  inc_deg: number;
  azi_deg: number;
}

export function getSurveyStations(wellId: number): SurveyStationRow[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare("SELECT * FROM directional_surveys WHERE well_id = ? ORDER BY md_ft ASC")
      .all(wellId) as unknown as SurveyStationRow[]
  );
}

// ---------------------------------------------------------------------------
// Recap: reports within a date range, for a given well (PRS-01/03)
// ---------------------------------------------------------------------------

export function getReportsInRange(wellId: number, start: string, end: string): DailyReport[] {
  const db = getDb();
  return toPlainList(
    db
      .prepare(
        "SELECT * FROM daily_reports WHERE well_id = ? AND report_date BETWEEN ? AND ? ORDER BY report_date ASC"
      )
      .all(wellId, start, end) as unknown as DailyReport[]
  );
}
