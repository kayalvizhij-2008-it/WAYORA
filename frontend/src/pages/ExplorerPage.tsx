import { useMemo, useState } from "react";
import { Database, Loader2, Search, ShieldCheck } from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { WayoraMap } from "../components/WayoraMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";

export function ExplorerPage() {
  const { corridors, corridorId, setCorridorId, nodes, edges, barriers, refreshAll, userLocation } = useWayora();
  const activeCorridor = corridors.find((c) => c.id === corridorId) || corridors[0];

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);
  const [osmElements, setOsmElements] = useState<Array<Record<string, any>>>([]);
  const [osmNote, setOsmNote] = useState<string>("");
  const [osmLoading, setOsmLoading] = useState(false);

  const filteredNodes = useMemo(() => {
    return nodes.filter((n) => {
      if (typeFilter !== "all" && n.node_type !== typeFilter) return false;
      if (stateFilter !== "all" && n.verification_state !== stateFilter) return false;
      if (query && !n.name.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [nodes, typeFilter, stateFilter, query]);

  const filteredEdges = useMemo(() => {
    return edges.filter((e) => {
      if (stateFilter !== "all" && e.verification_state !== stateFilter) return false;
      if (query && !e.name.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [edges, stateFilter, query]);

  const handleFetchOsm = async () => {
    if (!activeCorridor || osmLoading) return;
    setOsmLoading(true);
    setOsmNote("Querying OpenStreetMap Overpass API…");
    try {
      const res = await api.fetchOverpass(activeCorridor.center[1], activeCorridor.center[0]);
      setOsmElements(res.elements || []);
      setOsmNote(
        res.external_used
          ? `Fetched ${res.elements.length} live OpenStreetMap elements across pathways, ramps, lifts, crossings, stations & facilities (missing tags remain marked UNKNOWN).`
          : res.notice || "External Overpass unavailable"
      );
    } catch (err: any) {
      setOsmNote(err?.message || "Overpass query failed");
    } finally {
      setOsmLoading(false);
    }
  };

  const handleMarkVerified = async (nodeId: string) => {
    await api.verifyInfrastructureNode(nodeId, "operational", "verified");
    await refreshAll();
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD8CA] pb-5">
          <div>
            <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
              Searchable Accessibility Inventory &amp; OpenStreetMap Provenance
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#143326]">
              Infrastructure Explorer
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Select Corridor"
              value={corridorId}
              onChange={(e) => setCorridorId(e.target.value)}
              className="rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs font-medium"
            >
              {corridors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={osmLoading}
              onClick={handleFetchOsm}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-4 py-2 text-xs font-semibold text-[#F7F4EC] disabled:opacity-60"
            >
              {osmLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C8A86B]" /> : <Database className="h-3.5 w-3.5 text-[#C8A86B]" />}
              {osmLoading ? "Querying Overpass…" : "Pull Overpass OSM Tags"}
            </button>
          </div>
        </header>

        {osmNote && (
          <div className="rounded-xl border border-[#2D6A4F]/30 bg-[#E4F2EA] px-4 py-2.5 text-xs text-[#143326]">
            {osmNote}
          </div>
        )}

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#4F6258]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search nodes, ramps, lifts, crossings, sidewalks…"
              className="w-full rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] pl-9 pr-3 py-2 text-xs"
            />
          </div>
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs"
          >
            <option value="all">All Asset Types</option>
            <option value="elevator">Elevators</option>
            <option value="ramp">Ramps</option>
            <option value="crossing">Crossings</option>
            <option value="rest_stop">Rest Stops</option>
            <option value="entrance">Entrances</option>
            <option value="transit_stop">Transit Stops</option>
            <option value="service_desk">Service Desks</option>
          </select>
          <select
            aria-label="Filter by verification state"
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs"
          >
            <option value="all">All Verification States</option>
            <option value="verified">Verified</option>
            <option value="community_reported">Community Reported</option>
            <option value="conflicting">Conflicting</option>
            <option value="stale">Stale</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 h-[480px] rounded-2xl overflow-hidden border border-[#DFD8CA]">
            <WayoraMap
              center={activeCorridor?.center || [77.5998, 12.9766]}
              zoom={15.1}
              theme="ivory"
              nodes={filteredNodes}
              edges={filteredEdges}
              barriers={barriers}
              userLocation={userLocation}
              focusCoords={focusCoords}
              osmOverlayElements={osmElements}
              onSelectNode={(n) => setFocusCoords([n.lng, n.lat])}
              heightClass="h-full"
            />
          </div>

          <div className="lg:col-span-6 space-y-3 max-h-[480px] overflow-y-auto pr-1">
            {filteredNodes.length === 0 && filteredEdges.length === 0 && osmElements.length === 0 && (
              <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/70 p-6 text-center text-xs text-[#4F6258]">
                No infrastructure records match your current search or filter criteria.
              </div>
            )}
            {osmElements.map((el) => (
              <div
                key={el.id}
                className="rounded-2xl border border-dashed border-[#2D6A4F]/40 bg-[#E4F2EA]/50 p-4 space-y-1.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusCoords([el.lng, el.lat])}
                    className="text-left font-display text-sm font-semibold text-[#143326] hover:underline"
                  >
                    {el.name}
                  </button>
                  <StatusBadge state={el.verification_state || "unknown"} />
                </div>
                <div className="font-mono-num text-[11px] text-[#35443C] flex flex-wrap gap-3">
                  <span>Category: {el.category}</span>
                  <span>wheelchair: {el.wheelchair}</span>
                  <span>ramp: {el.ramp}</span>
                  <span>kerb: {el.kerb}</span>
                  <span>Source: OpenStreetMap Overpass</span>
                </div>
              </div>
            ))}
            {filteredNodes.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setFocusCoords([n.lng, n.lat])}
                    className="text-left font-display text-sm font-semibold text-[#143326] hover:underline"
                  >
                    {n.name}
                  </button>
                  <div className="flex gap-1.5 shrink-0">
                    <StatusBadge state={n.status} />
                    <StatusBadge state={n.verification_state} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] font-mono-num text-[#4F6258]">
                  <span>Type: {n.node_type}</span>
                  <span>Source: {n.source.replace(/_/g, " ")}</span>
                  <span>Confidence: {Math.round(n.confidence * 100)}%</span>
                  <span>
                    Verified: {n.last_verified ? new Date(n.last_verified).toLocaleDateString() : "Never"}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-[11px] text-[#35443C]">
                    {Object.entries(n.attributes || {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(" · ") || "No structured attributes"}
                  </span>
                  {n.verification_state !== "verified" && (
                    <button
                      type="button"
                      onClick={() => handleMarkVerified(n.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2D6A4F] px-2.5 py-1 text-[11px] font-medium text-[#F7F4EC]"
                    >
                      <ShieldCheck className="h-3 w-3" /> Verify Now
                    </button>
                  )}
                </div>
              </div>
            ))}

            {filteredEdges.map((e) => (
              <div
                key={e.id}
                className="rounded-2xl border border-[#DFD8CA] bg-[#F7F4EC] p-4 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#143326]">{e.name}</span>
                  <StatusBadge state={e.verification_state} />
                </div>
                <div className="font-mono-num text-[11px] text-[#4F6258] flex flex-wrap gap-3">
                  <span>{Math.round(e.length_m)}m</span>
                  <span>Slope: {e.slope_pct !== null ? `${e.slope_pct}%` : "UNKNOWN"}</span>
                  <span>Width: {e.width_cm !== null ? `${e.width_cm}cm` : "UNKNOWN"}</span>
                  <span>Surface: {e.surface || "UNKNOWN"}</span>
                  <span>Source: {e.source}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
