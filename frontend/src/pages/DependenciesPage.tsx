import { useState } from "react";
import { ArrowRight, GitBranch, OctagonX, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { useWayora } from "../context/WayoraContext";

export function DependenciesPage() {
  const { routeResponse, selectedRoute, setSelectedRouteId } = useWayora();
  const [injectedBreakIdx, setInjectedBreakIdx] = useState<number | null>(null);

  const chain = selectedRoute?.dependency_chain || [];

  return (
    <div className="min-h-screen bg-[#0E1612] text-[#F7F4EC] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-[#C8A86B]">
              <GitBranch className="h-3.5 w-3.5" />
              Journey Dependency &amp; Barrier Propagation Intelligence
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Origin to Service Dependency Graph
            </h1>
            <p className="mt-1 text-sm text-[#C5CEC9]">
              Click any stage to test Barrier Propagation — see how one broken stage invalidates downstream steps.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(routeResponse?.routes || []).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setSelectedRouteId(r.id);
                  setInjectedBreakIdx(null);
                }}
                className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                  selectedRoute?.id === r.id
                    ? "border-[#C8A86B] bg-[#1B4332] text-[#F7F4EC]"
                    : "border-white/15 bg-[#15211B] text-[#C5CEC9]"
                }`}
              >
                {r.title}
              </button>
            ))}
          </div>
        </header>

        {/* Connected Horizontal/Vertical Stage Pipeline */}
        <section className="rounded-2xl border border-[#283D32] bg-[#15211B] p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold">
              Connected Dependency Chain ({chain.length} stages)
            </h2>
            {injectedBreakIdx !== null && (
              <button
                type="button"
                onClick={() => setInjectedBreakIdx(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#C8A86B] px-3 py-1 text-xs text-[#E5C98B]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Propagation Test
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {chain.map((stage, idx) => {
              const propagatedBlocked = injectedBreakIdx !== null && idx >= injectedBreakIdx;
              const isTrigger = injectedBreakIdx === idx;
              const effectiveStatus = propagatedBlocked ? "blocked" : stage.status;

              return (
                <div
                  key={`${stage.stage_index}-${stage.node_id}`}
                  className={`relative rounded-xl border p-4 transition-colors ${
                    propagatedBlocked
                      ? "border-[#E06D65] bg-[#431B1A]/60"
                      : effectiveStatus === "blocked"
                        ? "border-[#E06D65]/60 bg-[#431B1A]/35"
                        : "border-white/15 bg-[#0E1612]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-num uppercase text-[#C8A86B]">
                      Stage {stage.stage_index} · {stage.stage_type.replace(/_/g, " ")}
                    </span>
                    <StatusBadge
                      state={effectiveStatus}
                      label={
                        isTrigger
                          ? "Simulated Failure"
                          : propagatedBlocked
                            ? "Downstream Unusable"
                            : effectiveStatus
                      }
                      dark
                    />
                  </div>

                  <h3 className="mt-2 font-display text-sm font-semibold">{stage.label}</h3>
                  <p className="mt-1.5 text-xs text-[#C5CEC9]">
                    {propagatedBlocked
                      ? isTrigger
                        ? `Simulated failure here breaks ${chain.length - idx - 1} downstream stage(s).`
                        : "Unreachable because an upstream journey dependency failed."
                      : stage.failure_impact}
                  </p>

                  {stage.breaking_profiles.length > 0 && (
                    <div className="mt-2 text-[11px] text-[#EAD2A2]">
                      Impacts: {stage.breaking_profiles.join(", ")}
                    </div>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-2.5 text-[11px]">
                    <span className="font-mono-num text-[#9FB0A6]">
                      Conf: {Math.round(stage.confidence * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setInjectedBreakIdx(isTrigger ? null : idx)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/20 px-2 py-1 hover:border-[#C8A86B]"
                    >
                      <OctagonX className="h-3 w-3 text-[#E06D65]" />
                      {isTrigger ? "Restore Stage" : "Simulate Failure"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0E1612] p-4 text-xs">
            <span>
              Notice how a single barrier at an entrance or elevator invalidates all subsequent steps unless Reverse Accessibility recovers the path.
            </span>
            <Link
              to="/reverse"
              className="inline-flex items-center gap-1.5 font-semibold text-[#C8A86B] hover:underline"
            >
              <span>Inspect Recovery Options</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
