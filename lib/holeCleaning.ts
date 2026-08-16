// Cuttings-transport (hole-cleaning) model, replacing a flat ft/min
// rule-of-thumb with a physically-motivated transport-ratio calculation.
//
//   Cuttings generation rate (bbl/hr) = ROP(ft/hr) × hole cross-section(ft²) / 5.615
//   Slip velocity (Moore correlation, simplified quick-check form, ft/min):
//     Vs = 175 × sqrt( dp(in) × (SGs − SGf) / SGf )
//   Transport ratio = 1 − Vs / annularVelocity   (fraction of cuttings actually
//     carried upward; ≤0 means cuttings cannot be lifted — pack-off risk)
//   Hole angle derates the required transport ratio: the 30–60° range is the
//     hardest to clean (cuttings bed formation), so the "Good" threshold is
//     raised through that window and eases off approaching horizontal.
//
// A simplified field approximation — not a substitute for certified
// transport/ECD software or real-time cuttings monitoring.

export interface HoleCleaningInput {
  ropFtHr: number;
  holeDiameterIn: number;
  annularVelocityFtMin: number;
  mudWeightPpg: number;
  cuttingSizeIn: number;
  cuttingSg: number;
  holeAngleDeg: number;
}

export interface HoleCleaningResult {
  cuttingsGenRateBblHr: number;
  slipVelocityFtMin: number;
  transportRatio: number;
  requiredRatio: number;
  rating: "Good" | "Marginal" | "Poor";
}

const WATER_SG_REF = 8.345; // ppg per SG, for converting mud weight to SG

export function computeHoleCleaning(input: HoleCleaningInput): HoleCleaningResult {
  const { ropFtHr, holeDiameterIn, annularVelocityFtMin, mudWeightPpg, cuttingSizeIn, cuttingSg, holeAngleDeg } = input;

  const holeAreaFt2 = (Math.PI / 4) * (holeDiameterIn / 12) ** 2;
  const cuttingsGenRateBblHr = (ropFtHr * holeAreaFt2) / 5.615;

  const mudSg = mudWeightPpg / WATER_SG_REF;
  const slipVelocityFtMin = 175 * Math.sqrt(Math.max(0, (cuttingSizeIn * (cuttingSg - mudSg)) / Math.max(mudSg, 0.01)));

  const transportRatio = annularVelocityFtMin > 0 ? 1 - slipVelocityFtMin / annularVelocityFtMin : 0;

  // Required ratio rises through the 30-60° critical window, eases toward horizontal.
  let requiredRatio = 0.5;
  if (holeAngleDeg > 0 && holeAngleDeg <= 30) requiredRatio = 0.5 + (holeAngleDeg / 30) * 0.1;
  else if (holeAngleDeg > 30 && holeAngleDeg <= 60) requiredRatio = 0.6 + ((holeAngleDeg - 30) / 30) * 0.15;
  else if (holeAngleDeg > 60) requiredRatio = Math.max(0.55, 0.75 - ((holeAngleDeg - 60) / 30) * 0.2);

  let rating: HoleCleaningResult["rating"] = "Poor";
  if (transportRatio >= requiredRatio) rating = "Good";
  else if (transportRatio >= requiredRatio - 0.2) rating = "Marginal";

  return { cuttingsGenRateBblHr, slipVelocityFtMin, transportRatio, requiredRatio, rating };
}
