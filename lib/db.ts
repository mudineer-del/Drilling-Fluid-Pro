import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

// Overridable via env so a deployment can point this at a mounted
// persistent volume (e.g. Railway/Render/Fly.io) instead of the app's own
// build directory, which is wiped/replaced on every deploy.
export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "drilling.db");

declare global {
  // eslint-disable-next-line no-var
  var __drillingDb: DatabaseSync | undefined;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wells (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      field TEXT,
      rig TEXT,
      status TEXT DEFAULT 'Active',
      spud_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT,
      unit TEXT DEFAULT 'sack',
      unit_weight_lb REAL DEFAULT 100,
      unit_price REAL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      report_date TEXT NOT NULL,
      depth_md REAL,
      depth_tvd REAL,
      hole_size REAL,
      mud_type TEXT,
      mud_system TEXT NOT NULL DEFAULT 'WBM',
      mud_weight_ppg REAL,
      funnel_viscosity_s REAL,
      pv_cp REAL,
      yp_lb100ft2 REAL,
      gel_10s REAL,
      gel_10m REAL,
      dial_600 REAL,
      dial_300 REAL,
      dial_200 REAL,
      dial_100 REAL,
      dial_6 REAL,
      dial_3 REAL,
      api_filtrate_ml REAL,
      hthp_filtrate_ml REAL,
      hthp_temp_f REAL,
      cake_32in REAL,
      ph REAL,
      mbt_ppb REAL,
      chlorides_mgl REAL,
      calcium_mgl REAL,
      electrical_stability_v REAL,
      alkalinity_pom REAL,
      excess_lime_ppb REAL,
      retort_water_pct REAL,
      retort_oil_pct REAL,
      total_solids_pct REAL,
      lgs_pct REAL,
      hgs_pct REAL,
      sand_pct REAL,
      active_vol_bbl REAL,
      reserve_vol_bbl REAL,
      vol_built_bbl REAL,
      vol_lost_bbl REAL,
      daily_cost REAL DEFAULT 0,
      cumulative_cost REAL DEFAULT 0,
      remarks TEXT,
      status TEXT NOT NULL DEFAULT 'Submitted',
      source TEXT NOT NULL DEFAULT 'office',
      erp_synced INTEGER NOT NULL DEFAULT 0,
      created_by TEXT,
      created_by_role TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      flow_rate_gpm REAL,
      standpipe_pressure_psi REAL,
      drill_pipe_od_in REAL,
      drill_pipe_id_in REAL,
      bit_size_in REAL,
      bit_type TEXT,
      nozzle_sizes_32nds TEXT,
      pump_liner_size_in REAL,
      pump_stroke_len_in REAL,
      pump_efficiency_pct REAL,
      pump_spm REAL,
      ecd_ppg REAL,
      annular_pressure_loss_psi REAL,
      pipe_pressure_loss_psi REAL,
      bit_pressure_loss_psi REAL,
      calculated_system_pressure_psi REAL,
      calculated_pump_flow_gpm REAL,
      surface_loss_diagnostic_psi REAL,
      jet_velocity_fts REAL,
      hydraulic_horsepower_bit REAL,
      UNIQUE(well_id, report_date)
    );

    CREATE TABLE IF NOT EXISTS product_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      daily_report_id INTEGER NOT NULL REFERENCES daily_reports(id),
      product_id INTEGER NOT NULL REFERENCES products(id),
      tank_id INTEGER REFERENCES tanks(id),
      quantity REAL NOT NULL,
      unit_cost REAL NOT NULL,
      total_cost REAL NOT NULL,
      concentration_ppb REAL
    );

    -- RBAC (simulated: role-switcher, no password auth)
    CREATE TABLE IF NOT EXISTS app_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL
    );

    -- Well-level access scoping for field roles (Site Mud Engineer, Service
    -- Company): restricts which wells a scoped user can see/act on.
    -- Management (head office) is unscoped (sees all wells).
    CREATE TABLE IF NOT EXISTS user_well_access (
      user_name TEXT NOT NULL,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      PRIMARY KEY (user_name, well_id)
    );

    -- Key/value app settings, e.g. Management's global Service Company
    -- access toggle (grant/withdraw access wholesale).
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    -- Audit trail (AS-03)
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT DEFAULT CURRENT_TIMESTAMP,
      user_name TEXT,
      user_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER,
      summary TEXT
    );

    -- Tubular master reference database (DFV-02)
    CREATE TABLE IF NOT EXISTS tubulars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      size_in REAL NOT NULL,
      weight_ppf REAL NOT NULL,
      grade TEXT NOT NULL,
      od_in REAL NOT NULL,
      id_in REAL NOT NULL,
      drift_in REAL
    );

    -- Wellbore schematic: casing/liner strings run per well (DFV-03)
    CREATE TABLE IF NOT EXISTS casing_strings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      seq INTEGER NOT NULL,
      type TEXT NOT NULL,
      od_in REAL NOT NULL,
      id_in REAL NOT NULL,
      weight_ppf REAL,
      grade TEXT,
      top_depth_ft REAL NOT NULL,
      bottom_depth_ft REAL NOT NULL,
      source TEXT NOT NULL DEFAULT 'actual'
    );

    -- Tank / volume setup per rig (DFV-04)
    CREATE TABLE IF NOT EXISTS tanks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'Active',
      capacity_bbl REAL NOT NULL,
      seq INTEGER DEFAULT 0
    );

    -- Fluid receiving / returning / transferring log (DFV-05)
    CREATE TABLE IF NOT EXISTS fluid_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      movement_date TEXT NOT NULL,
      type TEXT NOT NULL,
      from_location TEXT,
      to_location TEXT,
      volume_bbl REAL NOT NULL,
      remarks TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Warehouse / inventory management (RA-04)
    CREATE TABLE IF NOT EXISTS inventory (
      product_id INTEGER PRIMARY KEY REFERENCES products(id),
      qty_on_hand REAL NOT NULL DEFAULT 0,
      reorder_point REAL NOT NULL DEFAULT 0,
      warehouse_location TEXT
    );

    CREATE TABLE IF NOT EXISTS inventory_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      well_id INTEGER REFERENCES wells(id),
      type TEXT NOT NULL,
      qty REAL NOT NULL,
      txn_date TEXT NOT NULL,
      remarks TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- MSDS / digital document linkage (RA-05, AS-05)
    CREATE TABLE IF NOT EXISTS msds_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id),
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS well_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      uploaded_at TEXT DEFAULT CURRENT_TIMESTAMP,
      doc_type TEXT NOT NULL DEFAULT 'Other',
      file_path TEXT,
      mime_type TEXT,
      size_bytes INTEGER
    );

    -- Formation / offset well database (RA-03)
    CREATE TABLE IF NOT EXISTS formation_tops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      formation_name TEXT NOT NULL,
      top_depth_ft REAL NOT NULL,
      pressure_gradient_psift REAL,
      remarks TEXT,
      source TEXT NOT NULL DEFAULT 'actual'
    );

    -- Fluid program: planned targets vs actual (PRS-02)
    CREATE TABLE IF NOT EXISTS fluid_programs (
      well_id INTEGER PRIMARY KEY REFERENCES wells(id),
      planned_depth_ft REAL,
      planned_mud_weight_ppg REAL,
      planned_pv REAL,
      planned_yp REAL,
      planned_total_cost REAL,
      notes TEXT
    );

    -- Configurable approval workflow (AS-07)
    CREATE TABLE IF NOT EXISTS approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      daily_report_id INTEGER NOT NULL REFERENCES daily_reports(id),
      stage TEXT NOT NULL,
      actor_name TEXT,
      actor_role TEXT,
      comment TEXT,
      ts TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Threshold alerts (AS-04)
    CREATE TABLE IF NOT EXISTS thresholds (
      param_key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      min_value REAL,
      max_value REAL,
      unit TEXT
    );

    -- ERP / SAP integration sync log (AS-08, simulated)
    CREATE TABLE IF NOT EXISTS erp_sync_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT DEFAULT CURRENT_TIMESTAMP,
      report_count INTEGER NOT NULL,
      total_cost REAL NOT NULL,
      status TEXT NOT NULL,
      payload_summary TEXT
    );

    -- Saved search criteria (WDM-02)
    CREATE TABLE IF NOT EXISTS saved_searches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      query TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Directional survey stations (minimum-curvature TVD/N/E/DLS, torque & drag)
    CREATE TABLE IF NOT EXISTS directional_surveys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      md_ft REAL NOT NULL,
      inc_deg REAL NOT NULL,
      azi_deg REAL NOT NULL,
      UNIQUE(well_id, md_ft)
    );

    -- Daily action tracking / log (PRS-04)
    CREATE TABLE IF NOT EXISTS daily_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      action_date TEXT NOT NULL,
      action_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

