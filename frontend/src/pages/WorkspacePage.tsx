import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Database,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  MapPin,
  OctagonX,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { MapLayerToggles, WayoraMap } from "../components/WayoraMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type { BarrierReport, GeoPlaceResult, IndiaSearchResult, InfrastructureNode } from "../types";

export function WorkspacePage() {
  const navigate = useNavigate();
  const {
    corridors,
    corridorId,
    setCorridorId,
    profiles,
    activeProfile,
    setActiveProfile,
    originId,
    setOriginId,
    destinationId,
    setDestinationId,
    nodes,
    edges,
    barriers,
    routeResponse,
    selectedRoute,
    setSelectedRouteId,
    selectedObject,
    setSelectedObject,
    loadingRoutes,
    errorMsg,
    recomputeRoutes,
    refreshAll,
    userLocation,
    geoPermission,
    geoError,
    enableLiveLocation,
    disableLiveLocation,
    userRecenterSeq,
    triggerRecenterOnUser,
    pollIntervalSec,
    setPollIntervalSec,
    lastBarrierSync,
    syncingBarriers,
    syncBarriersNow,
    indiaSummary,
    selectedStateCode,
    selectedStateDetail,
    indiaLoading,
    indiaResetSeq,
    selectIndiaState,
    resetToIndiaView,
    updateAccessibilityPrefs,
  } = useWayora();

  const [mapScope, setMapScope] = useState<"corridor" | "india">("corridor");
  const [strategyFilter, setStrategyFilter] = useState<string>("all");
  const [stateFilter, setStateFilter] = useState<"all" | "states" | "uts">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<GeoPlaceResult & { kind?: string; iso_code?: string; corridor_id?: string | null }>>([]);
  const [searchProvider, setSearchProvider] = useState<string>("");
  const [searchingGeo, setSearchingGeo] = useState(false);
  const [focusCoords, setFocusCoords] = useState<[number, number] | null>(null);
  const [timelineExpanded, setTimelineExpanded] = useState(true);
  const [intelOpen, setIntelOpen] = useState(true);
  const [commandExpanded, setCommandExpanded] = useState(true);
  const [mobileRoutesDrawer, setMobileRoutesDrawer] = useState(false);
  const [osmElements, setOsmElements] = useState<Array<Record<string, any>>>([]);
  const [osmStatus, setOsmStatus] = useState<string>("");
  const [osmLoading, setOsmLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [layers, setLayers] = useState<MapLayerToggles>({
    showRoutes: true,
    showStepFreeRoutes: true,
    showLowSensoryRoutes: true,
    showInfra: true,
    showPublicFacilities: true,
    showBarriers: true,
    showCommunityReports: true,
    showResolvedBarriers: false,
    showUserLocation: true,
    showUnknown: true,
    showIndiaBoundaries: true,
    showDistricts: true,
    showIndiaHubs: true,
  });

  const activeCorridor = useMemo(
    () => corridors.find((c) => c.id === corridorId) || corridors[0],
    [corridors, corridorId]
  );

  const visibleRoutes = useMemo(() => {
    const all = routeResponse?.routes || [];
    if (strategyFilter === "all") return all;
    return all.filter((r) => r.strategy === strategyFilter);
  }, [routeResponse, strategyFilter]);

  const filteredIndiaStates = useMemo(() => {
    const list = indiaSummary?.states || [];
    if (stateFilter === "states") return list.filter((s) => !s.is_ut);
    if (stateFilter === "uts") return list.filter((s) => s.is_ut);
    return list;
  }, [indiaSummary, stateFilter]);

  const handlePlaceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchingGeo(true);
    try {
      if (mapScope === "india" && api.searchIndia) {
        const res = await api.searchIndia(searchQuery);
        setSearchResults(
          (res.results as IndiaSearchResult[]).map((r) => ({
            id: r.id,
            display_name: r.display_name,
            lat: r.lat,
            lng: r.lng,
            node_id: null,
            source: r.source,
            verification_state: r.verification_state,
            kind: r.kind,
            iso_code: r.iso_code,
            corridor_id: r.corridor_id,
          }))
        );
        setSearchProvider(res.provider);
      } else {
        const res = await api.searchGeo(searchQuery, corridorId);
        setSearchResults(res.results);
        setSearchProvider(res.provider);
      }
    } catch (err: any) {
      setSearchProvider(err?.message || "Search error");
    } finally {
      setSearchingGeo(false);
    }
  };

  const handleSnapOriginToUser = () => {
    if (!userLocation) {
      enableLiveLocation();
      return;
    }
    setFocusCoords([userLocation.lng, userLocation.lat]);
    let bestNode: InfrastructureNode | null = null;
    let bestDist = Infinity;
    nodes.forEach((n) => {
      const d = Math.hypot(n.lat - userLocation.lat, n.lng - userLocation.lng);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    });
    if (bestNode) {
      setOriginId((bestNode as InfrastructureNode).id);
    }
  };

  const handleLoadLiveOSM = async () => {
    if (osmLoading) return;
    const targetCoords =
      mapScope === "india" && selectedStateDetail
        ? [selectedStateDetail.centroid[1], selectedStateDetail.centroid[0]]
        : activeCorridor
          ? [activeCorridor.center[1], activeCorridor.center[0]]
          : [12.9766, 77.5998];

    setOsmLoading(true);
    setOsmStatus("Querying Overpass API…");
    try {
      const res = await api.fetchOverpass(targetCoords[0], targetCoords[1]);
      setOsmElements(res.elements || []);
      setOsmStatus(
        res.external_used
          ? `Loaded ${res.elements.length} live OSM features (${res.provider})`
          : res.notice || "Overpass unreachable"
      );
    } catch (err: any) {
      setOsmStatus(err?.message || "Overpass query failed");
    } finally {
      setOsmLoading(false);
    }
  };

  const handleVerifyNodeQuick = async (node: InfrastructureNode) => {
    setActionBusy(true);
    try {
      const updated = await api.verifyInfrastructureNode(node.id, "operational", "verified");
      setSelectedObject({ kind: "node", data: updated });
      await refreshAll();
    } finally {
      setActionBusy(false);
    }
  };

  const handleBarrierVerifyQuick = async (barrier: BarrierReport, action: "confirm" | "resolve") => {
    setActionBusy(true);
    try {
      const updated = await api.verifyBarrier(barrier.id, action);
      setSelectedObject({ kind: "barrier", data: updated });
      await refreshAll();
    } finally {
      setActionBusy(false);
    }
  };

  const switchToIndiaAtlas = () => {
    setMapScope("india");
    setFocusCoords(null);
    resetToIndiaView();
  };

  const mapCenter: [number, number] =
    mapScope === "india"
      ? selectedStateDetail?.centroid || [78.9629, 22.5937]
      : activeCorridor?.center || [77.5998, 12.9766];
  const mapZoom =
    mapScope === "india" ? (selectedStateDetail ? 6.2 : 4.1) : activeCorridor?.zoom || 15.1;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#101A16] text-[#E9E5D9]">
      {/* 1. Compact Floating Navigation Rail */}
      <SpatialNavRail variant="floating-dark" />

      {/* 2. Single Shared MapLibre Geographical Canvas */}
      <main className="h-full w-full md:pl-20 md:pr-3 md:py-3 pt-14">
        <div className="relative h-full w-full">
          <WayoraMap
            center={mapCenter}
            zoom={mapZoom}
            theme="dark"
            nodes={nodes}
            edges={edges}
            barriers={barriers}
            routes={visibleRoutes}
            selectedRouteId={selectedRoute?.id}
            onSelectRoute={(id) => setSelectedRouteId(id)}
            onSelectNode={(node) => {
              setSelectedObject({ kind: "node", data: node });
              setFocusCoords([node.lng, node.lat]);
            }}
            onSelectBarrier={(barrier) => {
              setSelectedObject({ kind: "barrier", data: barrier });
              setFocusCoords([barrier.lng, barrier.lat]);
            }}
            focusCoords={focusCoords}
            userLocation={userLocation}
            geoPermission={geoPermission}
            userRecenterSeq={userRecenterSeq}
            onRecenterUser={triggerRecenterOnUser}
            layers={layers}
            osmOverlayElements={osmElements}
            indiaStates={indiaSummary?.states || []}
            selectedStateIso={selectedStateCode}
            indiaResetSeq={indiaResetSeq}
            onSelectState={(iso) => {
              setMapScope("india");
              selectIndiaState(iso, { fetchOsm: false, jumpToCorridor: false });
            }}
            onSelectHub={(hub) => {
              setFocusCoords([hub.lng, hub.lat]);
              if (hub.corridor_id) {
                setMapScope("corridor");
                setCorridorId(hub.corridor_id);
              }
            }}
            onResetIndia={switchToIndiaAtlas}
            heightClass="h-full"
          />

          {/* 3. Floating Journey & India Atlas Command Panel (Top-Left) */}
          <section
            aria-label="Journey Command Panel"
            className="absolute left-3 top-3 z-20 w-[calc(100%-1.5rem)] max-w-sm rounded-2xl border border-white/12 bg-[#101A16]/95 p-3.5 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[#C5A46D]" />
                <h1 className="font-display text-sm font-semibold">Spatial Command</h1>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={switchToIndiaAtlas}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium border ${
                    mapScope === "india"
                      ? "border-[#C5A46D] bg-[#173D30] text-[#E9E5D9]"
                      : "border-white/15 bg-[#14221C] text-[#A5B0A8] hover:text-white"
                  }`}
                >
                  <Globe className="h-3 w-3 text-[#C5A46D]" />
                  <span>Full India</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMapScope("corridor");
                    selectIndiaState(null);
                  }}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium border ${
                    mapScope === "corridor"
                      ? "border-[#C5A46D] bg-[#173D30] text-[#E9E5D9]"
                      : "border-white/15 bg-[#14221C] text-[#A5B0A8] hover:text-white"
                  }`}
                >
                  Street Routes
                </button>
                <button
                  type="button"
                  onClick={() => setCommandExpanded((v) => !v)}
                  aria-label={commandExpanded ? "Collapse command panel" : "Expand command panel"}
                  className="md:hidden rounded-lg border border-white/15 p-1 text-xs"
                >
                  {commandExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {commandExpanded && (
              <>
                {mapScope === "india" ? (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-[#A5B0A8]">
                      <span>
                        India Coverage: <strong className="text-[#E9E5D9]">{indiaSummary?.states_count ?? 28} States</strong> ·{" "}
                        <strong className="text-[#E9E5D9]">{indiaSummary?.ut_count ?? 8} UTs</strong>
                      </span>
                      <button
                        type="button"
                        onClick={resetToIndiaView}
                        className="text-[#C5A46D] hover:underline"
                      >
                        Reset View
                      </button>
                    </div>

                    <select
                      aria-label="Select Indian State or Union Territory"
                      value={selectedStateCode || ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        selectIndiaState(val || null);
                      }}
                      className="w-full rounded-xl border border-[#28664A] bg-[#14221C] px-2.5 py-2 text-xs text-[#E9E5D9]"
                    >
                      <option value="">All India ({indiaSummary?.total_districts ?? 724} Districts Overview)</option>
                      {(indiaSummary?.states || []).map((st) => (
                        <option key={st.iso_code} value={st.iso_code}>
                          {st.name} ({st.is_ut ? "UT" : "State"} · {st.district_count} dist.)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    {/* Corridor Selector + Active DNA */}
                    <div className="mt-2.5 flex items-center gap-2">
                      <select
                        aria-label="Select Corridor"
                        value={corridorId}
                        onChange={(e) => setCorridorId(e.target.value)}
                        className="flex-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-xs text-[#E9E5D9]"
                      >
                        {corridors.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="mt-2">
                      <div className="flex items-center justify-between text-[11px] text-[#A5B0A8] mb-1">
                        <span>Active Accessibility DNA</span>
                        <Link to="/onboarding" className="text-[#C5A46D] hover:underline">
                          Customize
                        </Link>
                      </div>
                      <select
                        aria-label="Select Accessibility DNA Profile"
                        value={activeProfile.id}
                        onChange={(e) => {
                          const found = profiles.find((p) => p.id === e.target.value);
                          if (found) {
                            setActiveProfile(found);
                            recomputeRoutes(found);
                          }
                        }}
                        className="w-full rounded-xl border border-[#28664A] bg-[#14221C] px-2.5 py-2 text-xs font-medium text-[#E9E5D9]"
                      >
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Origin / Destination + Live GPS */}
                    <div className="mt-2.5 grid grid-cols-1 gap-2">
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="Select Origin"
                          value={originId}
                          onChange={(e) => setOriginId(e.target.value)}
                          className="flex-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-xs text-[#E9E5D9]"
                        >
                          {nodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              From: {n.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={geoPermission === "active" ? disableLiveLocation : enableLiveLocation}
                          title={geoPermission === "active" ? "Stop live GPS watch" : "Enable live browser GPS location"}
                          aria-label={geoPermission === "active" ? "Stop live GPS tracking" : "Enable live GPS tracking"}
                          className={`rounded-lg border p-1.5 transition-colors ${
                            geoPermission === "active"
                              ? "border-[#74C69D] bg-[#173D30] text-[#8CE0B4]"
                              : "border-white/15 bg-[#14221C] text-[#C5A46D] hover:border-[#C5A46D]"
                          }`}
                        >
                          <Crosshair className="h-4 w-4" />
                        </button>
                      </div>

                      {geoPermission !== "idle" && (
                        <div
                          aria-live="polite"
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#14221C] px-2.5 py-1.5 text-[11px]"
                        >
                          {geoPermission === "requesting" && (
                            <span className="text-[#EAD2A2]">Requesting GPS permission…</span>
                          )}
                          {geoPermission === "active" && userLocation && (
                            <>
                              <span className="text-[#8CE0B4] font-mono-num truncate">
                                Live GPS ±{userLocation.accuracyM}m ({userLocation.lat.toFixed(4)}, {userLocation.lng.toFixed(4)})
                              </span>
                              <button
                                type="button"
                                onClick={handleSnapOriginToUser}
                                className="shrink-0 text-[#C5A46D] font-medium hover:underline"
                              >
                                Snap Origin
                              </button>
                            </>
                          )}
                          {(geoPermission === "denied" || geoPermission === "unavailable") && (
                            <span className="text-[#F6B4AF]">{geoError || "GPS unavailable."}</span>
                          )}
                        </div>
                      )}

                      <select
                        aria-label="Select Destination"
                        value={destinationId}
                        onChange={(e) => setDestinationId(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-xs text-[#E9E5D9]"
                      >
                        {nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            To: {n.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => recomputeRoutes()}
                          disabled={loadingRoutes}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#28664A] px-3 py-2 text-xs font-semibold text-[#E9E5D9] hover:bg-[#317A59] disabled:opacity-60"
                        >
                          {loadingRoutes && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>{loadingRoutes ? "Verifying Pathway…" : "Verify & Route Journey"}</span>
                        </button>
                        <Link
                          to="/compare"
                          className="rounded-xl border border-white/15 bg-[#14221C] px-2.5 py-2 text-xs text-[#A5B0A8] hover:border-[#C5A46D] hover:text-white"
                        >
                          Compare
                        </Link>
                      </div>
                    </div>
                  </>
                )}

                {/* Unified Search (India States/Districts/Hubs OR Nominatim/Local) */}
                <form onSubmit={handlePlaceSearch} className="mt-2.5 flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#A5B0A8]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        mapScope === "india"
                          ? "Search any Indian state, district or city…"
                          : "Search place or landmark (Nominatim/Local)"
                      }
                      aria-label="Search place or landmark"
                      className="w-full rounded-lg border border-white/15 bg-[#14221C] pl-8 pr-2.5 py-1.5 text-xs text-[#E9E5D9] placeholder:text-[#78887F]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searchingGeo}
                    className="rounded-lg border border-white/15 bg-[#173D30] px-2.5 py-1.5 text-xs font-medium"
                  >
                    {searchingGeo ? "…" : "Find"}
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div className="mt-2 max-h-32 overflow-y-auto rounded-xl border border-white/10 bg-[#14221C] p-1.5 text-xs space-y-1">
                    <div className="flex items-center justify-between px-1.5 text-[10px] text-[#A5B0A8]">
                      <span>Source: {searchProvider}</span>
                      <button type="button" onClick={() => setSearchResults([])} className="hover:text-white">
                        Clear
                      </button>
                    </div>
                    {searchResults.slice(0, 6).map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          if (r.kind === "state" && r.iso_code) {
                            setMapScope("india");
                            selectIndiaState(r.iso_code);
                          } else if (r.corridor_id) {
                            setMapScope("corridor");
                            setCorridorId(r.corridor_id);
                          } else {
                            setFocusCoords([r.lng, r.lat]);
                            if (r.node_id) setDestinationId(r.node_id);
                          }
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left hover:bg-[#173D30]"
                      >
                        <span className="truncate pr-2">{r.display_name}</span>
                        <StatusBadge state={r.verification_state} dark />
                      </button>
                    ))}
                  </div>
                )}

                {/* Route Filters + Mobile Drawer Trigger */}
                {mapScope === "corridor" && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {[
                      { id: "all", label: "All" },
                      { id: "step_free", label: "Step-Free" },
                      { id: "low_sensory", label: "Low-Sensory" },
                      { id: "min_effort", label: "Min-Effort" },
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setStrategyFilter(s.id)}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                          strategyFilter === s.id
                            ? "bg-[#C5A46D] text-[#101A16]"
                            : "bg-[#14221C] text-[#A5B0A8] hover:text-white"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setMobileRoutesDrawer((v) => !v)}
                      className="md:hidden ml-auto rounded-md border border-[#C5A46D]/50 bg-[#252014] px-2 py-1 text-[11px] font-medium text-[#E5C98B]"
                    >
                      {mobileRoutesDrawer ? "Hide Panel" : `Intel (${visibleRoutes.length})`}
                    </button>
                  </div>
                )}

                {mapScope === "india" && (
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex gap-1 text-[11px]">
                      {(["all", "states", "uts"] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setStateFilter(f)}
                          className={`rounded-md px-2 py-1 capitalize ${
                            stateFilter === f ? "bg-[#C5A46D] text-[#101A16] font-medium" : "bg-[#14221C] text-[#A5B0A8]"
                          }`}
                        >
                          {f === "uts" ? "UTs" : f}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileRoutesDrawer((v) => !v)}
                      className="md:hidden rounded-md border border-[#C5A46D]/50 bg-[#252014] px-2 py-1 text-[11px] text-[#E5C98B]"
                    >
                      {mobileRoutesDrawer ? "Hide States" : "States Intel"}
                    </button>
                  </div>
                )}

                {/* Real-Time Data Feed Sync Status */}
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[10px] text-[#A5B0A8]">
                  <span className="truncate">
                    API Online · Sync:{" "}
                    {lastBarrierSync ? new Date(lastBarrierSync).toLocaleTimeString() : "Ready"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Barrier sync refresh interval"
                      value={pollIntervalSec}
                      onChange={(e) => setPollIntervalSec(Number(e.target.value))}
                      className="rounded border border-white/10 bg-[#14221C] px-1.5 py-0.5 text-[10px] text-[#E9E5D9]"
                    >
                      <option value={15}>15s poll</option>
                      <option value={30}>30s poll</option>
                      <option value={60}>60s poll</option>
                      <option value={0}>Manual</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => syncBarriersNow()}
                      disabled={syncingBarriers}
                      aria-label="Refresh barriers now"
                      className="rounded border border-white/10 bg-[#14221C] p-1 hover:border-[#C5A46D]"
                    >
                      <RefreshCw className={`h-3 w-3 ${syncingBarriers ? "animate-spin" : ""}`} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* 4. Right Contextual Panel: Either Full India State Drill-Down OR Street Corridor Intelligence */}
          <section
            aria-label="Contextual Accessibility Intelligence"
            className={`${
              mobileRoutesDrawer ? "flex" : "hidden"
            } md:flex absolute right-3 top-20 md:top-24 z-20 w-[calc(100%-1.5rem)] md:w-80 lg:w-96 max-h-[calc(100%-10rem)] flex-col rounded-2xl border border-white/12 bg-[#101A16]/95 shadow-2xl backdrop-blur-md overflow-hidden`}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <div className="text-[11px] font-mono-num uppercase text-[#C5A46D]">
                  {mapScope === "india"
                    ? selectedStateDetail
                      ? `${selectedStateDetail.admin_type} Intelligence`
                      : "Full India Accessibility Atlas"
                    : "Whole-Journey Verification"}
                </div>
                <h2 className="font-display text-sm font-semibold">
                  {mapScope === "india"
                    ? selectedStateDetail
                      ? `${selectedStateDetail.name} (${selectedStateDetail.iso_code})`
                      : `${indiaSummary?.total_units ?? 36} States & UTs`
                    : routeResponse
                      ? `${routeResponse.origin_label.split("—")[0]} → ${routeResponse.destination_label.split("—")[0]}`
                      : "Evaluating Corridor"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIntelOpen((o) => !o)}
                aria-label={intelOpen ? "Collapse intelligence panel" : "Expand intelligence panel"}
                className="rounded-lg border border-white/10 p-1 hover:border-[#C5A46D]"
              >
                {intelOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>

            {intelOpen && (
              <div className="overflow-y-auto p-3.5 space-y-3">
                {mapScope === "india" ? (
                  selectedStateDetail ? (
                    <div className="space-y-3 text-xs">
                      {indiaLoading && (
                        <div className="flex items-center gap-2 text-[#C5A46D]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading state telemetry…
                        </div>
                      )}
                      <div className="grid grid-cols-3 gap-2 font-mono-num">
                        <div className="rounded-xl border border-white/10 bg-[#14221C] p-2.5">
                          <div className="text-[10px] text-[#A5B0A8]">Districts</div>
                          <div className="text-base font-semibold text-[#C5A46D]">
                            {selectedStateDetail.district_count}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#14221C] p-2.5">
                          <div className="text-[10px] text-[#A5B0A8]">Hubs</div>
                          <div className="text-base font-semibold text-[#74C69D]">
                            {selectedStateDetail.hubs.length}
                          </div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-[#14221C] p-2.5">
                          <div className="text-[10px] text-[#A5B0A8]">Barriers</div>
                          <div className="text-base font-semibold text-[#E9E5D9]">
                            {selectedStateDetail.active_barriers_count}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-white/10 bg-[#14221C] p-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-[#A5B0A8]">Capital:</span>
                          <span className="font-medium">{selectedStateDetail.capital}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[#A5B0A8]">Primary Voice Languages:</span>
                          <div className="flex gap-1">
                            {selectedStateDetail.languages.slice(0, 3).map((lc) => (
                              <button
                                key={lc}
                                type="button"
                                onClick={() => updateAccessibilityPrefs({ preferred_language: lc })}
                                className="rounded bg-[#173D30] px-1.5 py-0.5 font-mono-num text-[10px] uppercase text-[#C5A46D] hover:border hover:border-[#C5A46D]"
                              >
                                {lc}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {selectedStateDetail.corridor_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setCorridorId(selectedStateDetail.corridor_id!);
                            setMapScope("corridor");
                          }}
                          className="w-full rounded-xl bg-[#C5A46D] py-2 text-xs font-semibold text-[#101A16] hover:bg-[#D5B67E]"
                        >
                          Open Street Accessibility Corridor ({selectedStateDetail.corridor_id})
                        </button>
                      )}

                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-[#C5A46D]">
                          Accessible Transit &amp; Civic Hubs
                        </div>
                        {selectedStateDetail.hubs.map((hub) => (
                          <button
                            key={hub.id}
                            type="button"
                            onClick={() => setFocusCoords([hub.lng, hub.lat])}
                            className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#14221C] p-2.5 text-left hover:border-[#C5A46D]"
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">{hub.name}</div>
                              <div className="text-[10px] text-[#A5B0A8]">{hub.hub_type.replace(/_/g, " ")}</div>
                            </div>
                            <StatusBadge state={String(hub.verification_state)} dark />
                          </button>
                        ))}
                      </div>

                      <div>
                        <div className="text-[11px] font-semibold text-[#C5A46D] mb-1.5">
                          Official Districts ({selectedStateDetail.districts.length})
                        </div>
                        <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1">
                          {selectedStateDetail.districts.map((dist) => (
                            <span
                              key={dist}
                              className="rounded-md border border-white/10 bg-[#14221C] px-2 py-0.5 text-[10px] text-[#A5B0A8]"
                            >
                              {dist}
                            </span>
                          ))}
                        </div>
                      </div>

                      <p className="text-[10px] text-[#A5B0A8] leading-relaxed">
                        {selectedStateDetail.data_notice}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <p className="text-[11px] text-[#A5B0A8]">
                        Click any Indian State or Union Territory on the map or select below to inspect district coverage,
                        hubs, barriers, and regional language voice assistance.
                      </p>
                      <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                        {filteredIndiaStates.map((st) => (
                          <button
                            key={st.iso_code}
                            type="button"
                            onClick={() => selectIndiaState(st.iso_code)}
                            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-[#14221C] px-3 py-2 text-left hover:border-[#C5A46D]"
                          >
                            <div>
                              <div className="font-medium text-[#E9E5D9]">{st.name}</div>
                              <div className="text-[10px] text-[#A5B0A8]">
                                {st.admin_type} · {st.district_count} districts · {st.hub_count} hubs
                              </div>
                            </div>
                            {st.corridor_id ? (
                              <span className="rounded bg-[#173D30] px-1.5 py-0.5 text-[10px] text-[#C5A46D]">
                                Deep Street
                              </span>
                            ) : (
                              <MapPin className="h-3.5 w-3.5 text-[#A5B0A8]" />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                ) : (
                  <>
                    {errorMsg && (
                      <div className="rounded-xl border border-[#E06D65]/40 bg-[#431B1A] p-3 text-xs text-[#F6B4AF]">
                        {errorMsg}
                      </div>
                    )}

                    {loadingRoutes && visibleRoutes.length === 0 ? (
                      <div className="space-y-2">
                        {[1, 2, 3].map((k) => (
                          <div
                            key={k}
                            className="h-24 animate-pulse rounded-xl border border-white/10 bg-[#14221C]"
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleRoutes.map((route) => {
                          const isSelected = selectedRoute?.id === route.id;
                          const isCalculatedOnly = route.is_verified_accessible === false;
                          return (
                            <button
                              key={route.id}
                              type="button"
                              onClick={() => setSelectedRouteId(route.id)}
                              className={`w-full rounded-xl border p-3 text-left transition-colors ${
                                isSelected
                                  ? "border-[#C5A46D] bg-[#182922]"
                                  : "border-white/10 bg-[#14221C] hover:border-white/25"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-display text-xs font-semibold">{route.title}</span>
                                    {route.is_recommended && (
                                      <span className="rounded bg-[#C5A46D]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#E5C98B]">
                                        Recommended
                                      </span>
                                    )}
                                    {isCalculatedOnly && (
                                      <span className="rounded border border-dashed border-[#9CA3AF]/50 px-1.5 py-0.5 text-[10px] text-[#D1D5DB]">
                                        OSRM Unverified
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-1 text-[11px] text-[#A5B0A8]">{route.recommendation_reason}</p>
                                </div>
                                <StatusBadge
                                  state={isCalculatedOnly ? "unknown" : route.is_usable ? "compatible" : "blocked"}
                                  label={isCalculatedOnly ? "Calculated" : route.is_usable ? "Verified" : "Blocked"}
                                  dark
                                />
                              </div>

                              <div className="mt-2.5 grid grid-cols-4 gap-1.5 border-t border-white/10 pt-2 text-[11px] font-mono-num">
                                <div>
                                  <div className="text-[#A5B0A8]">Dist</div>
                                  <div>{Math.round(route.total_distance_m)}m</div>
                                </div>
                                <div>
                                  <div className="text-[#A5B0A8]">Steps</div>
                                  <div>{route.metrics.steps_count}</div>
                                </div>
                                <div>
                                  <div className="text-[#A5B0A8]">Unknown</div>
                                  <div>{route.metrics.unknown_infrastructure_pct}%</div>
                                </div>
                                <div>
                                  <div className="text-[#A5B0A8]">Confidence</div>
                                  <div className="text-[#C5A46D]">
                                    {Math.round(route.metrics.journey_completion_confidence_pct)}%
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {selectedRoute && selectedRoute.cross_ability_notes.length > 0 && (
                      <div className="rounded-xl border border-white/10 bg-[#14221C] p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#E9E5D9]">Cross-Ability Profile Check</span>
                          <Link
                            to="/communication"
                            className="inline-flex items-center gap-1 text-[11px] text-[#74C69D] hover:underline"
                          >
                            <Volume2 className="h-3 w-3" /> Voice &amp; Steps
                          </Link>
                        </div>
                        <div className="space-y-1.5">
                          {selectedRoute.cross_ability_notes.map((note) => (
                            <div key={note.profile_id} className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="truncate text-[#E9E5D9]">{note.profile_name}</span>
                              <StatusBadge state={note.status} dark />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {routeResponse?.reverse_accessibility && (
                      <div className="rounded-xl border border-[#C5A46D]/40 bg-[#252014] p-3 text-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#E5C98B]">
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reverse Accessibility Recovery
                          </span>
                          <Link to="/reverse" className="text-[11px] text-[#C5A46D] hover:underline">
                            Open Engine →
                          </Link>
                        </div>
                        <p className="text-[11px] text-[#E9E5D9]">
                          {routeResponse.reverse_accessibility.minimum_fix_summary}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </section>

          {/* 5. Vertical Journey Dependency Timeline */}
          {mapScope === "corridor" && selectedRoute && selectedRoute.dependency_chain.length > 0 && (
            <section
              aria-label="Vertical Journey Dependency Timeline"
              className="hidden md:flex absolute left-3 bottom-16 z-20 w-80 max-h-52 flex-col rounded-2xl border border-white/12 bg-[#101A16]/95 shadow-2xl backdrop-blur-md overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setTimelineExpanded((v) => !v)}
                className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5 text-left"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <GitBranch className="h-3.5 w-3.5 text-[#C5A46D]" />
                  <span>9-Stage Dependency Timeline ({selectedRoute.dependency_chain.length})</span>
                </span>
                {timelineExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
              </button>

              {timelineExpanded && (
                <div className="overflow-y-auto p-3 space-y-2">
                  {selectedRoute.dependency_chain.map((st) => (
                    <button
                      key={`${st.stage_index}-${st.node_id}`}
                      type="button"
                      onClick={() => {
                        setFocusCoords([st.lng, st.lat]);
                        const found = nodes.find((n) => n.id === st.node_id);
                        if (found) setSelectedObject({ kind: "node", data: found });
                      }}
                      className="flex w-full items-start gap-2.5 rounded-lg border border-white/5 bg-[#14221C]/80 p-2 text-left hover:border-[#C5A46D]/60"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#173D30] text-[10px] font-mono-num text-[#E9E5D9]">
                        {st.stage_index}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-xs font-medium">{st.label}</span>
                          <StatusBadge state={st.status} dark />
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#A5B0A8] line-clamp-2">{st.failure_impact}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 6. Floating Evidence & Map Layer Controls */}
          <section
            aria-label="Evidence and Map Layer Controls"
            className="absolute bottom-3 left-3 right-16 md:right-auto lg:left-96 z-20 flex flex-wrap items-center gap-1.5 rounded-xl border border-white/12 bg-[#101A16]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-md"
          >
            <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#C5A46D]">
              <Layers className="h-3.5 w-3.5" />
              Layers:
            </span>
            {(
              [
                { key: "showInfra", label: "Infra" },
                { key: "showBarriers", label: "Barriers" },
                { key: "showCommunityReports", label: "Community" },
                { key: "showStepFreeRoutes", label: "Step-Free" },
                { key: "showLowSensoryRoutes", label: "Low-Sensory" },
                { key: "showUserLocation", label: "My GPS" },
                { key: "showPublicFacilities", label: "Facilities" },
                { key: "showUnknown", label: "Unknown" },
                { key: "showIndiaBoundaries", label: "India States" },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={Boolean(layers[item.key])}
                onClick={() => setLayers((prev) => ({ ...prev, [item.key]: !prev[item.key] }))}
                className={`rounded-md px-2 py-1 text-[11px] font-medium border ${
                  layers[item.key]
                    ? "border-[#28664A] bg-[#173D30] text-[#E9E5D9]"
                    : "border-white/10 bg-[#14221C] text-[#8E9C94]"
                }`}
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              disabled={osmLoading}
              onClick={handleLoadLiveOSM}
              className="inline-flex items-center gap-1 rounded-md border border-[#C5A46D]/50 bg-[#252014] px-2.5 py-1 text-[11px] font-medium text-[#E5C98B] hover:bg-[#342C1B] disabled:opacity-60"
            >
              <Database className="h-3 w-3" />
              <span>{osmLoading ? "Loading OSM…" : "Pull Live Overpass"}</span>
            </button>
            {osmStatus && <span className="text-[11px] text-[#A5B0A8]">{osmStatus}</span>}
          </section>

          {/* 7. Contextual Action Panel (Dynamic on Selected Map Object) */}
          {selectedObject && (
            <aside
              aria-label="Selected Infrastructure Action Panel"
              className="absolute bottom-16 right-3 z-30 w-80 rounded-2xl border border-[#C5A46D]/60 bg-[#101A16]/96 p-4 shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono-num uppercase text-[#C5A46D]">
                    Selected {selectedObject.kind}
                  </span>
                  <h3 className="font-display text-sm font-semibold">
                    {selectedObject.kind === "barrier"
                      ? (selectedObject.data as BarrierReport).title
                      : (selectedObject.data as InfrastructureNode).name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedObject(null)}
                  aria-label="Close selected object panel"
                  className="rounded-lg p-1 hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {selectedObject.kind === "node" && (
                <div className="mt-2.5 space-y-2.5 text-xs">
                  {(() => {
                    const node = selectedObject.data as InfrastructureNode;
                    return (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge state={node.status} dark />
                          <StatusBadge state={node.verification_state} dark />
                        </div>
                        <div className="rounded-lg bg-[#14221C] p-2.5 text-[11px] space-y-1 text-[#E9E5D9]">
                          <div>
                            Source: <span className="text-white">{node.source.replace(/_/g, " ")}</span>
                          </div>
                          <div>
                            Confidence:{" "}
                            <span className="font-mono-num text-[#C5A46D]">{Math.round(node.confidence * 100)}%</span>
                          </div>
                          <div>
                            Attributes:{" "}
                            <span className="font-mono-num">
                              {Object.entries(node.attributes || {})
                                .map(([k, v]) => `${k}=${v}`)
                                .join(" · ") || "none"}
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleVerifyNodeQuick(node)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#28664A] px-2.5 py-1.5 text-[11px] font-medium hover:bg-[#337E5D]"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Verify OK
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/report?lat=${node.lat}&lng=${node.lng}&node=${node.id}`)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-[11px] font-medium hover:border-[#C5A46D]"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 text-[#C5A46D]" />
                            Report Issue
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/twin?node=${node.id}`)}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-[11px] font-medium hover:border-[#C5A46D]"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            Simulate Outage
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate("/reverse")}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-[11px] font-medium hover:border-[#C5A46D]"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Recovery
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {selectedObject.kind === "barrier" && (
                <div className="mt-2.5 space-y-2.5 text-xs">
                  {(() => {
                    const bar = selectedObject.data as BarrierReport;
                    return (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge state={bar.severity} dark />
                          <StatusBadge state={bar.resolution_status} dark />
                        </div>
                        <p className="text-[11px] text-[#E9E5D9]">{bar.description}</p>
                        <div className="text-[11px] font-mono-num text-[#A5B0A8]">
                          Confirmations: {bar.verification_count} · Evidence: {bar.evidence_status}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleBarrierVerifyQuick(bar, "confirm")}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#28664A] px-2.5 py-1.5 text-[11px] font-medium"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirm Present
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleBarrierVerifyQuick(bar, "resolve")}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-[11px] font-medium hover:border-[#74C69D]"
                          >
                            <OctagonX className="h-3.5 w-3.5 text-[#74C69D]" />
                            Mark Cleared
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}
