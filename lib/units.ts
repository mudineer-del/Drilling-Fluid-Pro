import { cookies } from "next/headers";

export type UnitSystem = "US" | "Metric";

const COOKIE_NAME = "fluidops_units";

export async function getUnitSystem(): Promise<UnitSystem> {
  const store = await cookies();
  const v = store.get(COOKIE_NAME)?.value;
  return v === "Metric" ? "Metric" : "US";
}

export async function setUnitSystem(system: UnitSystem) {
  const store = await cookies();
  store.set(COOKIE_NAME, system, { path: "/", maxAge: 60 * 60 * 24 * 30 });
}

// Conversion helpers (PRS-08). US oilfield is the storage unit throughout;
// Metric is a display-only conversion applied at render time.
export function formatDepth(ft: number | null | undefined, system: UnitSystem): string {
  if (ft == null) return "—";
  return system === "Metric" ? `${(ft * 0.3048).toFixed(0)} m` : `${ft.toFixed(0)} ft`;
}

export function formatMudWeight(ppg: number | null | undefined, system: UnitSystem): string {
  if (ppg == null) return "—";
  return system === "Metric" ? `${(ppg * 0.11983).toFixed(2)} sg` : `${ppg.toFixed(2)} ppg`;
}

export function formatVolume(bbl: number | null | undefined, system: UnitSystem): string {
  if (bbl == null) return "—";
  return system === "Metric" ? `${(bbl * 0.158987).toFixed(1)} m³` : `${bbl.toFixed(0)} bbl`;
}
