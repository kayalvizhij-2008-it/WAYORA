import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { WayoraMap } from "../components/WayoraMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type { AuditLogEntry, RepairImpactEstimate } from "../types";

export function AuthorityPage() {
  const { corridors, corridorId, setCorridorId, nodes, edges, barriers, refreshAll, syncBarriersNow } = useWayora();
  const activeCorridor = corridors.find((c) => c.id === corridorId) || corridors[0];

  const [summary, setSummary] = useState<{
    open_barriers: number;
    resolved_barriers: number;
    unknown_infrastructure_items: number;
    stale_or_conflicting_items: number;
    verified_nodes: number;
    total_nodes: number;
  } | null>(null);
  const [queue, setQueue] = useState<RepairImpactEstimate[]>([]);
  const [gaps, setGaps] = useState<Array<Record<string, any>>>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [selectedRepair, setSelectedRepair] = useState<RepairImpactEstimate | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  const loadAuthority = async () => {
    const res = await api.getAuthoritySummary(corridorId);
    setSummary(res.summary);
    setQueue(res.priority_queue);
    setGaps(res.accessibility_gaps);
    setAuditLogs(res.audit_logs);
    if (res.priority_queue.length > 0 && !selectedRepair) {
      setSelectedRepair(res.priority_queue[0]);
    }
  };

  useEffect(() => {
    loadAuthority().catch(() => undefined);
  }, [corridorId, barriers.length]);

  const handleStatusChange = async (barrierId: string, nextStatus: string) => {
    setStatusSaving(true);
    try {
      await api.updateBarrierStatus(
        barrierId,
        nextStatus,
        `Authority updated repair status to ${nextStatus}`
      );
      await refreshAll();
      await loadAuthority();
    } finally {
      setStatusSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E1612] text-[#F7F4EC] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-[#C8A86B]">
              <ShieldAlert className="h-3.5 w-3.5" />
              Municipal &amp; Transit Authority Operations
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Authority Intelligence &amp; Repair Priority
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                syncBarriersNow();
                loadAuthority();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#15211B] px-3 py-2 text-xs font-medium hover:border-[#C8A86B]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Feed
            </button>
            <select
              aria-label="Select Corridor"
              value={corridorId}
              onChange={(e) => setCorridorId(e.target.value)}
              className="rounded-xl border border-white/20 bg-[#15211B] px-3 py-2 text-xs font-medium"
            >
              {corridors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Operational Telemetry Strip */}
        {summary && (
          <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "Open Barriers", val: summary.open_barriers, note: "Active obstructions" },
              { label: "Resolved Memory", val: summary.resolved_barriers, note: "Cleared & logged" },
              { label: "Unknown OSM Gaps", val: summary.unknown_infrastructure_items, note: "Require field audit" },
              { label: "Stale / Conflicting", val: summary.stale_or_conflicting_items, note: "Need re-verification" },
              { label: "Verified Nodes", val: `${summary.verified_nodes}/${summary.total_nodes}`, note: "Corridor coverage" },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#283D32] bg-[#15211B] p-4"
              >
                <div className="text-[11px] text-[#9FB0A6]">{item.label}</div>
                <div className="mt-1 font-display text-2xl font-semibold font-mono-num text-[#C8A86B]">
                  {item.val}
                </div>
                <div className="mt-0.5 text-[11px] text-[#7F8D85]">{item.note}</div>
              </div>
            ))}
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Repair Priority Queue + Status Controls */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
              <Wrench className="h-4 w-4 text-[#C8A86B]" />
              Prioritized Repair Queue (Ranked by Profile &amp; Route Impact)
            </h2>

            <div className="space-y-3">
              {queue.map((item) => {
                const isSelected = selectedRepair?.barrier_id === item.barrier_id;
                return (
                  <div
                    key={item.barrier_id}
                    className={`rounded-2xl border p-4 transition-colors ${
                      isSelected
                        ? "border-[#C8A86B] bg-[#1B2A22]"
                        : "border-[#283D32] bg-[#15211B]"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRepair(item)}
                        className="text-left font-display text-sm font-semibold hover:text-[#C8A86B]"
                      >
                        {item.barrier_title}
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-[#C8A86B]/20 px-2 py-0.5 font-mono-num text-xs font-semibold text-[#E5C98B]">
                          Priority {item.priority_score}
                        </span>
                        <StatusBadge state={item.resolution_status} dark />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[#C5CEC9]">
                      <span>Severity: {item.severity}</span>
                      <span>Unblocks {item.recovered_journeys_estimate} journey(s)</span>
                      <span>Impacted DNA: {item.affected_profiles.join(", ")}</span>
                    </div>

                    <p className="mt-2 text-xs text-[#8CE0B4]">
                      Redesign Recommendation: {item.redesign_suggestion}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
                      <span className="text-[11px] text-[#9FB0A6]">Update Status:</span>
                      {["verified", "scheduled", "in_repair", "resolved"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={statusSaving || item.resolution_status === st}
                          onClick={() => handleStatusChange(item.barrier_id, st)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border ${
                            item.resolution_status === st
                              ? "border-[#40916C] bg-[#1B4332] text-[#8CE0B4]"
                              : "border-white/15 bg-[#0E1612] hover:border-[#C8A86B]"
                          }`}
                        >
                          {st.replace("_", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Map + Repair Impact Simulator + Gaps */}
          <div className="lg:col-span-5 space-y-5">
            <div className="h-64 rounded-2xl overflow-hidden border border-[#283D32]">
              <WayoraMap
                center={activeCorridor?.center || [77.5998, 12.9766]}
                zoom={15.0}
                theme="dark"
                nodes={nodes}
                edges={edges}
                barriers={barriers}
                heightClass="h-full"
              />
            </div>

            {selectedRepair && (
              <div className="rounded-2xl border border-[#C8A86B]/50 bg-[#1B2A22] p-5 space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase text-[#C8A86B]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Repair Impact Simulator
                </div>
                <h3 className="font-display text-base font-semibold">
                  If &ldquo;{selectedRepair.barrier_title}&rdquo; is repaired:
                </h3>
                <ul className="space-y-1 text-xs text-[#D7D2C5]">
                  <li>
                    <CheckCircle2 className="inline h-3.5 w-3.5 text-[#74C69D] mr-1" />
                    Restores <strong>{selectedRepair.recovered_journeys_estimate}</strong> verified route strategy(ies).
                  </li>
                  <li>
                    <CheckCircle2 className="inline h-3.5 w-3.5 text-[#74C69D] mr-1" />
                    Re-enables access for: <strong>{selectedRepair.affected_profiles.join(", ")}</strong>.
                  </li>
                  <li>
                    <CheckCircle2 className="inline h-3.5 w-3.5 text-[#74C69D] mr-1" />
                    Unblocks dependency stage: <code className="text-[#E5C98B]">{selectedRepair.dependency_stages_unblocked.join(", ")}</code>.
                  </li>
                </ul>
              </div>
            )}

            {/* Geographic Gaps */}
            <div className="rounded-2xl border border-[#283D32] bg-[#15211B] p-4 space-y-2.5">
              <h3 className="font-display text-sm font-semibold">
                Geographic &amp; Verification Gaps ({gaps.length})
              </h3>
              <div className="max-h-40 overflow-y-auto space-y-2 text-xs">
                {gaps.map((g) => (
                  <div key={g.id} className="rounded-lg bg-[#0E1612] p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{g.name}</span>
                      <StatusBadge state={g.verification_state} dark />
                    </div>
                    <div className="text-[11px] text-[#9FB0A6] mt-0.5">{g.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Immutable Audit Log */}
        <section className="rounded-2xl border border-[#283D32] bg-[#15211B] p-5">
          <div className="flex items-center gap-2 mb-3">
            <ClipboardList className="h-4 w-4 text-[#C8A86B]" />
            <h2 className="font-display text-base font-semibold">Evidence &amp; Action Audit Log</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#9FB0A6]">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {auditLogs.slice(0, 12).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-4 font-mono-num text-[11px] text-[#9FB0A6]">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-4">{log.actor_role}</td>
                    <td className="py-2 pr-4 font-mono-num text-[#C8A86B]">{log.action}</td>
                    <td className="py-2 text-[#D7D2C5]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
