export interface BabokRadarArea {
  code: string;
  name: string;
  score: number | null;
}

export function BabokRadarChart({
  areas,
  compact = false,
}: {
  areas: BabokRadarArea[];
  compact?: boolean;
}) {
  const size = 240;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 76;
  const labelRadius = 96;
  const n = Math.max(areas.length, 1);

  const pointAt = (index: number, value: number, maxR = radius) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / n;
    const r = (Math.max(0, Math.min(100, value)) / 100) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const rings = [25, 50, 75, 100];
  const hasAnyScore = areas.some((a) => a.score != null);
  const polygon = areas
    .map((area, i) => {
      const p = pointAt(i, area.score ?? 0);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <div className={compact ? "relative mx-auto w-full max-w-[230px]" : "relative mx-auto w-full max-w-[270px]"}>
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="h-auto w-full"
        role="img"
        aria-label="Biểu đồ Radar năng lực BABOK v3"
      >
        {rings.map((ring) => (
          <polygon
            key={ring}
            fill="none"
            stroke="#d9e4ec"
            strokeWidth="1"
            points={Array.from({ length: n }, (_, i) => {
              const p = pointAt(i, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            }).join(" ")}
          />
        ))}
        {areas.map((area, i) => {
          const edge = pointAt(i, 100);
          const lbl = pointAt(i, 100, labelRadius);
          return (
            <g key={area.code}>
              <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="#e5edf4" strokeWidth="1" />
              <text
                x={lbl.x}
                y={lbl.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="9.5"
                fontWeight="700"
                fill="#102a43"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              >
                {area.code}
              </text>
            </g>
          );
        })}
        {hasAnyScore && (
          <polygon points={polygon} fill="rgba(16,42,67,0.18)" stroke="#102a43" strokeWidth="2" />
        )}
        {areas.map((area, i) => {
          const p = pointAt(i, area.score ?? 0);
          return (
            <circle
              key={`pt-${area.code}`}
              cx={p.x}
              cy={p.y}
              r="3.5"
              fill={area.score == null ? "#94a3b8" : "#b7791f"}
              stroke="#102a43"
              strokeWidth="1"
            >
              <title>
                {area.code} — {area.name}: {area.score != null ? `${area.score}%` : "Chưa có điểm"}
              </title>
            </circle>
          );
        })}
      </svg>

      <div className="mt-1 grid grid-cols-3 gap-1.5 text-center">
        {areas.map((area) => (
          <div key={area.code} className="rounded-md bg-mist/40 px-1 py-1" title={area.name}>
            <span className="block font-mono text-[10px] font-bold text-navy">{area.code}</span>
            <span className="font-mono text-[10px] text-slate">
              {area.score != null ? `${area.score}%` : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
