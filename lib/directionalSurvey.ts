// Directional survey processing via the Minimum Curvature Method — the
// industry-standard technique for computing TVD/Northing/Easting/dogleg
// severity from measured-depth, inclination, and azimuth survey stations.

export interface SurveyStation {
  id?: number;
  mdFt: number;
  incDeg: number;
  aziDeg: number;
}

export interface ComputedStation extends SurveyStation {
  tvdFt: number;
  northingFt: number;
  eastingFt: number;
  dlsDeg100ft: number;
  verticalSectionFt: number;
}

const toRad = (deg: number) => (deg * Math.PI) / 180;

export function computeMinimumCurvature(stations: SurveyStation[]): ComputedStation[] {
  const sorted = [...stations].sort((a, b) => a.mdFt - b.mdFt);
  const result: ComputedStation[] = [];
  let tvd = 0;
  let northing = 0;
  let easting = 0;

  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      result.push({ ...sorted[i], tvdFt: 0, northingFt: 0, eastingFt: 0, dlsDeg100ft: 0, verticalSectionFt: 0 });
      continue;
    }
    const prev = sorted[i - 1];
    const cur = sorted[i];
    const deltaMd = cur.mdFt - prev.mdFt;
    const i1 = toRad(prev.incDeg);
    const i2 = toRad(cur.incDeg);
    const a1 = toRad(prev.aziDeg);
    const a2 = toRad(cur.aziDeg);

    const cosDogleg = Math.cos(i2 - i1) - Math.sin(i1) * Math.sin(i2) * (1 - Math.cos(a2 - a1));
    const beta = Math.acos(Math.min(1, Math.max(-1, cosDogleg)));
    const rf = beta === 0 ? 1 : (2 / beta) * Math.tan(beta / 2);

    const deltaTvd = (deltaMd / 2) * (Math.cos(i1) + Math.cos(i2)) * rf;
    const deltaNorthing = (deltaMd / 2) * (Math.sin(i1) * Math.cos(a1) + Math.sin(i2) * Math.cos(a2)) * rf;
    const deltaEasting = (deltaMd / 2) * (Math.sin(i1) * Math.sin(a1) + Math.sin(i2) * Math.sin(a2)) * rf;

    tvd += deltaTvd;
    northing += deltaNorthing;
    easting += deltaEasting;

    const dls = deltaMd > 0 ? ((beta * 180) / Math.PI) * (100 / deltaMd) : 0;
    // Simplified vertical section: closure distance from surface location.
    // A true VS needs a defined section azimuth reference; this approximates
    // it as straight-line closure, which is exact only if azimuth is constant.
    const verticalSection = Math.sqrt(northing ** 2 + easting ** 2);

    result.push({ ...cur, tvdFt: tvd, northingFt: northing, eastingFt: easting, dlsDeg100ft: dls, verticalSectionFt: verticalSection });
  }

  return result;
}
