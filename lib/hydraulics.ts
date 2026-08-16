// Hydraulics suite (TCA-05 full): annular + drill-string internal pressure
// loss, ECD, surge/swab, bit/nozzle hydraulics, and pump output — a
// simplified field approximation (Bingham-plastic laminar / power-law
// turbulent regime switch, oilfield units), not a substitute for certified
// hydraulics software.
//
// Annular loss (regime switch at NRe ≈ 2100):
//   μe (cP) = PV + 5·YP·(Dh−Dp) / Va
//   NRe = 757 · MW · Va / μe
//   Laminar:   ΔP/1000ft = PV·Va / (1000·(Dh−Dp)²) + YP / (200·(Dh−Dp))
//   Turbulent: ΔP/1000ft = MW^0.75 · Va^1.75 · PV^0.25 / (1396·(Dh−Dp)^1.25)
//
// Pipe (drill-string) internal loss mirrors the annular form with the
// standard pipe-flow constant pair (1500/225 laminar, 1800 turbulent):
//   Vp = 24.51·Q / Dp_id²
//   Laminar:   ΔP/1000ft = PV·Vp / (1500·Dp_id²) + YP / (225·Dp_id)
//   Turbulent: ΔP/1000ft = MW^0.75 · Vp^1.75 · PV^0.25 / (1800·Dp_id^1.25)
//
// Bit/nozzle hydraulics (up to 3 nozzles, sizes in 32nds of an inch):
//   TFA (in²) = (π/4)·Σ(d_i/32)²
//   Vn (ft/s) = 0.32089 · Q(gpm) / TFA(in²)
//   ΔPb (psi) = MW(ppg) · Q(gpm)² / (10858 · TFA(in²)²)
//   HHP at bit = ΔPb · Q / 1714
//
// Pump output (triplex, single-acting):
//   bbl/stroke = 0.000243 · linerIn² · strokeIn
//   Calculated flow (gpm) = bbl/stroke · SPM · (Efficiency% / 100) · 42
//
// ECD uses the friction loss over the measured-depth flow path but converts
// to ppg using true vertical depth (falls back to MD for near-vertical
// wells where TVD isn't meaningfully different):
//   ECD (ppg) = MW + totalFrictionLossPsi / (0.052 · (TVD || MD))
//
// Surface/measurement residual is not modeled as a separate segment — the
// gap between measured standpipe pressure and the calculated pipe+bit+
// annulus total is surfaced as a diagnostic instead of a hard-required
// extra input; drift in that number over time is itself a useful signal
// (worn liners, surface-equipment wear) for the Management trend view.

export function parseNozzleSizes32nds(raw: string | null | undefined): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

const CLINGING_CONSTANT = 0.45; // surge/swab piston-effect approximation

function frictionLoss(input: {
  velocityFtMin: number;
  gapIn: number;
  mudWeightPpg: number;
  pvCp: number;
  ypLb100ft2: number;
  laminarVisc: number;
  laminarYp: number;
  turbulentK: number;
}) {
  const { velocityFtMin: v, gapIn: d, mudWeightPpg: mw, pvCp: pv, ypLb100ft2: yp, laminarVisc, laminarYp, turbulentK } = input;
  const muApparent = pv + (5 * yp * d) / Math.max(v, 1);
  const nRe = (757 * mw * v) / Math.max(muApparent, 1);
  const regime: "Laminar" | "Turbulent" = nRe > 2100 ? "Turbulent" : "Laminar";
  const lossPsiPer1000ft =
    regime === "Turbulent"
      ? (mw ** 0.75 * v ** 1.75 * pv ** 0.25) / (turbulentK * d ** 1.25)
      : (pv * v) / (laminarVisc * d * d) + yp / (laminarYp * d);
  return { nRe, regime, lossPsiPer1000ft };
}

export interface HydraulicsInput {
  flowRateGpm: number;
  holeOrCasingIdIn: number;
  pipeOdIn: number;
  pipeIdIn: number;
  mudWeightPpg: number;
  pvCp: number;
  ypLb100ft2: number;
  depthMdFt: number;
  depthTvdFt?: number | null;
  tripSpeedFtMin?: number;
  bitSizeIn?: number | null;
  nozzleSizes32nds?: number[] | null;
  pumpLinerSizeIn?: number | null;
  pumpStrokeLenIn?: number | null;
  pumpEfficiencyPct?: number | null;
  pumpSpm?: number | null;
  standpipePressurePsi?: number | null;
}

export interface HydraulicsResult {
  annularVelocityFtMin: number;
  pipeVelocityFtMin: number;
  annularPressureLossPsi: number;
  pipePressureLossPsi: number | null;
  ecdPpg: number;
  regime: "Laminar" | "Turbulent";
  reynoldsNumber: number;
  tripEcdPpg: number | null;
  bit: { tfaIn2: number; jetVelocityFts: number; pressureLossPsi: number; hhp: number } | null;
  pump: { bblPerStroke: number; calculatedFlowGpm: number; efficiencyPctUsed: number } | null;
  calculatedSystemPressurePsi: number | null;
  surfaceLossDiagnosticPsi: number | null;
}