function seed(db: DatabaseSync) {
  const wellCount = db.prepare("SELECT COUNT(*) as c FROM wells").get() as { c: number };
  if (wellCount.c > 0) return;

  const insertWell = db.prepare(
    "INSERT INTO wells (name, field, rig, status, spud_date) VALUES (?, ?, ?, ?, ?)"
  );
  const wells = [
    ["Gurgalot-1", "Gurgalot", "Rig-15", "Active", "2026-05-12"],
    ["Nashpa-7", "Nashpa", "Rig-42", "Active", "2026-06-01"],
    ["Chakar-3", "Chakar", "Rig-08", "Active", "2026-07-03"],
    ["Pasakhi-2", "Pasakhi", "Rig-21", "Suspended", "2026-03-20"],
    ["Sono-5", "Sono", "Rig-11", "Completed", "2026-01-15"],
  ];
  for (const w of wells) insertWell.run(...w);

  const insertProduct = db.prepare(
    "INSERT INTO products (name, category, unit, unit_weight_lb, unit_price) VALUES (?, ?, ?, ?, ?)"
  );
  const products: [string, string, string, number, number][] = [
    ["Bentonite", "Viscosifier", "sack", 100, 12.5],
    ["Barite", "Weighting Agent", "sack", 100, 9.0],
    ["Caustic Soda", "pH Control", "sack", 50, 22.0],
    ["PAC-R", "Filtration Control", "sack", 50, 65.0],
    ["XC Polymer", "Viscosifier", "sack", 55, 140.0],
    ["Soda Ash", "Calcium Treatment", "sack", 50, 18.0],
    ["Lime", "Alkalinity Control", "sack", 50, 10.0],
  ];
  for (const p of products) insertProduct.run(...p);

  const productIds = db.prepare("SELECT id, name FROM products").all() as { id: number; name: string }[];
  const insertInventory = db.prepare(
    "INSERT INTO inventory (product_id, qty_on_hand, reorder_point, warehouse_location) VALUES (?, ?, ?, ?)"
  );
  const inventoryStarts: Record<string, [number, number]> = {
    Bentonite: [220, 100],
    Barite: [480, 150],
    "Caustic Soda": [60, 40],
    "PAC-R": [35, 30],
    "XC Polymer": [18, 20],
    "Soda Ash": [50, 25],
    Lime: [45, 25],
  };
  for (const p of productIds) {
    const [qty, reorder] = inventoryStarts[p.name] ?? [50, 20];
    insertInventory.run(p.id, qty, reorder, "Main Warehouse - Karachi");
  }

  const insertMsds = db.prepare(
    "INSERT INTO msds_documents (product_id, title, url) VALUES (?, ?, ?)"
  );
  for (const p of productIds) {
    insertMsds.run(p.id, `${p.name} — Safety Data Sheet (Rev. 2025)`, "https://example-msds.internal/" + encodeURIComponent(p.name));
  }

  const insertUser = db.prepare("INSERT INTO app_users (name, role) VALUES (?, ?)");
  const users: [string, string][] = [
    ["Fazal Rahim", "Management"],
    ["Ali Raza", "SiteMudEngineer"],
    ["M&P Services Contractor", "ServiceCompany"],
    ["Drilling Fluids Manager", "Management"],
    ["Warehouse Officer", "Management"],
    ["System Admin", "Management"],
  ];
  for (const u of users) insertUser.run(...u);

  const wellByName = (name: string) => db.prepare("SELECT id FROM wells WHERE name = ?").get(name) as { id: number };
  const insertAccess = db.prepare("INSERT INTO user_well_access (user_name, well_id) VALUES (?, ?)");
  insertAccess.run("Ali Raza", wellByName("Gurgalot-1").id);
  insertAccess.run("Ali Raza", wellByName("Chakar-3").id);
  insertAccess.run("M&P Services Contractor", wellByName("Nashpa-7").id);

  db.prepare("INSERT INTO app_settings (key, value) VALUES (?, ?)").run("service_company_enabled", "1");

  const insertThreshold = db.prepare(
    "INSERT INTO thresholds (param_key, label, min_value, max_value, unit) VALUES (?, ?, ?, ?, ?)"
  );
  const thresholds: [string, string, number | null, number | null, string][] = [
    ["api_filtrate_ml", "API Filtrate", null, 8, "ml"],
    ["hthp_filtrate_ml", "HTHP Filtrate", null, 15, "ml"],
    ["sand_pct", "Sand Content", null, 1, "%"],
    ["ph", "pH", 9, 11.5, ""],
    ["total_solids_pct", "Total Solids", null, 25, "%"],
  ];
  for (const t of thresholds) insertThreshold.run(...t);

  const insertTubular = db.prepare(
    "INSERT INTO tubulars (category, size_in, weight_ppf, grade, od_in, id_in, drift_in) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  const tubulars: [string, number, number, string, number, number, number][] = [
    ["Conductor", 20, 94, "K-55", 20, 19.124, 18.936],
    ["Surface Casing", 13.375, 68, "K-55", 13.375, 12.415, 12.259],
    ["Intermediate Casing", 9.625, 47, "N-80", 9.625, 8.681, 8.525],
    ["Production Casing", 7, 29, "P-110", 7, 6.184, 6.059],
    ["Liner", 5, 18, "P-110", 5, 4.276, 4.151],
    ["Drill Pipe", 5, 19.5, "G-105", 5, 4.276, 4.15],
    ["Drill Collar", 6.5, 0, "AISI 4145H", 6.5, 2.8125, 2.75],
  ];
  for (const t of tubulars) insertTubular.run(...t);

  const well = db.prepare("SELECT id FROM wells WHERE name = ?").get("Gurgalot-1") as { id: number };

  const insertCasing = db.prepare(
    "INSERT INTO casing_strings (well_id, seq, type, od_in, id_in, weight_ppf, grade, top_depth_ft, bottom_depth_ft) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  const casingPlan: [number, string, number, number, number, string, number, number][] = [
    [1, "Conductor", 20, 19.124, 94, "K-55", 0, 100],
    [2, "Surface Casing", 13.375, 12.415, 68, "K-55", 0, 1200],
    [3, "Intermediate Casing", 9.625, 8.681, 47, "N-80", 0, 2600],
    [4, "Production Casing", 7, 6.184, 29, "P-110", 0, 3810],
  ];
  for (const c of casingPlan) insertCasing.run(well.id, ...c);

  const insertTank = db.prepare(
    "INSERT INTO tanks (well_id, name, type, capacity_bbl, seq) VALUES (?, ?, ?, ?, ?)"
  );
  const tankPlan: [string, string, number, number][] = [
    ["Active Pit 1", "Active", 350, 1],
    ["Active Pit 2", "Active", 350, 2],
    ["Reserve Pit", "Reserve", 400, 3],
    ["Slug Pit", "Slug", 120, 4],
  ];
  for (const t of tankPlan) insertTank.run(well.id, ...t);

  db.prepare(
    "INSERT INTO fluid_programs (well_id, planned_depth_ft, planned_mud_weight_ppg, planned_pv, planned_yp, planned_total_cost, notes) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(well.id, 3800, 9.7, 15, 19, 580000, "KCl-polymer system to TD. Target MW 9.6-9.8 ppg through the 12.25 in section.");

  const insertFormation = db.prepare(
    "INSERT INTO formation_tops (well_id, formation_name, top_depth_ft, pressure_gradient_psift, remarks) VALUES (?, ?, ?, ?, ?)"
  );
  const formations: [string, number, number, string][] = [
    ["Siwalik", 400, 0.433, "Unconsolidated, lost circulation risk"],
    ["Chinji", 1800, 0.445, "Shale, moderate reactivity"],
    ["Kamlial", 2900, 0.46, "Sandstone, minor gas shows expected"],
    ["Murree", 3600, 0.465, "Target reservoir interval"],
  ];
  for (const f of formations) insertFormation.run(well.id, ...f);

  const insertSurvey = db.prepare(
    "INSERT INTO directional_surveys (well_id, md_ft, inc_deg, azi_deg) VALUES (?, ?, ?, ?)"
  );
  const surveyPlan: [number, number, number][] = [
    [0, 0, 0],
    [500, 0, 0],
    [1000, 5, 45],
    [1500, 15, 48],
    [2000, 25, 50],
    [2500, 32, 50],
    [3000, 32, 51],
    [3500, 32, 50],
    [3810, 32, 50],
  ];
  for (const s of surveyPlan) insertSurvey.run(well.id, ...s);

  // Seed a short history of daily reports for Gurgalot-1 to demonstrate trends/reports.
  const insertReport = db.prepare(`
    INSERT INTO daily_reports (
      well_id, report_date, depth_md, depth_tvd, hole_size, mud_type,
      mud_weight_ppg, funnel_viscosity_s, pv_cp, yp_lb100ft2, gel_10s, gel_10m,
      api_filtrate_ml, hthp_filtrate_ml, cake_32in, ph, mbt_ppb, chlorides_mgl, calcium_mgl,
      retort_water_pct, retort_oil_pct, total_solids_pct, lgs_pct, hgs_pct, sand_pct,
      active_vol_bbl, reserve_vol_bbl, vol_built_bbl, vol_lost_bbl,
      daily_cost, cumulative_cost, remarks, status, source, created_by, created_by_role
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);

  const sample = [
    {
      date: "2026-08-10", depth_md: 3120, depth_tvd: 3080, hole: 12.25, type: "WBM - KCl Polymer",
      mw: 9.6, fv: 42, pv: 14, yp: 18, g10s: 6, g10m: 10, apiF: 6.2, hthp: 12.0, cake: 2,
      ph: 9.8, mbt: 12, cl: 18000, ca: 240, water: 82, oil: 0, sand: 0.5,
      activeVol: 850, reserveVol: 400, built: 20, lost: 15, dailyCost: 185000,
    },
    {
      date: "2026-08-11", depth_md: 3340, depth_tvd: 3295, hole: 12.25, type: "WBM - KCl Polymer",
      mw: 9.7, fv: 44, pv: 15, yp: 19, g10s: 6, g10m: 11, apiF: 6.0, hthp: 11.6, cake: 2,
      ph: 9.9, mbt: 13, cl: 18500, ca: 260, water: 80, oil: 0, sand: 0.6,
      activeVol: 860, reserveVol: 400, built: 15, lost: 12, dailyCost: 142000,
    },
    {
      date: "2026-08-12", depth_md: 3580, depth_tvd: 3530, hole: 12.25, type: "WBM - KCl Polymer",
      mw: 9.8, fv: 45, pv: 16, yp: 20, g10s: 7, g10m: 12, apiF: 5.8, hthp: 11.2, cake: 2,
      ph: 9.9, mbt: 14, cl: 19000, ca: 270, water: 79, oil: 0, sand: 0.6,
      activeVol: 865, reserveVol: 400, built: 10, lost: 10, dailyCost: 138000,
    },
    {
      date: "2026-08-13", depth_md: 3810, depth_tvd: 3755, hole: 12.25, type: "WBM - KCl Polymer",
      mw: 9.9, fv: 46, pv: 17, yp: 21, g10s: 7, g10m: 12, apiF: 5.6, hthp: 10.8, cake: 2,
      ph: 10.0, mbt: 14, cl: 19200, ca: 275, water: 78, oil: 0, sand: 0.7,
      activeVol: 870, reserveVol: 400, built: 10, lost: 8, dailyCost: 151000,
    },
  ];

  let cumulativeCost = 0;
  for (const r of sample) {
    const solidsFrac = (100 - r.water - r.oil) / 100;
    const waterFrac = r.water / 100;
    const oilFrac = r.oil / 100;
    let hgsFrac = (r.mw / 8.345 - waterFrac * 1.0 - oilFrac * 0.84 - solidsFrac * 2.6) / 1.6;
    hgsFrac = Math.max(0, Math.min(solidsFrac, hgsFrac));
    const lgsFrac = solidsFrac - hgsFrac;
    cumulativeCost += r.dailyCost;

    insertReport.run(
      well.id, r.date, r.depth_md, r.depth_tvd, r.hole, r.type,
      r.mw, r.fv, r.pv, r.yp, r.g10s, r.g10m,
      r.apiF, r.hthp, r.cake, r.ph, r.mbt, r.cl, r.ca,
      r.water, r.oil, solidsFrac * 100, lgsFrac * 100, hgsFrac * 100, r.sand,
      r.activeVol, r.reserveVol, r.built, r.lost,
      r.dailyCost, cumulativeCost, "Seed data for demonstration",
      "Approved", "office", "Ali Raza", "SiteMudEngineer"
    );
  }

  const insertAction = db.prepare(
    "INSERT INTO daily_actions (well_id, action_date, action_text, status) VALUES (?, ?, ?, ?)"
  );
  insertAction.run(well.id, "2026-08-13", "Monitor sand content — trending up, consider desander check.", "Open");
  insertAction.run(well.id, "2026-08-12", "Increase PAC-R addition rate to hold API filtrate under 6 ml.", "Done");

  db.prepare(
    "INSERT INTO fluid_movements (well_id, movement_date, type, from_location, to_location, volume_bbl, remarks) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(well.id, "2026-08-10", "Received", "Main Warehouse - Karachi", "Gurgalot-1 Active Pits", 200, "Initial mud system build");
}

// One-time role-model migration: collapses the old 6-role RBAC into the
// current 3-role model. Runs unconditionally (unlike seed(), which only
// fires on an empty DB) so an already-seeded dev database picks up the new
// role names in place. Idempotent — a no-op once app_users has been migrated.
function migrateRoles(db: DatabaseSync) {
  db.exec(`
    UPDATE app_users SET role = 'Management' WHERE role IN ('ChiefEngineer', 'Warehouse', 'Admin');
    UPDATE app_users SET role = 'SiteMudEngineer' WHERE role = 'RigMudEngineer';
    UPDATE app_users SET role = 'ServiceCompany' WHERE role = 'Contractor';
  `);
  db.prepare(
    "INSERT OR IGNORE INTO app_settings (key, value) VALUES ('service_company_enabled', '1')"
  ).run();
}

// Adds the hydraulics-suite columns to daily_reports on an already-existing
// DB file (CREATE TABLE IF NOT EXISTS above only helps fresh databases).
// PRAGMA table_info first, rather than try/catch on "duplicate column" —
// avoids matching a specific SQLite error string and won't silently swallow
// an unrelated failure.
const HYDRAULICS_COLUMNS: { name: string; ddl: string }[] = [
  { name: "flow_rate_gpm", ddl: "REAL" },
  { name: "standpipe_pressure_psi", ddl: "REAL" },
  { name: "drill_pipe_od_in", ddl: "REAL" },
  { name: "drill_pipe_id_in", ddl: "REAL" },
  { name: "bit_size_in", ddl: "REAL" },
  { name: "bit_type", ddl: "TEXT" },
  { name: "nozzle_sizes_32nds", ddl: "TEXT" },
  { name: "pump_liner_size_in", ddl: "REAL" },
  { name: "pump_stroke_len_in", ddl: "REAL" },
  { name: "pump_efficiency_pct", ddl: "REAL" },
  { name: "pump_spm", ddl: "REAL" },
  { name: "ecd_ppg", ddl: "REAL" },
  { name: "annular_pressure_loss_psi", ddl: "REAL" },
  { name: "pipe_pressure_loss_psi", ddl: "REAL" },
  { name: "bit_pressure_loss_psi", ddl: "REAL" },
  { name: "calculated_system_pressure_psi", ddl: "REAL" },
  { name: "calculated_pump_flow_gpm", ddl: "REAL" },
  { name: "surface_loss_diagnostic_psi", ddl: "REAL" },
  { name: "jet_velocity_fts", ddl: "REAL" },
  { name: "hydraulic_horsepower_bit", ddl: "REAL" },
];

function migrateHydraulicsColumns(db: DatabaseSync) {
  const existing = new Set(
    (db.prepare("PRAGMA table_info(daily_reports)").all() as { name: string }[]).map((r) => r.name)
  );
  for (const col of HYDRAULICS_COLUMNS) {
    if (!existing.has(col.name)) {
      db.exec(`ALTER TABLE daily_reports ADD COLUMN ${col.name} ${col.ddl}`);
    }
  }
}

// Adds the Master Log / Well Program upload columns to well_documents on an
// already-existing DB file. Same PRAGMA-first pattern as the hydraulics
// migration above.
const WELL_DOCUMENT_COLUMNS: { name: string; ddl: string }[] = [
  { name: "doc_type", ddl: "TEXT NOT NULL DEFAULT 'Other'" },
  { name: "file_path", ddl: "TEXT" },
  { name: "mime_type", ddl: "TEXT" },
  { name: "size_bytes", ddl: "INTEGER" },
];

function migrateWellDocumentColumns(db: DatabaseSync) {
  const existing = new Set(
    (db.prepare("PRAGMA table_info(well_documents)").all() as { name: string }[]).map((r) => r.name)
  );
  for (const col of WELL_DOCUMENT_COLUMNS) {
    if (!existing.has(col.name)) {
      db.exec(`ALTER TABLE well_documents ADD COLUMN ${col.name} ${col.ddl}`);
    }
  }
}

// One-time rebuild migration: adds UNIQUE(well_id, md_ft) to
// directional_surveys so a bulk survey import can upsert (re-importing a
// corrected file replaces stations at the same MD instead of duplicating
// them). SQLite can't ALTER a table to add a constraint in place, so this
// rebuilds the table — cheap here since it's a small per-well station list.
// Guarded by checking sqlite_master first so it only runs once.
function migrateSurveyUniqueConstraint(db: DatabaseSync) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'directional_surveys'")
    .get() as { sql: string } | undefined;
  if (!row || row.sql.includes("UNIQUE(well_id, md_ft)")) return;

  db.exec(`
    CREATE TABLE directional_surveys_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      well_id INTEGER NOT NULL REFERENCES wells(id),
      md_ft REAL NOT NULL,
      inc_deg REAL NOT NULL,
      azi_deg REAL NOT NULL,
      UNIQUE(well_id, md_ft)
    );
    INSERT OR IGNORE INTO directional_surveys_new (id, well_id, md_ft, inc_deg, azi_deg)
      SELECT id, well_id, md_ft, inc_deg, azi_deg FROM directional_surveys;
    DROP TABLE directional_surveys;
    ALTER TABLE directional_surveys_new RENAME TO directional_surveys;
  `);
}

// Adds the planned-vs-actual `source` column to casing_strings and
// formation_tops on an already-existing DB file — see the well-program
// extraction feature (Program tab writes source='planned', existing
// /schematic and /formations pages filter source='actual').
function migrateSourceColumns(db: DatabaseSync) {
  for (const table of ["casing_strings", "formation_tops"]) {
    const existing = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name)
    );
    if (!existing.has("source")) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN source TEXT NOT NULL DEFAULT 'actual'`);
    }
  }
}

function getDb(): DatabaseSync {
  if (global.__drillingDb) return global.__drillingDb;

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  seed(db);
  migrateRoles(db);
  migrateHydraulicsColumns(db);
  migrateWellDocumentColumns(db);
  migrateSurveyUniqueConstraint(db);
  migrateSourceColumns(db);
  global.__drillingDb = db;
  return db;
}

export default getDb;
