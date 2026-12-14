import type { RepairImpactEstimate, RouteCandidate } from "../types";

export function AccessRadarChart({ axes }: { axes: { label: string; val: number }[] }) {
  const cx = 130;
  const cy = 120;
  const maxR = 82;
  const n = axes.length;

  const pointAt = (idx: number, pct: number) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const polyPoints = axes
    .map((ax, i) => pointAt(i, ax.val).map((v) => v.toFixed(1)).join(","))
    .join(" ");

  return (
    <svg
      viewBox="0 0 260 240"
      className="w-full max-w-[260px] mx-auto"
      role="img"
      aria-label="Accessibility DNA six-axis radar chart"
    >
      <title>Accessibility DNA Profile Radar</title>
      {[25, 50, 75, 100].map((ring) => {
        const ringPts = axes
          .map((_, i) => pointAt(i, ring).map((v) => v.toFixed(1)).join(","))
          .join(" ");
        return (
          <polygon
            key={ring}
            points={ringPts}
            fill="none"
            stroke="rgba(233,229,217,0.12)"
            strokeWidth="1"
          />
        );
      })}
      {axes.map((ax, i) => {
        const [x, y] = pointAt(i, 100);
        const [lx, ly] = pointAt(i, 118);
        return (
          <g key={ax.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(233,229,217,0.12)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor={lx < cx - 8 ? "end" : lx > cx + 8 ? "start" : "middle"}
              dominantBaseline="middle"
              fill="#A5B0A8"
              fontSize="8.5"
            >
              {ax.label.split(" ")[0]}
            </text>
          </g>
        );
      })}
      <polygon
        points={polyPoints}
        fill="rgba(40,102,74,0.45)"
        stroke="#C5A46D"
        strokeWidth="2"
      />
      {axes.map((ax, i) => {
        const [x, y] = pointAt(i, ax.val);
        return <circle key={ax.label} cx={x} cy={y} r="3.2" fill="#C5A46D" />;
      })}
    </svg>
  );
}

export function RouteConfidenceMatrixChart({ routes }: { routes: RouteCandidate[] }) {
  if (routes.length === 0) return null;
  return (
    <div className="rounded-2xl border border-white/12 bg-[#101A16] p-5 text-[#E9E5D9] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold">
          Confidence vs. Unknown Infrastructure Distribution
        </h3>
        <div className="flex items-center gap-3 text-[11px] font-mono-num text-[#A5B0A8]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#28664A]" /> Confidence %
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#C5A46D]" /> Unknown %
          </span>
        </div>
      </div>
      <div className="space-y-3">
        {routes.map((r) => {
          const conf = Math.round(r.metrics.journey_completion_confidence_pct);
          const unk = Math.round(r.metrics.unknown_infrastructure_pct);
          return (
            <div key={r.id} className="space-y-1 text-xs">
              <div className="flex justify-between font-mono-num">
                <span className="truncate font-sans text-[#E9E5D9] pr-2">{r.title}</span>
                <span className="text-[#C5A46D] shrink-0">
                  {conf}% conf · {unk}% unknown
                </span>
              </div>
              <div className="grid grid-cols-12 gap-1.5 items-center">
                <div className="col-span-9 h-2 rounded-full bg-[#182922] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${r.is_verified_accessible === false ? "bg-[#6B7280]" : "bg-[#28664A]"}`}
                    style={{ width: `${conf}%` }}
                  />
                </div>
                <div className="col-span-3 h-2 rounded-full bg-[#182922] overflow-hidden">
                  <div className="h-full rounded-full bg-[#C5A46D]" style={{ width: `${unk}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RepairPriorityBarChart({ queue }: { queue: RepairImpactEstimate[] }) {
  if (queue.length === 0) return null;
  return (
    <div className="rounded-2xl border border-white/12 bg-[#14221C] p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold text-[#E9E5D9]">
          Repair Priority Telemetry Matrix
        </h3>
        <span className="text-[11px] font-mono-num text-[#C5A46D]">
          Score / 100
        </span>
      </div>
      <div className="space-y-2.5">
        {queue.slice(0, 5).map((q) => (
          <div key={q.barrier_id} className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="truncate text-[#E9E5D9] pr-2">{q.barrier_title}</span>
              <span className="font-mono-num text-[#C5A46D] shrink-0">
                {q.priority_score} (+{q.recovered_journeys_estimate} paths)
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#101A16] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#28664A] to-[#C5A46D]"
                style={{ width: `${Math.min(100, q.priority_score)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
