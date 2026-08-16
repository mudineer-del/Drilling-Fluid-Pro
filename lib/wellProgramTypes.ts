// Shared result shape for both extraction paths (lib/pdfExtract.ts local
// parsing, lib/aiExtract.ts Claude API) so the staging UI in
// components/WellProgramExtraction.tsx can treat their output identically.

export interface ExtractedFormation {
  formation_name: string;
  top_depth_ft: number;
  pressure_gradient_psift: number | null;
  remarks: string | null;
}

export interface ExtractedCasing {
  type: string;
  od_in: number;
  id_in: number;
  weight_ppf: number | null;
  grade: string | null;
  top_depth_ft: number;
  bottom_depth_ft: number;
}

export interface ExtractedMudProgram {
  planned_depth_ft: number | null;
  planned_mud_weight_ppg: number | null;
  planned_pv: number | null;
  planned_yp: number | null;
  planned_total_cost: number | null;
  notes: string | null;
}

export interface WellProgramExtractionResult {
  formations: ExtractedFormation[];
  casing: ExtractedCasing[];
  mudProgram: ExtractedMudProgram | null;
  // Human-readable notes on what wasn't found / couldn't be parsed — shown
  // in the review UI so an empty section reads as "nothing detected, please
  // check manually" rather than looking like a silent failure.
  warnings: string[];
}
