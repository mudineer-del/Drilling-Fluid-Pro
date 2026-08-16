// Simplified soft-string torque & drag model (Johancsik et al., 1984) — the
// standard incremental method: integrate axial tension and torque station by
// station from the bit (T=0) to surface using each interval's normal contact
// force. This is the "soft string" simplification (no stiffness/borehole
// contact-point refinement) and a constant friction factor — a reasonable
// first-pass estimate, not a substitute for certified T&D software.

import type { ComputedStation } from "./directionalSurvey";

export interface TorqueDragInput {
  stations: ComputedStation[]; // surface-to-bit order not required; sorted internally by MD
  pipeWeightPpf: number; // nominal (air) weight, lb/ft
  pipeOdIn: number;
  mudWeightPpg: number;
  frictionFactor: number; // typical 0.2-0.35 cased, 0.25-0.45 open hole
}

export interface TorqueDragStation {
  mdFt: number;
  tensionRihLb: number;
  tensionPoohLb: number;
  tensionRotatingLb: number;
  cumulativeTorqueRotatingFtLb: number;
}

export interface TorqueDragResult {
  stations: TorqueDragStation[];
  surfaceHookloadRihLb: number;
  surfaceHookloadPoohLb: number;
  surfaceHookloadRotatingLb: number;
  surfaceTorqueFtLb: number;
  buoyancyFactor: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

export function computeTorqueDrag(input: TorqueDragInput): TorqueDragResult | null {
  const { pipeWeightPpf, pipeOdIn, mudWeightPpg, frictionFactor } = input;
  const sorted = [...input.stations].sort((a, b) => a.mdFt - b.mdFt);
  if (sorted.length < 2) return null;

  // Standard buoyancy factor: BF = 1 - MW(ppg)/65.5 (mud SG ~7.85 = steel/water ratio basis).
  const buoyancyFactor = 1 - mudWeightPpg / 65.5;
  const buoyedWeightPpf = pipeWeightPpf * buoyancyFactor;
  const pipeRadiusFt = pipeOdIn / 2 / 12;

  // Integrate from the bottom (bit, T=0) upward to surface.
  const bottomUp = [...sorted].reverse();
  const out: TorqueDragStation[] = new Array(sorted.length);

  let tRih = 0;
  let tPooh = 0;
  let tRotating = 0;
  let torque = 0;

  out[sorted.length - 1] = {
    mdFt: bottomUp[0].mdFt,
    tensionRihLb: 0,
    tensionPoohLb: 0,
    tensionRotatingLb: 0,
    cumulativeTorqueRotatingFtLb: 0,
  };

  for (let i = 1; i < bottomUp.length; i++) {
    // bottomUp runs deep -> shallow, so index i-1 is the deeper station of
    // this interval and index i is the shallower one; the interval length
    // (deltaMd) must stay positive as we integrate from bit to surface.
    const deeper = bottomUp[i - 1];
    const shallower = bottomUp[i];
    const deltaMd = deeper.mdFt - shallower.mdFt;
    const avgIncRad = toRad((deeper.incDeg + shallower.incDeg) / 2);
    const deltaIncRad = toRad(shallower.incDeg - deeper.incDeg);
    const deltaAziRad = toRad(shallower.aziDeg - deeper.aziDeg);

    const weightComponent = buoyedWeightPpf * deltaMd * Math.cos(avgIncRad);
    const gravityNormal = buoyedWeightPpf * deltaMd * Math.sin(avgIncRad);

    // Normal contact force from curvature-induced side load (uses current
    // tension, so each scenario's Fn is evaluated with its own running T).
    const fn = (t: number) => Math.sqrt((t * deltaAziRad * Math.sin(avgIncRad)) ** 2 + (t * deltaIncRad) ** 2 + gravityNormal ** 2);

    const fnRih = fn(tRih);
    const fnPooh = fn(tPooh);
    const fnRotating = fn(tRotating);

    tRih += weightComponent - frictionFactor * fnRih; // lowering: friction resists downward motion, reduces tension needed
    tPooh += weightComponent + frictionFactor * fnPooh; // hoisting: friction adds to required tension
    tRotating += weightComponent; // rotating off-bottom, no sliding friction on tension
    torque += frictionFactor * fnRotating * pipeRadiusFt;

    out[sorted.length - 1 - i] = {
      mdFt: shallower.mdFt,
      tensionRihLb: tRih,
      tensionPoohLb: tPooh,
      tensionRotatingLb: tRotating,
      cumulativeTorqueRotatingFtLb: torque,
    };
  }

  return {
    stations: out,
    surfaceHookloadRihLb: tRih,
    surfaceHookloadPoohLb: tPooh,
    surfaceHookloadRotatingLb: tRotating,
    surfaceTorqueFtLb: torque,
    buoyancyFactor,
  };
}
