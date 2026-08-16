import type { ComputedStation } from "@/lib/directionalSurvey";

function Plot({
  points,
  xLabel,
  yLabel,
  invertY = false,
}: {
  points: { x: number; y: number }[];
  xLabel: string;
  yLabel: string;
  invertY?: boolean;
}) {
  const width = 360;
  const height = 320;
  const pad = 40;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const xMin = Math.min(0, ...xs);
  const xMax = Math.max(1, ...xs);
  const yMin = Math.min(0, ...ys);
  const yMax = Math.max(1, ...ys);

  const sx = (x: number) => pad + ((x - xMin) / (xMax - xMin || 1)) * (width - 2 * pad);
  const sy = (y: number) => {
    const t = (y - yMin) / (yMax - yMin || 1);
    return invertY ? pad + t * (height - 2 * pad) : height - pad - t * (height - 2 * pad);
  };

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"} ${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto h-auto w-full max-w-sm" role="img" aria-label={`${yLabel} vs ${xLabel}`}>
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#c3c2b7" strokeWidth={1} />
      <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="#c3c2b7" strokeWidth={1} />
      <text x={width / 2} y={height - 6} fontSize={10} fill="#898781" textAnchor="middle">{xLabel}</text>
      <text x={12} y={height / 2} fontSize={10} fill="#898781" textAnchor="middle" transform={`rotate(-90 12 ${height / 2})`}>{yLabel}</text>
      <path d={path} fill="none" stroke="#2a78d6" strokeWidth={2} />
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill="#2a78d6" />
      ))}
    </svg>
  );
}

export function SurveyPlanView({ stations }: { stations: ComputedStation[] }) {
  return <Plot points={stations.map((s) => ({ x: s.eastingFt, y: s.northingFt }))} xLabel="Easting (ft)" yLabel="Northing (ft)" />;
}

export function SurveySectionView({ stations }: { stations: ComputedStation[] }) {
  return (
    <Plot
      points={stations.map((s) => ({ x: s.verticalSectionFt, y: s.tvdFt }))}
      xLabel="Vertical section (ft)"
      yLabel="TVD (ft)"
      invertY
    />
  );
}
