import { PDFParse } from "pdf-parse";
import { pathToFileURL } from "node:url";
import path from "node:path";
import type {
  ExtractedCasing,
  ExtractedFormation,
  ExtractedMudProgram,
  WellProgramExtractionResult,
} from "./wellProgramTypes";

// pdf-parse (via pdfjs-dist) defaults GlobalWorkerOptions.workerSrc to the
// *relative* string "./pdf.worker.mjs" when it detects Node, expecting to
// run un-bundled next to its own index.cjs. Under Turbopack, this file gets
// bundled into .next/dev/server/chunks/ and the relative import 404s at
// runtime ("Setting up fake worker failed: Cannot find module
// '...chunks/pdf.worker.mjs'"). Fix: point the worker at its real on-disk
// path explicitly. Built from process.cwd() (same convention as
// lib/db.ts's DATA_DIR) rather than require.resolve()/createRequire —
// Turbopack statically intercepts those and fails to bundle a JSON
// resolve it can't map to a module, even though real Node resolution
// would succeed at runtime.
let workerConfigured = false;
function ensureWorkerConfigured() {
  if (workerConfigured) return;
  const workerPath = path.join(
    process.cwd(),
    "node_modules",
    "pdf-parse",
    "dist",
    "pdf-parse",
    "cjs",
    "pdf.worker.mjs"
  );
  PDFParse.setWorker(pathToFileURL(workerPath).href);
  workerConfigured = true;
}

// Free, local, text-only extraction. Unlike lib/surveyImport.ts's .xls/.xlsx
// parsing (which reads a real tabular file format), a PDF has no structural
// table markup — this is a best-effort heuristic scan over extracted text,
// expected to find nothing or only partial data on many real well program
// documents, and to find nothing at all on scanned/image-only PDFs (no text
// layer to extract). It always degrades to an empty, editable result rather
// than guessing — see lib/actions-wellprogram.ts, which routes every result
// through a review step before anything is saved.

const SECTION_SCAN_WINDOW = 400; // lines to search below a section header before giving up
const MAX_DATA_ROWS = 60;
const METERS_TO_FEET = 3.28084;
const SG_TO_PPG = 8.345; // specific gravity -> lb/gal (fresh water = 8.345 ppg = 1.0 SG)

const SECTION_HEADERS = {
  casing: /\bcasing\b/i,
  formation: /\b(formation|prognosis)\b/i,
  mud: /\bmud\s+program\b|\bdrilling\s+fluid\s+program\b/i,
};

// pdf-parse's getText() *can* insert a tab between text runs separated by a
// large horizontal gap on the page (its `cellSeparator`/`cellThreshold`
// options), which would approximate real table columns — but this wasn't
// observed to trigger reliably against a synthetic multi-column test PDF in
// this session (no sample real Well Program PDF was available to test
// against instead — see the plan's Context section). Handles both: a tab
// if one shows up, and a 2+-space run as the much more likely case in
// practice, matching plain fixed-width/monospace tabular text.
function splitCells(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim()).filter(Boolean);
  return line.split(/ {2,}/).map((c) => c.trim()).filter(Boolean);
}

// Handles plain numbers and the mixed-fraction sizes used for casing (e.g.
// "13 3/8" or "9 5/8").
function toNumber(cell: string | undefined): number | null {
  if (cell == null) return null;
  const cleaned = cell.replace(/,/g, "").trim();
  const mixed = cleaned.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = cleaned.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const n = Number(cleaned);
  return cleaned !== "" && Number.isFinite(n) ? n : null;
}

function findSectionStart(lines: string[], pattern: RegExp): number {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length < 80 && pattern.test(lines[i])) return i;
  }
  return -1;
}

interface ColSpec {
  key: string;
  keywords: string[];
  matcher?: (lowerCell: string) => boolean;
}

function matchHeaderCol(lowerCells: string[], spec: ColSpec): number {
  if (spec.matcher) return lowerCells.findIndex(spec.matcher);
  return lowerCells.findIndex((c) => spec.keywords.some((kw) => c.includes(kw)));
}

