import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Scale, ShieldAlert } from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type { RouteCandidate } from "../types";

export function ComparePage() {
  const {
    corridorId,
    originId,
    destinationId,
    routeResponse,
    activeProfile,
    profiles,
    setSelectedRouteId,
  } = useWayora();

  const [conflictProfileId, setConflictProfileId] = useState<string>("dna-sensory");
  const [conflictRoutes, setConflictRoutes] = useState<RouteCandidate[]>([]);

  useEffect(() => {
    const other = profiles.find((p) => p.id !== activeProfile.id);
    if (other) setConflictProfileId(other.id);
  }, [profiles, activeProfile.id]);

  useEffect(() => {
    const compProf = profiles.find((p) => p.id === conflictProfileId);
    if (!compProf) return;
    api
      .computeRoutes({
        corridor: corridorId,
        origin_id: originId,
        destination_id: destinationId,
        profile: compProf,
      })
      .then((res) => setConflictRoutes(res.routes))
      .catch(() => undefined);
  }, [corridorId, originId, destinationId, conflictProfileId, profiles]);

  const routes = routeResponse?.routes || [];

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD8CA] pb-5">
          <div>
            <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
              Whole-Journey Multi-Constraint Comparison
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#143326]">
              Why WAYORA recommends one pathway over another
            </h1>
            <p className="mt-1.5 text-sm text-[#4F6258]">
              Active Profile: <strong className="text-[#143326]">{activeProfile.name}</strong> ·{" "}
              {routeResponse?.origin_label} → {routeResponse?.destination_label}
            </p>
          </div>
          <Link
            to="/workspace"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-4 py-2 text-xs font-semibold text-[#F7F4EC]"
          >
            <span>Return to Map Workspace</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        {/* Full 10-Metric Spec Sheet Table */}
        <section className="overflow-x-auto rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/70 p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Scale className="h-4 w-4 text-[#2D6A4F]" />
            <h2 className="font-display text-lg font-semibold text-[#143326]">
              Route Alternatives &amp; Evidence Matrix
            </h2>
          </div>

          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DFD8CA] text-[#4F6258]">
                <th className="py-3 pr-4 font-semibold">Metric</th>
                {routes.map((r) => (
                  <th key={r.id} className="py-3 px-3 font-semibold text-[#143326]">
                    <div className="flex flex-col gap-1">
                      <span>{r.title}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          state={r.is_verified_accessible === false ? "unknown" : r.is_usable ? "compatible" : "blocked"}
                          label={r.is_verified_accessible === false ? "Calculated (OSRM)" : r.is_usable ? "Verified" : "Blocked"}
                        />
                        {r.is_recommended && (
                          <span className="rounded bg-[#143326] px-1.5 py-0.5 text-[10px] text-[#C8A86B]">
                            Recommended
                          </span>
                        )}
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFD8CA] font-mono-num">
              {[
                { label: "Distance & Est. Time", render: (r: RouteCandidate) => `${Math.round(r.total_distance_m)}m · ${r.estimated_minutes} min` },
                { label: "Accessibility Compatibility", render: (r: RouteCandidate) => `${r.metrics.accessibility_compatibility_pct}%` },
                { label: "Steps / Stairs Count", render: (r: RouteCandidate) => `${r.metrics.steps_count} steps` },
                { label: "Verified Ramp Segments", render: (r: RouteCandidate) => `${r.metrics.ramp_segments}` },
                { label: "Maximum Incline Grade", render: (r: RouteCandidate) => `${r.metrics.max_slope_pct}%` },
                { label: "Elevator Dependencies", render: (r: RouteCandidate) => `${r.metrics.elevator_dependencies}` },
                { label: "Walking Effort Score (Lower = Easier)", render: (r: RouteCandidate) => `${r.metrics.walking_effort_score} / 100` },
                { label: "Shaded Rest Opportunities", render: (r: RouteCandidate) => `${r.metrics.rest_opportunities}` },
                { label: "Transport Accessibility", render: (r: RouteCandidate) => r.metrics.transport_accessibility },
                { label: "Evidence Freshness", render: (r: RouteCandidate) => r.metrics.evidence_freshness_label },
                { label: "Unknown Infrastructure %", render: (r: RouteCandidate) => `${r.metrics.unknown_infrastructure_pct}%` },
                { label: "Journey Completion Confidence", render: (r: RouteCandidate) => `${r.metrics.journey_completion_confidence_pct}%` },
              ].map((row) => (
                <tr key={row.label} className="hover:bg-[#F7F4EC]/70">
                  <td className="py-3 pr-4 font-sans font-medium text-[#35443C]">{row.label}</td>
                  {routes.map((r) => (
                    <td key={r.id} className="py-3 px-3 text-[#143326]">
                      {row.render(r)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="py-3 pr-4 font-sans font-medium text-[#35443C]">Recommendation Rationale</td>
                {routes.map((r) => (
                  <td key={r.id} className="py-3 px-3 font-sans text-[#35443C]">
                    <p>{r.recommendation_reason}</p>
                    <button
                      type="button"
                      onClick={() => setSelectedRouteId(r.id)}
                      className="mt-2 inline-flex items-center gap-1 rounded-lg border border-[#143326]/25 px-2.5 py-1 text-[11px] font-medium text-[#143326] hover:bg-[#143326] hover:text-[#F7F4EC]"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Select Route
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </section>

        {/* Cross-Ability Conflict Resolution Panel */}
        <section className="rounded-2xl border border-[#283D32] bg-[#0E1612] p-6 text-[#F7F4EC]">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase text-[#C8A86B]">
                <ShieldAlert className="h-3.5 w-3.5" />
                Cross-Ability Conflict Resolution
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold">
                Compare your route outcomes against another Accessibility DNA
              </h2>
            </div>

            <select
              aria-label="Select Comparison Accessibility DNA"
              value={conflictProfileId}
              onChange={(e) => setConflictProfileId(e.target.value)}
              className="rounded-xl border border-white/20 bg-[#15211B] px-3 py-2 text-xs text-[#F7F4EC]"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Compare vs: {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {conflictRoutes.slice(0, 2).map((cr) => (
              <div key={cr.id} className="rounded-xl border border-white/10 bg-[#15211B] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-semibold">{cr.title}</span>
                  <StatusBadge state={cr.is_usable ? "compatible" : "blocked"} dark />
                </div>
                <p className="text-xs text-[#C5CEC9]">{cr.recommendation_reason}</p>
                {cr.warnings.length > 0 && (
                  <ul className="space-y-1 text-[11px] text-[#EAD2A2]">
                    {cr.warnings.slice(0, 2).map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