export function computeHydraulics(input: HydraulicsInput): HydraulicsResult {
  const {
    flowRateGpm: q,
    holeOrCasingIdIn: dh,
    pipeOdIn: dp,
    pipeIdIn: dpId,
    mudWeightPpg: mw,
    pvCp: pv,
    ypLb100ft2: yp,
    depthMdFt: depthMd,
    depthTvdFt,
    tripSpeedFtMin: tripSpeed = 0,
  } = input;

  const annularGap = Math.max(dh - dp, 0.1);
  const annularVelocityFtMin = (24.51 * q) / (dh * dh - dp * dp);
  const pipeVelocityFtMin = dpId > 0 ? (24.51 * q) / (dpId * dpId) : 0;

  const effectiveVelocityFtMin = annularVelocityFtMin + CLINGING_CONSTANT * tripSpeed;

  const annular = (velocity: number) =>
    frictionLoss({ velocityFtMin: velocity, gapIn: annularGap, mudWeightPpg: mw, pvCp: pv, ypLb100ft2: yp, laminarVisc: 1000, laminarYp: 200, turbulentK: 1396 });

  const circulating = annular(annularVelocityFtMin);
  const annularPressureLossPsi = (circulating.lossPsiPer1000ft * depthMd) / 1000;

  const pipeLoss =
    dpId > 0
      ? frictionLoss({ velocityFtMin: pipeVelocityFtMin, gapIn: dpId, mudWeightPpg: mw, pvCp: pv, ypLb100ft2: yp, laminarVisc: 1500, laminarYp: 225, turbulentK: 1800 })
      : null;
  const pipePressureLossPsi = pipeLoss ? (pipeLoss.lossPsiPer1000ft * depthMd) / 1000 : null;

  let bit: HydraulicsResult["bit"] = null;
  const nozzles = input.nozzleSizes32nds ?? [];
  if (input.bitSizeIn && nozzles.length > 0) {
    const tfaIn2 = (Math.PI / 4) * nozzles.reduce((sum, d32) => sum + (d32 / 32) ** 2, 0);
    const jetVelocityFts = tfaIn2 > 0 ? (0.32089 * q) / tfaIn2 : 0;
    const pressureLossPsi = tfaIn2 > 0 ? (mw * q * q) / (10858 * tfaIn2 * tfaIn2) : 0;
    const hhp = (pressureLossPsi * q) / 1714;
    bit = { tfaIn2, jetVelocityFts, pressureLossPsi, hhp };
  }

  let pump: HydraulicsResult["pump"] = null;
  if (input.pumpLinerSizeIn && input.pumpStrokeLenIn && input.pumpSpm != null) {
    const efficiencyPctUsed = input.pumpEfficiencyPct ?? 90;
    const bblPerStroke = 0.000243 * input.pumpLinerSizeIn ** 2 * input.pumpStrokeLenIn;
    const calculatedFlowGpm = bblPerStroke * input.pumpSpm * (efficiencyPctUsed / 100) * 42;
    pump = { bblPerStroke, calculatedFlowGpm, efficiencyPctUsed };
  }

  const calculatedSystemPressurePsi =
    pipePressureLossPsi != null && bit != null ? pipePressureLossPsi + bit.pressureLossPsi + annularPressureLossPsi : null;
  const surfaceLossDiagnosticPsi =
    calculatedSystemPressurePsi != null && input.standpipePressurePsi != null
      ? input.standpipePressurePsi - calculatedSystemPressurePsi
      : null;

  const tvdOrMd = depthTvdFt && depthTvdFt > 0 ? depthTvdFt : depthMd;
  const ecdPpg = tvdOrMd > 0 ? mw + annularPressureLossPsi / (0.052 * tvdOrMd) : mw;

  let tripEcdPpg: number | null = null;
  if (tripSpeed > 0) {
    const tripping = annular(effectiveVelocityFtMin);
    const tripLossPsi = (tripping.lossPsiPer1000ft * depthMd) / 1000;
    tripEcdPpg = tvdOrMd > 0 ? mw + tripLossPsi / (0.052 * tvdOrMd) : mw;
  }

  return {
    annularVelocityFtMin,
    pipeVelocityFtMin,
    annularPressureLossPsi,
    pipePressureLossPsi,
    ecdPpg,
    regime: circulating.regime,
    reynoldsNumber: circulating.nRe,
    tripEcdPpg,
    bit,
    pump,
    calculatedSystemPressurePsi,
    surfaceLossDiagnosticPsi,
  };
}
