// Simplified engineering approximations for prototype/demo purposes.
// Solids split follows the API RP 13B-1 retort-analysis approach: mud weight is a
// weighted average of water, oil, low-gravity solids (SG ~2.6) and high-gravity
// solids/barite (SG ~4.2), with water% and oil% measured directly by retort.
// These are NOT a substitute for certified lab/engineering software.

export interface SolidsInput {
  mudWeightPpg: number;
  retortWaterPct: number;
  retortOilPct: number;
}

export interface SolidsResult {
  totalSolidsPct: number;
  lgsPct: number;
  hgsPct: number;
}

const WATER_SG = 1.0;
const OIL_SG = 0.84;
const LGS_SG = 2.6;
const HGS_SG = 4.2;
const PPG_PER_SG = 8.345;

export function computeSolids({ mudWeightPpg, retortWaterPct, retortOilPct }: SolidsInput): SolidsResult {
  const waterFrac = Math.max(0, retortWaterPct) / 100;
  const oilFrac = Math.max(0, retortOilPct) / 100;
  const solidsFrac = Math.max(0, 1 - waterFrac - oilFrac);

  if (!mudWeightPpg || mudWeightPpg <= 0) {
    return { totalSolidsPct: solidsFrac * 100, lgsPct: 0, hgsPct: 0 };
  }

  let hgsFrac =
    (mudWeightPpg / PPG_PER_SG - waterFrac * WATER_SG - oilFrac * OIL_SG - solidsFrac * LGS_SG) /
    (HGS_SG - LGS_SG);
  hgsFrac = Math.max(0, Math.min(solidsFrac, hgsFrac));
  const lgsFrac = solidsFrac - hgsFrac;

  return {
    totalSolidsPct: solidsFrac * 100,
    lgsPct: lgsFrac * 100,
    hgsPct: hgsFrac * 100,
  };
}

export interface ReactiveSolidsInput {
  lgsPct: number;
  mbtPpb: number | null;
}

export interface ReactiveSolidsResult {
  totalLgsLbBbl: number;
  reactiveClayLbBbl: number;
  excessSolidsLbBbl: number;
}

// Splits total low-gravity solids (from retort) into reactive clay (bentonite,
// read from the MBT test — a standard field convention where MBT is reported
// directly in lb/bbl bentonite equivalent) versus inert "excess" drilled
// solids. Uses the same 350 lb/bbl reference-barrel convention as the
// weight-up formula (SG × 3.5 = lb/bbl per 1% volume fraction).
export function computeReactiveSolids({ lgsPct, mbtPpb }: ReactiveSolidsInput): ReactiveSolidsResult | null {
  if (mbtPpb == null) return null;
  const totalLgsLbBbl = Math.max(0, lgsPct) * LGS_SG * 3.5;
  const reactiveClayLbBbl = Math.max(0, mbtPpb);
  const excessSolidsLbBbl = Math.max(0, totalLgsLbBbl - reactiveClayLbBbl);
  return { totalLgsLbBbl, reactiveClayLbBbl, excessSolidsLbBbl };
}

export interface ConcentrationInput {
  prevConcentrationPpb: number | null;
  prevActiveVolBbl: number | null;
  newActiveVolBbl: number;
  productAddedLb: number;
}

// Tracks product concentration (lb/bbl, "ppb") across dilution and additions:
// mass carried forward from the prior day's volume, plus today's addition,
// divided by today's active volume.
export function computeConcentration({
  prevConcentrationPpb,
  prevActiveVolBbl,
  newActiveVolBbl,
  productAddedLb,
}: ConcentrationInput): number {
  const priorMassLb = (prevConcentrationPpb ?? 0) * (prevActiveVolBbl ?? 0);
  const newMassLb = priorMassLb + productAddedLb;
  return newActiveVolBbl > 0 ? newMassLb / newActiveVolBbl : 0;
}
