import ExcelJS from "exceljs";
import * as XLSX from "xlsx";

// Bulk directional-survey import: parses an uploaded CSV/ASCII text file, a
// modern .xlsx workbook, or a legacy .xls workbook into MD/Inc/Azi rows,
// server-side (not client-side like the well CSV importer) — .xlsx/.xls
// need a real parser, and both exceljs and xlsx are Node-first libraries
// whose browser bundles are a common source of bundler friction.
//
// SECURITY NOTE: `xlsx` (SheetJS) carries a known, unpatched high-severity
// advisory (prototype pollution + ReDoS) in the npm-registry release. It is
// used here ONLY for legacy .xls files, at the user's explicit, informed
// choice — real OGDCL deviation-survey exports are commonly still in this
// format and re-saving every one to .xlsx first was judged more friction
// than the (self-contained, single-request) risk was worth. .xlsx files use
// `exceljs` instead, which has no open high-severity advisory. This is a
// synchronous, CPU-bound parse — a Promise.race timeout cannot preempt it
// (Node is single-threaded), so the real mitigation for a hostile file would
// be running it in a worker thread with a hard kill timeout; not built here,
// noted for anyone hardening this beyond prototype use.
//
// Real files are messier than a clean header+data grid: title rows above the
// real header ("DEVIATION SURVEYS" / well name), multiple sheets where only
// one has data, and MD/TVD reported in metres rather than feet. This parser
// scans each sheet for a header row (rather than assuming row 0 is it),
// tries each sheet in a multi-sheet workbook until one matches, and converts
// MD to feet when the header says metres (the schema's md_ft columns are
// feet throughout — hydraulics, torque & drag, and every chart assume it).

export interface SurveyRow {
  md_ft: number;
  inc_deg: number;
  azi_deg: number;
}

const HEADER_SCAN_ROWS = 15; // real exports often have a few title rows first
const METERS_TO_FEET = 3.28084;

function isNumericCell(v: unknown): boolean {
  if (v == null || v === "") return false;
  return Number.isFinite(Number(v));
}

interface ColumnMap {
  md: number;
  inc: number;
  azi: number;
  mdUnit: "m" | "ft";
}

// Matches a header row's cells to MD/Inc/Azi column indices by case-
// insensitive substring, trying more specific keywords first — real files
// have real collisions: "Hole Size (Inch)" contains "inc", so a bare "inc"
// search alone would grab the wrong column whenever it appears before the
// real Inclination column. Longer/specific keywords are tried across every
// column first; only falls back to the short form if nothing matched.
function findByKeywords(lower: string[], keywords: string[]): number {
  for (const kw of keywords) {
    const idx = lower.findIndex((h) => h.includes(kw));
    if (idx !== -1) return idx;
  }
  return -1;
}

function findColumns(header: unknown[]): ColumnMap | null {
  const lower = header.map((h) => String(h ?? "").toLowerCase());
  const md = findByKeywords(lower, ["measured depth", "md"]);
  const inc = findByKeywords(lower, ["inclination", "inc"]);
  const azi = findByKeywords(lower, ["azimuth", "azi"]);
  if (md === -1 || inc === -1 || azi === -1) return null;
  const mdUnit: "m" | "ft" = /\(\s*m\s*\)/i.test(lower[md]) ? "m" : "ft";
  return { md, inc, azi, mdUnit };
}

// Number(null) and Number("") both evaluate to 0 — a valid finite number —
// which would silently turn a blank cell into a phantom zero-depth station.
// Blank cells must be treated as missing, not as 0.
function numOrNaN(v: unknown): number {
  if (v == null || v === "") return NaN;
  return Number(v);
}