// Scans forward from a section header for a row whose cells match every
// required column keyword — mirrors lib/surveyImport.ts's findColumns, but
// over heuristically-split PDF text lines instead of real spreadsheet cells.
function findHeaderRow(
  lines: string[],
  start: number,
  specs: ColSpec[],
  requiredKeys: string[]
): { rowIndex: number; cols: Record<string, number> } | null {
  const end = Math.min(start + SECTION_SCAN_WINDOW, lines.length);
  for (let i = start; i < end; i++) {
    const cells = splitCells(lines[i]);
    if (cells.length < 2) continue;
    const lower = cells.map((c) => c.toLowerCase());
    const cols: Record<string, number> = {};
    for (const spec of specs) {
      const idx = matchHeaderCol(lower, spec);
      if (idx !== -1) cols[spec.key] = idx;
    }
    if (requiredKeys.every((k) => k in cols)) return { rowIndex: i, cols };
  }
  return null;
}

// Collects rows below a header until the next section header, a run of
// blank/unparseable lines, or a sane upper bound — same idea as
// lib/surveyImport.ts's data-row scan.
function collectDataRows(lines: string[], startIdx: number): string[][] {
  const rows: string[][] = [];
  let blankStreak = 0;
  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    if (line.length < 80 && Object.values(SECTION_HEADERS).some((p) => p.test(line))) break;
    const cells = splitCells(line);
    if (cells.length === 0) {
      if (++blankStreak >= 3) break;
      continue;
    }
    blankStreak = 0;
    rows.push(cells);
    if (rows.length >= MAX_DATA_ROWS) break;
  }
  return rows;
}

const CASING_COL_SPECS: ColSpec[] = [
  { key: "od", keywords: ["od", "hole size", "casing size", "size", "diameter"] },
  { key: "id", keywords: [], matcher: (l) => l === "id" || l.startsWith("id ") || l.includes("i.d") },
  { key: "weight", keywords: ["weight", "wt", "ppf", "lb/ft"] },
  { key: "grade", keywords: ["grade"] },
  { key: "top", keywords: ["from", "top depth"] },
  { key: "bottom", keywords: ["setting depth", "bottom depth", "to", "depth"] },
];

const CASING_TYPE_KEYWORDS = ["conductor", "surface", "intermediate", "production", "liner"];

function inferCasingType(cells: string[], od: number): string {
  for (const cell of cells) {
    const lower = cell.toLowerCase();
    const hit = CASING_TYPE_KEYWORDS.find((kw) => lower.includes(kw));
    if (hit) return hit[0].toUpperCase() + hit.slice(1);
  }
  return `${od}" casing`;
}

function extractCasingSection(lines: string[], sectionStart: number): ExtractedCasing[] {
  const header = findHeaderRow(lines, sectionStart, CASING_COL_SPECS, ["od"]);
  if (!header || (!("bottom" in header.cols) && !("top" in header.cols))) return [];

  const out: ExtractedCasing[] = [];
  for (const cells of collectDataRows(lines, header.rowIndex + 1)) {
    const od = toNumber(cells[header.cols.od]);
    if (od == null) continue;
    const bottom = header.cols.bottom != null ? toNumber(cells[header.cols.bottom]) : null;
    const top = header.cols.top != null ? toNumber(cells[header.cols.top]) : null;
    if (bottom == null && top == null) continue;
    const id = header.cols.id != null ? toNumber(cells[header.cols.id]) : null;

    out.push({
      type: inferCasingType(cells, od),
      od_in: od,
      id_in: id ?? od,
      weight_ppf: header.cols.weight != null ? toNumber(cells[header.cols.weight]) : null,
      grade: header.cols.grade != null ? cells[header.cols.grade]?.trim() || null : null,
      top_depth_ft: top ?? 0,
      bottom_depth_ft: bottom ?? top ?? 0,
    });
  }
  return out;
}

const FORMATION_COL_SPECS: ColSpec[] = [
  { key: "name", keywords: ["formation", "name"] },
  { key: "depth", keywords: ["top depth", "depth", "top md", "md"] },
  { key: "gradient", keywords: ["gradient", "pressure"] },
  { key: "remarks", keywords: ["remark", "note", "lithology", "comment"] },
];

function extractFormationSection(lines: string[], sectionStart: number): ExtractedFormation[] {
  const header = findHeaderRow(lines, sectionStart, FORMATION_COL_SPECS, ["name", "depth"]);
  if (!header) return [];

  const out: ExtractedFormation[] = [];
  for (const cells of collectDataRows(lines, header.rowIndex + 1)) {
    const name = cells[header.cols.name]?.trim();
    const depth = toNumber(cells[header.cols.depth]);
    if (!name || depth == null) continue;
    out.push({
      formation_name: name,
      top_depth_ft: depth,
      pressure_gradient_psift: header.cols.gradient != null ? toNumber(cells[header.cols.gradient]) : null,
      remarks: header.cols.remarks != null ? cells[header.cols.remarks]?.trim() || null : null,
    });
  }
  return out;
}

