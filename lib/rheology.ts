// Rheology model derived from standard 6-speed viscometer (Fann 35-type) dial
// readings at 600/300/200/100/6/3 RPM. Formulas follow the conventions in
// API RP 13D / standard drilling-fluids engineering references:
//   PV (cP)              = θ600 − θ300
//   YP (lb/100ft²)        = θ300 − PV  (= 2·θ300 − θ600)
//   AV (cP, apparent)     = θ600 / 2
//   LSYP (lb/100ft²)      = 2·θ3 − θ6           (low-shear yield point)
//   Power Law: n = 3.32·log10(θ600/θ300), K (eq. cP) = θ300 / 511^n
//     (511 s⁻¹ is the shear rate at 300 RPM using γ = 1.703·RPM)
//   Herschel-Bulkley (τ = τ0 + K·γ^n): τ0 taken as LSYP, K/n fit by
//   log-linear regression of (τ − τ0) vs. shear rate across all six points.
// These are standard field-engineering approximations, not a substitute for
// certified rheology software.

export interface ViscometerReadings {
  dial600: number | null;
  dial300: number | null;
  dial200: number | null;
  dial100: number | null;
  dial6: number | null;
  dial3: number | null;
}

export interface RheologyResult {
  pv: number;
  yp: number;
  av: number;
  lsyp: number;
  powerLaw: { n: number; k: number } | null;
  herschelBulkley: { tau0: number; k: number; n: number } | null;
  gelProgression: "flat" | "progressive" | null;
}

const RPM_TO_SHEAR_RATE = 1.703; // γ (1/s) = 1.703 × RPM

export function computeRheology(readings: ViscometerReadings): RheologyResult | null {
  const { dial600, dial300, dial200, dial100, dial6, dial3 } = readings;
  if (dial600 == null || dial300 == null) return null;

  const pv = dial600 - dial300;
  const yp = dial300 - pv;
  const av = dial600 / 2;

  const powerLaw =
    dial300 > 0 && dial600 > 0
      ? (() => {
          const n = 3.32 * Math.log10(dial600 / dial300);
          const gamma300 = 300 * RPM_TO_SHEAR_RATE;
          const k = dial300 / Math.pow(gamma300, n);
          return { n, k };
        })()
      : null;

  let lsyp = NaN;
  let herschelBulkley: RheologyResult["herschelBulkley"] = null;
  if (dial6 != null && dial3 != null) {
    lsyp = 2 * dial3 - dial6;

    const points: { rpm: number; dial: number }[] = [
      { rpm: 600, dial: dial600 },
      { rpm: 300, dial: dial300 },
      ...(dial200 != null ? [{ rpm: 200, dial: dial200 }] : []),
      ...(dial100 != null ? [{ rpm: 100, dial: dial100 }] : []),
      { rpm: 6, dial: dial6 },
      { rpm: 3, dial: dial3 },
    ];

    // Fit K, n via log-linear regression of (τ − τ0) vs shear rate, τ0 = LSYP.
    const fitPoints = points
      .map((p) => ({ gamma: p.rpm * RPM_TO_SHEAR_RATE, tauMinusTau0: p.dial - lsyp }))
      .filter((p) => p.tauMinusTau0 > 0);

    if (fitPoints.length >= 2) {
      const xs = fitPoints.map((p) => Math.log(p.gamma));
      const ys = fitPoints.map((p) => Math.log(p.tauMinusTau0));
      const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
      const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
      const num = xs.reduce((sum, x, i) => sum + (x - meanX) * (ys[i] - meanY), 0);
      const den = xs.reduce((sum, x) => sum + (x - meanX) ** 2, 0);
      const nFit = den !== 0 ? num / den : 0;
      const lnK = meanY - nFit * meanX;
      herschelBulkley = { tau0: lsyp, k: Math.exp(lnK), n: nFit };
    }
  }

  let gelProgression: RheologyResult["gelProgression"] = null;
  // (10s/10m gels are captured separately on the report; progression uses those.)

  return { pv, yp, av, lsyp, powerLaw, herschelBulkley, gelProgression };
}

export function computeGelProgression(gel10s: number | null, gel10m: number | null): "flat" | "progressive" | null {
  if (gel10s == null || gel10m == null || gel10s <= 0) return null;
  const ratio = gel10m / gel10s;
  return ratio > 2 ? "progressive" : "flat";
}