function rowsFromDataRows(dataRows: unknown[][], cols: ColumnMap): SurveyRow[] {
  const mdFactor = cols.mdUnit === "m" ? METERS_TO_FEET : 1;
  const rows: SurveyRow[] = [];
  for (const row of dataRows) {
    if (!row || row.every((c) => c == null || c === "")) continue;
    const mdRaw = numOrNaN(row[cols.md]);
    const inc_deg = numOrNaN(row[cols.inc]);
    const azi_deg = numOrNaN(row[cols.azi]);
    if (!Number.isFinite(mdRaw) || !Number.isFinite(inc_deg) || !Number.isFinite(azi_deg)) continue;
    rows.push({ md_ft: mdRaw * mdFactor, inc_deg, azi_deg });
  }
  return rows;
}

// Scans a single sheet's grid for a header row within the first
// HEADER_SCAN_ROWS rows; falls back to headerless (assume row 0 is already
// data, MD/Inc/Azi column order) if none is found and the first row looks
// fully numeric. Returns null if the sheet doesn't look like survey data at
// all (e.g. an empty or unrelated sheet in a multi-sheet workbook).
function extractRowsFromSheet(grid: unknown[][]): SurveyRow[] | null {
  for (let i = 0; i < Math.min(grid.length, HEADER_SCAN_ROWS); i++) {
    const found = findColumns(grid[i]);
    if (found) return rowsFromDataRows(grid.slice(i + 1), found);
  }

  const firstRow = (grid[0] ?? []).filter((c) => c != null && c !== "");
  if (firstRow.length > 0 && firstRow.every(isNumericCell)) {
    return rowsFromDataRows(grid, { md: 0, inc: 1, azi: 2, mdUnit: "ft" });
  }
  return null;
}

function bestRowsAcrossSheets(grids: unknown[][][]): SurveyRow[] {
  for (const grid of grids) {
    const rows = extractRowsFromSheet(grid);
    if (rows && rows.length > 0) return rows;
  }
  throw new Error(
    'Could not find MD/Inc/Azi columns in any sheet. Expected column headers containing "MD", "Inc", and "Azi".'
  );
}

function parseDelimitedText(text: string): unknown[][] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const commaGrid = lines.map((l) => l.split(",").map((c) => c.trim()));
  if (commaGrid.length > 0 && commaGrid[0].length > 1) return commaGrid;

  // Fall back to whitespace-delimited (common for raw ASCII survey exports).
  return lines.map((l) => l.split(/\s+/).map((c) => c.trim()));
}

export async function parseSurveyFile(buffer: Buffer, filename: string): Promise<SurveyRow[]> {
  const ext = filename.toLowerCase().split(".").pop() ?? "";

  if (ext === "xls") {
    // See the SECURITY NOTE above — scoped to this branch only.
    const wb = XLSX.read(buffer, { type: "buffer" });
    const grids = wb.SheetNames.map((name) =>
      XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null }) as unknown[][]
    );
    return bestRowsAcrossSheets(grids);
  }

  if (ext === "xlsx") {
    const workbook = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await workbook.xlsx.load(buffer as any); // see lib/surveyImport.ts's exceljs Buffer-typing note below
    const grids = workbook.worksheets.map((sheet) => {
      const grid: unknown[][] = [];
      sheet.eachRow((row) => grid.push((row.values as unknown[]).slice(1))); // exceljs rows are 1-indexed
      return grid;
    });
    return bestRowsAcrossSheets(grids);
  }

  const text = buffer.toString("utf-8");
  const rows = extractRowsFromSheet(parseDelimitedText(text));
  if (!rows) {
    throw new Error(
      'Could not find MD/Inc/Azi columns in the header row. Expected column headers containing "MD", "Inc", and "Azi".'
    );
  }
  return rows;
}

// exceljs's bundled index.d.ts declares its own local `Buffer extends
// ArrayBuffer` shim (a known upstream typing bug) that doesn't structurally
// match the real Node Buffer type from @types/node — the `as any` above
// works around that; a real Buffer is exactly what .load() expects at
// runtime (verified: round-tripped a workbook through exceljs's own writer
// and this parser successfully read it back).
