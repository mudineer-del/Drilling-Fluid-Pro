import Anthropic, { toFile } from "@anthropic-ai/sdk";
import fs from "node:fs";
import type { WellProgramExtractionResult } from "./wellProgramTypes";

// AI-powered extraction via the Claude API. Unlike lib/pdfExtract.ts (text
// only), Claude's PDF handling processes both embedded text and page
// images, so this has a real chance of working on scanned/image-heavy well
// program pages that the local path can't read at all — not guaranteed,
// still depends on scan/layout quality, and still always routes through the
// review UI before anything is saved (see lib/actions-wellprogram.ts).
//
// Uses the Files API (not inline base64) because stored well-program PDFs
// can be up to ~200MB, past the 32MB base64 direct-embed limit for a
// `document` content block; the Files API allows up to 500MB.
//
// NOTE: this path could not be smoke-tested in this session — no
// ANTHROPIC_API_KEY / `ant auth login` credential was available in this
// environment. It was written strictly against the documented SDK types
// (verified against node_modules/@anthropic-ai/sdk's own .d.ts — BetaOutputConfig,
// BetaJSONOutputFormat, files.upload/messages.create) and fails gracefully
// (see the try/catch below) rather than crashing if something about the
// live response shape differs from what's documented. Try it once a real
// key is configured, and fix forward if needed.

const FILES_API_BETA = "files-api-2025-04-14";
const MODEL = "claude-opus-5";

// additionalProperties:false + every optional field listed in `required`
// with a nullable type is required by structured outputs (see the
// claude-api skill's "JSON Schema Limitations" — no minLength/maxLength,
// no numeric constraints, no unlisted optional fields).
const EXTRACTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    formations: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          formation_name: { type: "string" },
          top_depth_ft: { type: "number" },
          pressure_gradient_psift: { type: ["number", "null"] },
          remarks: { type: ["string", "null"] },
        },
        required: ["formation_name", "top_depth_ft", "pressure_gradient_psift", "remarks"],
      },
    },
    casing: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          type: { type: "string" },
          od_in: { type: "number" },
          id_in: { type: "number" },
          weight_ppf: { type: ["number", "null"] },
          grade: { type: ["string", "null"] },
          top_depth_ft: { type: "number" },
          bottom_depth_ft: { type: "number" },
        },
        required: ["type", "od_in", "id_in", "weight_ppf", "grade", "top_depth_ft", "bottom_depth_ft"],
      },
    },
    mud_program: {
      type: ["object", "null"],
      additionalProperties: false,
      properties: {
        planned_depth_ft: { type: ["number", "null"] },
        planned_mud_weight_ppg: { type: ["number", "null"] },
        planned_pv: { type: ["number", "null"] },
        planned_yp: { type: ["number", "null"] },
        planned_total_cost: { type: ["number", "null"] },
        notes: { type: ["string", "null"] },
      },
      required: [
        "planned_depth_ft",
        "planned_mud_weight_ppg",
        "planned_pv",
        "planned_yp",
        "planned_total_cost",
        "notes",
      ],
    },
  },
  required: ["formations", "casing", "mud_program"],
} as const;

const EXTRACTION_PROMPT = `You are extracting planning data from an oil & gas well program / drilling program document for a drilling fluids management system.

Extract three things:
1. Casing design (casing/liner program): each string's type (conductor/surface/intermediate/production/liner), OD in inches, ID in inches, weight in lb/ft, grade, and top/bottom (setting) depth in feet.
2. Formation tops / prognosis: formation name, expected top depth in feet, pore/pressure gradient in psi/ft if given, and any remarks/lithology notes.
3. Mud program targets: planned total depth (ft), planned mud weight (ppg), planned PV, planned YP, planned total fluid cost, and any general notes.

Only extract values that are actually stated in the document. Use null for any field that isn't present rather than guessing or estimating. If a whole section (casing, formations, or mud program) isn't in the document at all, return an empty array for it (or null for mud_program). Convert metric units (metres, kg/m3, etc.) to the requested imperial units (feet, ppg, psi/ft) if the source document uses metric.`;

function hasCredentials(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

function emptyResult(warning: string): WellProgramExtractionResult {
  return { formations: [], casing: [], mudProgram: null, warnings: [warning] };
}

export async function extractWellProgramWithAI(filePath: string, fileName: string): Promise<WellProgramExtractionResult> {
  if (!hasCredentials()) {
    return emptyResult(
      "AI extraction requires ANTHROPIC_API_KEY to be configured in the server environment (see .env.example). Use local extraction instead, or add the key and try again."
    );
  }

  const client = new Anthropic();
  let uploadedFileId: string | null = null;

  try {
    const uploaded = await client.beta.files.upload({
      file: await toFile(fs.createReadStream(filePath), fileName, { type: "application/pdf" }),
      betas: [FILES_API_BETA],
    });
    uploadedFileId = uploaded.id;

    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: [FILES_API_BETA],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: EXTRACTION_PROMPT },
            {
              type: "document",
              source: { type: "file", file_id: uploaded.id },
              title: fileName,
            },
          ],
        },
      ],
      output_config: { format: { type: "json_schema", schema: EXTRACTION_SCHEMA } },
    });

    const textBlock = response.content.find(
      (b): b is Anthropic.Beta.BetaTextBlock => b.type === "text"
    );
    if (!textBlock) return emptyResult("AI extraction returned no text output.");

    let parsed: {
      formations?: WellProgramExtractionResult["formations"];
      casing?: WellProgramExtractionResult["casing"];
      mud_program?: WellProgramExtractionResult["mudProgram"];
    };
    try {
      parsed = JSON.parse(textBlock.text);
    } catch {
      return emptyResult("AI extraction returned output that could not be parsed as JSON.");
    }

    return {
      formations: parsed.formations ?? [],
      casing: parsed.casing ?? [],
      mudProgram: parsed.mud_program ?? null,
      warnings: [],
    };
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      return emptyResult("AI extraction failed: invalid ANTHROPIC_API_KEY.");
    }
    const message = err instanceof Error ? err.message : String(err);
    return emptyResult(`AI extraction failed: ${message}`);
  } finally {
    if (uploadedFileId) {
      try {
        await client.beta.files.delete(uploadedFileId, { betas: [FILES_API_BETA] });
      } catch {
        // best-effort cleanup only — an orphaned file in Anthropic's storage
        // isn't worth failing the whole extraction over
      }
    }
  }
}
