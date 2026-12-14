import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FlaskConical, Layers, Plus, RotateCcw, Trash2 } from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { WayoraMap } from "../components/WayoraMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";

interface SimOverride {
  type: string;
  target_id: string;
  label: string;
}

const SCENARIO_TYPES = [
  { id: "elevator_outage", label: "Simulate Elevator Outage" },
  { id: "blocked_footpath", label: "Simulate Blocked Footpath" },
  { id: "closed_entrance", label: "Simulate Closed Entrance" },
  { id: "missing_ramp", label: "Simulate Missing Ramp" },
  { id: "construction", label: "Simulate Construction Diversion" },
  { id: "repair_barrier", label: "Simulate Infrastructure Repair" },
];

export function TwinPage() {
  const [searchParams] = useSearchParams();
  const { corridors, corridorId, originId, destinationId, activeProfile, nodes, edges, barriers } =
    useWayora();
  const activeCorridor = corridors.find((c) => c.id === corridorId) || corridors[0];

  const [scenarioType, setScenarioType] = useState("closed_entrance");
  const [targetId, setTargetId] = useState(
    searchParams.get("node") || "blr-atrium-garden-entrance"
  );
  const [overrides, setOverrides] = useState<SimOverride[]>([
    {
      type: "closed_entrance",
      target_id: searchParams.get("node") || "blr-atrium-garden-entrance",
      label: "Simulated closed entrance scenario",
    },
  ]);
  const [simResult, setSimResult] = useState<any>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (nodes.length > 0 && !nodes.some((n) => n.id === targetId)) {
      const candidate = nodes.find((n) => n.node_type === "elevator" || n.node_type === "ramp") || nodes[0];
      setTargetId(candidate.id);
    }
  }, [nodes]);

  const runSimulation = async (list: SimOverride[]) => {
    setRunning(true);
    try {
      const res = await api.simulateTwin({
        corridor: corridorId,
        origin_id: originId,
        destination_id: destinationId,
        profile: activeProfile,
        overrides: list.map((o) => ({ type: o.type, target_id: o.target_id })),
      });
      setSimResult(res);
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    runSimulation(overrides);
  }, [corridorId, activeProfile.id, overrides.length]);

  const addOverride = () => {
    const node = nodes.find((n) => n.id === targetId);
    const edge = edges.find((e) => e.id === targetId);
    const targetName = node?.name || edge?.name || targetId;
    const next = [
      ...overrides,
      { type: scenarioType, target_id: targetId, label: `${scenarioType.replace(/_/g, " ")} @ ${targetName}` },
    ];
    setOverrides(next);
  };

  return (
    <div className="min-h-screen bg-[#0E1612] text-[#F7F4EC] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        {/* Explicit Simulation Warning Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[#C8A86B] bg-[#2E2616] px-4 py-2.5 text-xs text-[#E5C98B]">
          <span className="inline-flex items-center gap-2 font-medium">
            <FlaskConical className="h-4 w-4" />
            SIMULATED DIGITAL TWIN ENVIRONMENT — Counterfactual conditions shown here do not alter live field reports.
          </span>
          <StatusBadge state="simulated_twin" label="SIMULATED MODEL" dark />
        </div>

        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase text-[#74C69D]">
              <Layers className="h-3.5 w-3.5" />
              Accessibility Digital Twin
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Infrastructure Outage &amp; Repair Simulator
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setOverrides([])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#15211B] px-3.5 py-2 text-xs font-medium hover:border-[#C8A86B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear All Simulations
          </button>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#283D32] bg-[#15211B] p-5 space-y-4">
              <h2 className="font-display text-base font-semibold">Inject Virtual Condition</h2>

              <label className="block text-xs text-[#C5CEC9]">
                Simulation Type
                <select
                  value={scenarioType}
                  onChange={(e) => setScenarioType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E1612] px-3 py-2 text-xs text-[#F7F4EC]"
                >
                  {SCENARIO_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-[#C5CEC9]">
                Target Node or Segment
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#0E1612] px-3 py-2 text-xs text-[#F7F4EC]"
                >
                  {nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      Node: {n.name} ({n.node_type})
                    </option>
                  ))}
                  {edges.map((e) => (
                    <option key={e.id} value={e.id}>
                      Path: {e.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={addOverride}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#C8A86B] py-2.5 text-xs font-semibold text-[#0E1612]"
              >
                <Plus className="h-4 w-4" />
                Add Simulated Condition
              </button>

              {/* Active Simulated Conditions */}
              <div className="space-y-2 pt-2">
                {overrides.map((ov, i) => (
                  <div
                    key={`${ov.target_id}-${i}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#C8A86B]/50 bg-[#252014] px-3 py-2 text-xs"
                  >
                    <span className="truncate">{ov.label}</span>
                    <button
                      type="button"
                      onClick={() => setOverrides((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label="Remove simulation override"
                      className="text-[#F6B4AF] hover:text-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {simResult && (
              <div className="rounded-2xl border border-[#283D32] bg-[#15211B] p-5 space-y-3 text-xs">
                <div className="font-display text-sm font-semibold">
                  Baseline vs. Simulated Twin Delta
                </div>
                <div className="grid grid-cols-2 gap-3 font-mono-num">
                  <div className="rounded-xl bg-[#0E1612] p-3">
                    <div className="text-[#9FB0A6]">Baseline Usable Routes</div>
                    <div className="mt-1 text-xl font-semibold text-[#74C69D]">
                      {simResult.baseline.usable_routes_count}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0E1612] p-3">
                    <div className="text-[#9FB0A6]">Simulated Twin Usable</div>
                    <div className="mt-1 text-xl font-semibold text-[#E5C98B]">
                      {simResult.simulated.usable_routes_count}
                    </div>
                  </div>
                </div>
                <p className="text-[#D7D2C5]">{simResult.delta.impact_summary}</p>
                {simResult.simulated.reverse_accessibility && (
                  <div className="rounded-xl border border-white/10 bg-[#0E1612] p-3">
                    <div className="font-semibold text-[#C8A86B]">Simulated Recovery Recommendation:</div>
                    <p className="mt-1 text-[#C5CEC9]">
                      {simResult.simulated.reverse_accessibility.minimum_fix_summary}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 h-[540px] rounded-2xl overflow-hidden border border-[#283D32]">
            <WayoraMap
              center={activeCorridor?.center || [77.5998, 12.9766]}
              zoom={15.1}
              theme="dark"
              nodes={simResult?.simulated_nodes || nodes}
              edges={simResult?.simulated_edges || edges}
              barriers={barriers}
              routes={simResult?.simulated?.routes || []}
              selectedRouteId={simResult?.simulated?.routes?.[0]?.id}
              simulatedLabel={running ? "SIMULATING…" : "SIMULATED DIGITAL TWIN"}
              heightClass="h-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