// Some real Well Program / Drilling Fluids Program documents have no
// separate formation-tops table at all — depths appear inline as
// "NAME @DEPTH M" fragments scattered through dense multi-column blocks
// (confirmed against a real OGDCL document: extractFormationSection found
// nothing on it, but this pattern picked up 14 correct formation/depth
// pairs). Names can come out with stray internal spaces from PDF kerning
// artifacts (e.g. "M IDDLE SA N D") — left as-is for the user to tidy up in
// the review UI rather than guessing a de-kerning fix.
const INLINE_FORMATION_RE = /^([A-Z][A-Z0-9 /.'()-]{2,40}?)\s*@\s*([\d,]+)\s*M\b/;

function extractInlineFormations(lines: string[]): ExtractedFormation[] {
  const seen = new Set<string>();
  const out: ExtractedFormation[] = [];
  for (const line of lines) {
    for (const cell of splitCells(line)) {
      const m = cell.match(INLINE_FORMATION_RE);
      if (!m) continue;
      const depthM = Number(m[2].replace(/,/g, ""));
      if (!Number.isFinite(depthM) || depthM <= 0) continue;
      const name = m[1].trim();
      const key = `${name.toLowerCase()}@${depthM}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        formation_name: name,
        top_depth_ft: Math.round(depthM * METERS_TO_FEET),
        pressure_gradient_psift: null,
        remarks: null,
      });
    }
  }
  return out;
}

interface KeywordMatch {
  value: number;
  line: string;
}

// Takes the first number *after* the keyword match on that line, not the
// last number on the whole line — real prose routinely has trailing
// numbers unrelated to the value being described (e.g. "total depth of
// 3060 m ... a design of 02 casing + 01 liner" — the last-number approach
// would grab "01"). detectMeters: if that number is immediately followed by
// a bare "m" (word boundary, not "mt"/"min"/etc — see the negative
// lookahead), treat it as metres and convert to feet — handles phrasing
// like "total depth of 3060 m" that a plain table-column parser (which
// knows a column's unit from its header) never sees. min: reject
// implausibly small matches — real drilling depths/costs are never single
// digits, and without this a stray unrelated number right after the
// keyword (e.g. a volume in an unrelated sentence containing "TD") gets
// mistaken for the real value.
function matchKeywordNumber(
  text: string,
  keywordPattern: RegExp,
  opts: { min?: number; detectMeters?: boolean } = {}
): KeywordMatch | null {
  for (const line of text.split("\n")) {
    const kwMatch = line.match(keywordPattern);
    if (!kwMatch) continue;
    // Strip parenthetical unit qualifiers before searching — e.g. "YP
    // (lb/100ft2) 30" would otherwise match the stray "100" inside the
    // unit label before ever reaching the real value "30".
    const afterKeyword = line.slice(kwMatch.index! + kwMatch[0].length).replace(/\([^)]*\)/g, "");
    const numMatch = afterKeyword.match(/-?[\d,]+(?:\.\d+)?/);
    if (!numMatch) continue;
    let n = Number(numMatch[0].replace(/,/g, ""));
    if (!Number.isFinite(n)) continue;
    if (opts.detectMeters) {
      const after = afterKeyword.slice(numMatch.index! + numMatch[0].length, numMatch.index! + numMatch[0].length + 3);
      if (/^\s*m(?![a-z])/i.test(after)) n *= METERS_TO_FEET;
    }
    if (opts.min != null && n < opts.min) continue;
    return { value: Math.round(n * 100) / 100, line };
  }
  return null;
}

// Tries patterns in priority order, returning the first one that produces a
// valid match anywhere in the document — lets a specific phrase ("total
// depth") win over a loose, collision-prone abbreviation ("TD", which also
// appears in unrelated sentences like "at TD pump 80 bbl...") without
// giving up entirely when only the loose form is present.
function matchKeywordNumberPriority(
  text: string,
  patterns: RegExp[],
  opts: { min?: number; detectMeters?: boolean } = {}
): KeywordMatch | null {
  for (const pattern of patterns) {
    const match = matchKeywordNumber(text, pattern, opts);
    if (match) return match;
  }
  return null;
}

function extractMudProgram(lines: string[]): ExtractedMudProgram | null {
  // Deliberately not windowed to a "mud program" section start: real
  // documents often mention the phrase early in throwaway prose (a TOC
  // entry, an intro sentence) well before the actual data, which would
  // wrongly cut the search window short and miss the real values further
  // down — confirmed against a real OGDCL document where the first match
  // was an unrelated intro sentence at line 30, hiding mud weight data that
  // didn't show up until line 500+.
  const text = lines.join("\n");

  const mwMatch = matchKeywordNumber(text, /mud\s*weight|weight\s*\(ppg\)|density/i);
  const pv = matchKeywordNumber(text, /\bplastic\s*viscosity\b|\bpv\b/i)?.value ?? null;
  const yp = matchKeywordNumber(text, /\byield\s*point\b|\byp\b/i)?.value ?? null;
  const depth = matchKeywordNumberPriority(
    text,
    [/(total|program|planned|estimated)\s+depth/i, /\btd\b/i],
    { min: 50, detectMeters: true }
  )?.value ?? null;
  const cost = matchKeywordNumber(text, /(total|estimated|planned)\s*(fluid\s*)?cost/i, { min: 1000 })?.value ?? null;

  // Real ppg mud weight is always well above 3 (fresh water alone is
  // 8.33 ppg) — a smaller value, or an explicit "SG" unit on the matched
  // line, means the document reported specific gravity instead (common in
  // OGDCL documents, e.g. "Mud Weight SG 1.05 - 1.15").
  let mw = mwMatch?.value ?? null;
  if (mw != null && (mw < 3 || /\bsg\b/i.test(mwMatch!.line))) {
    mw = Math.round(mw * SG_TO_PPG * 100) / 100;
  }

  if (mw == null && pv == null && yp == null && depth == null && cost == null) return null;
  return {
    planned_depth_ft: depth,
    planned_mud_weight_ppg: mw,
    planned_pv: pv,
    planned_yp: yp,
    planned_total_cost: cost,
    notes: null,
  };
}

export async function extractWellProgramFromPdf(buffer: Buffer): Promise<WellProgramExtractionResult> {
  const warnings: string[] = [];
  let fullText = "";

  try {
    ensureWorkerConfigured();
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    fullText = result.text;
    await parser.destroy();
  } catch (err) {
    warnings.push(`Could not read PDF text: ${err instanceof Error ? err.message : String(err)}`);
    return { formations: [], casing: [], mudProgram: null, warnings };
  }

  if (!fullText.trim()) {
    warnings.push(
      "No extractable text found in this PDF — it may be a scanned image with no text layer. Local extraction can't read scanned pages; try AI extraction instead."
    );
    return { formations: [], casing: [], mudProgram: null, warnings };
  }

  const lines = fullText.split(/\r?\n/).map((l) => l.trimEnd());
  const casingStart = findSectionStart(lines, SECTION_HEADERS.casing);
  const formationStart = findSectionStart(lines, SECTION_HEADERS.formation);

  const casing = casingStart !== -1 ? extractCasingSection(lines, casingStart) : [];
  let formations = formationStart !== -1 ? extractFormationSection(lines, formationStart) : [];
  const mudProgram = extractMudProgram(lines);

  if (casingStart === -1) warnings.push('No "Casing" section header found — add casing rows manually.');
  else if (casing.length === 0)
    warnings.push('Found a "Casing" section but could not identify a data table beneath it — add casing rows manually.');

  if (formations.length === 0) {
    // Fall back to scanning the whole document for inline "NAME @DEPTH M"
    // fragments — see extractInlineFormations for why this is needed.
    const inline = extractInlineFormations(lines);
    if (inline.length > 0) {
      formations = inline;
      warnings.push(
        `No formation-tops table found — picked up ${inline.length} formation(s) from inline "NAME @DEPTH" mentions instead. Names may have stray spacing from the PDF's text layer; check depths against the source document.`
      );
    } else if (formationStart === -1) {
      warnings.push('No "Formation"/"Prognosis" section header found — add formation tops manually.');
    } else {
      warnings.push('Found a formation section but could not identify a data table beneath it — add formation tops manually.');
    }
  }

  if (!mudProgram) {
    warnings.push("Could not identify mud program values (weight/PV/YP/depth/cost) — enter them manually.");
  } else {
    warnings.push(
      "Mud program values were extracted from prose/keyword matches, not a labeled table — double-check depth units (ft vs m) and mud weight units (ppg vs SG) against the source document before saving."
    );
  }

  return { formations, casing, mudProgram, warnings };
}
