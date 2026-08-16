import type { CasingString } from "@/lib/queries";

const TYPE_COLORS: Record<string, string> = {
  Conductor: "#898781",
  "Surface Casing": "#2a78d6",
  "Intermediate Casing": "#1baf7a",
  "Production Casing": "#4a3aa7",
  Liner: "#eb6834",
};

export function WellboreSchematic({
  casingStrings,
  totalDepthFt,
}: {
  casingStrings: CasingString[];
  totalDepthFt: number;
}) {
  const maxOd = Math.max(20, ...casingStrings.map((c) => c.od_in));
  const maxDepth = Math.max(totalDepthFt, ...casingStrings.map((c) => c.bottom_depth_ft), 100);

  const chartHeight = 560;
  const chartWidth = 420;
  const centerX = chartWidth / 2;
  const topY = 24;
  const bottomY = chartHeight - 24;
  const pxPerFt = (bottomY - topY) / maxDepth;
  const pxPerOd = (chartWidth / 2 - 40) / maxOd;

  const depthToY = (ft: number) => topY + ft * pxPerFt;
  const odToHalfWidth = (od: number) => Math.max(14, od * pxPerOd);

  const sorted = [...casingStrings].sort((a, b) => a.seq - b.seq);
  const lastShoe = sorted.length > 0 ? Math.max(...sorted.map((c) => c.bottom_depth_ft)) : 0;

  const depthTicks = Array.from(
    new Set([0, ...sorted.map((c) => c.bottom_depth_ft), Math.round(maxDepth)])
  ).sort((a, b) => a - b);

  return (
    <svg
      viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      className="mx-auto h-auto w-full max-w-md"
      role="img"
      aria-label="Wellbore schematic showing casing strings by depth"
    >
      {/* open hole below last shoe */}
      <line
        x1={centerX}
        y1={depthToY(lastShoe)}
        x2={centerX}
        y2={depthToY(maxDepth)}
        stroke="#c3c2b7"
        strokeWidth={2}
        strokeDasharray="4 3"
      />

      {depthTicks.map((d) => (
        <g key={d}>
          <line x1={36} y1={depthToY(d)} x2={chartWidth - 20} y2={depthToY(d)} stroke="#f0efec" strokeWidth={1} />
          <text x={2} y={depthToY(d) + 3} fontSize={9} fill="#898781">
            {d}
          </text>
        </g>
      ))}

      {sorted.map((c) => {
        const halfWidth = odToHalfWidth(c.od_in);
        const y1 = depthToY(c.top_depth_ft);
        const y2 = depthToY(c.bottom_depth_ft);
        const color = TYPE_COLORS[c.type] ?? "#2a78d6";
        return (
          <g key={c.id}>
            <rect
              x={centerX - halfWidth}
              y={y1}
              width={halfWidth * 2}
              height={Math.max(2, y2 - y1)}
              fill="none"
              stroke={color}
              strokeWidth={3}
              rx={2}
            />
            {/* casing shoe marker */}
            <path
              d={`M ${centerX - halfWidth - 6} ${y2} L ${centerX - halfWidth} ${y2 + 10} L ${centerX - halfWidth + 12} ${y2} Z`}
              fill={color}
            />
            <path
              d={`M ${centerX + halfWidth + 6} ${y2} L ${centerX + halfWidth} ${y2 + 10} L ${centerX + halfWidth - 12} ${y2} Z`}
              fill={color}
            />
            <text x={centerX + halfWidth + 14} y={(y1 + y2) / 2} fontSize={10} fill={color} fontWeight={600}>
              {c.type} {c.od_in}&quot;
            </text>
          </g>
        );
      })}
    </svg>
  );
}
