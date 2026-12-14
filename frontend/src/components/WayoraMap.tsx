import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import {
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Eye,
  Globe,
  HelpCircle,
  Layers,
  ListFilter,
  Loader2,
  LocateFixed,
  OctagonX,
} from "lucide-react";
import type {
  BarrierReport,
  GeoPermissionState,
  IndiaStateHub,
  IndiaStateSummary,
  InfrastructureEdge,
  InfrastructureNode,
  RouteCandidate,
  UserLocationState,
} from "../types";

export interface MapLayerToggles {
  showRoutes?: boolean;
  showStepFreeRoutes?: boolean;
  showLowSensoryRoutes?: boolean;
  showInfra?: boolean;
  showPublicFacilities?: boolean;
  showBarriers?: boolean;
  showCommunityReports?: boolean;
  showResolvedBarriers?: boolean;
  showUserLocation?: boolean;
  showUnknown?: boolean;
  showRestStops?: boolean;
  showIndiaBoundaries?: boolean;
  showDistricts?: boolean;
  showIndiaHubs?: boolean;
}

interface WayoraMapProps {
  center: [number, number];
  zoom?: number;
  theme?: "dark" | "ivory";
  nodes: InfrastructureNode[];
  edges: InfrastructureEdge[];
  barriers: BarrierReport[];
  routes?: RouteCandidate[];
  selectedRouteId?: string;
  onSelectRoute?: (routeId: string) => void;
  onSelectNode?: (node: InfrastructureNode) => void;
  onSelectBarrier?: (barrier: BarrierReport) => void;
  onMapClickCoords?: (coords: { lat: number; lng: number }) => void;
  pickedCoords?: { lat: number; lng: number } | null;
  focusCoords?: [number, number] | null;
  userLocation?: UserLocationState | null;
  geoPermission?: GeoPermissionState;
  userRecenterSeq?: number;
  onRecenterUser?: () => void;
  layers?: MapLayerToggles;
  osmOverlayElements?: Array<Record<string, any>>;
  simulatedLabel?: string;
  heightClass?: string;
  // Full India Atlas Props
  indiaStates?: IndiaStateSummary[];
  selectedStateIso?: string | null;
  indiaResetSeq?: number;
  onSelectState?: (isoCode: string, stateName: string) => void;
  onSelectHub?: (hub: IndiaStateHub) => void;
  onResetIndia?: () => void;
}

const FACILITY_TYPES = new Set(["rest_stop", "service_desk", "transit_stop", "hub"]);

function buildRasterStyle(theme: "dark" | "ivory"): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      "wayora-basemap": {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "wayora-bg",
        type: "background",
        paint: {
          "background-color": theme === "dark" ? "#0E1612" : "#F7F4EC",
        },
      },
      {
        id: "wayora-base-layer",
        type: "raster",
        source: "wayora-basemap",
        paint:
          theme === "dark"
            ? {
                "raster-saturation": -0.75,
                "raster-contrast": 0.24,
                "raster-brightness-min": 0.02,
                "raster-brightness-max": 0.42,
                "raster-opacity": 0.78,
              }
            : {
                "raster-saturation": -0.22,
                "raster-contrast": 0.05,
                "raster-brightness-max": 0.98,
                "raster-opacity": 0.92,
              },
      },
    ],
  };
}

function buildAccuracyRingCoords(lng: number, lat: number, radiusMeters: number): [number, number][] {
  const steps = 40;
  const earthRadius = 6378137;
  const latRad = (lat * Math.PI) / 180;
  const dLat = (radiusMeters / earthRadius) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos(latRad), 0.01);
  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    coords.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return coords;
}

function buildPopupElement(
  title: string,
  subtitle: string,
  metaLines: string[]
): HTMLElement {
  const root = document.createElement("div");
  root.className = "p-1 text-xs text-[#11221A] font-sans";
  const h = document.createElement("div");
  h.className = "font-semibold text-[13px] text-[#143326]";
  h.textContent = title;
  root.appendChild(h);

  const sub = document.createElement("div");
  sub.className = "text-[11px] font-medium text-[#2D6A4F] mt-0.5";
  sub.textContent = subtitle;
  root.appendChild(sub);

  metaLines.forEach((line) => {
    const p = document.createElement("div");
    p.className = "text-[11px] text-[#35443C] mt-0.5";
    p.textContent = line;
    root.appendChild(p);
  });
  return root;
}

function getNodeVisualMeta(node: InfrastructureNode): { color: string; stroke: string; glyph: string } {
  if (node.status === "out_of_service") {
    return { color: "#B4433C", stroke: "#F7F4EC", glyph: "!" };
  }
  if (node.verification_state === "unknown") {
    return { color: "#4B5563", stroke: "#D1D5DB", glyph: "?" };
  }
  if (node.node_type === "rest_stop") {
    return { color: "#1B4332", stroke: "#74C69D", glyph: "R" };
  }
  if (node.node_type === "elevator") {
    return { color: "#2D6A4F", stroke: "#C8A86B", glyph: "E" };
  }
  if (node.node_type === "ramp" || node.attributes?.alternative_entrance) {
    return { color: "#40916C", stroke: "#C8A86B", glyph: "↗" };
  }
  if (node.node_type === "service_desk") {
    return { color: "#143326", stroke: "#C8A86B", glyph: "★" };
  }
  if (node.node_type === "transit_stop") {
    return { color: "#1B4332", stroke: "#F7F4EC", glyph: "M" };
  }
  if (node.node_type === "crossing") {
    return { color: "#2D6A4F", stroke: "#F7F4EC", glyph: "C" };
  }
  return { color: "#2D6A4F", stroke: "#F7F4EC", glyph: "N" };
}

export function WayoraMap({
  center,
  zoom = 15,
  theme = "dark",
  nodes,
  edges,
  barriers,
  routes = [],
  selectedRouteId,
  onSelectRoute,
  onSelectNode,
  onSelectBarrier,
  onMapClickCoords,
  pickedCoords,
  focusCoords,
  userLocation = null,
  geoPermission = "idle",
  userRecenterSeq = 0,
  onRecenterUser,
  layers = {},
  osmOverlayElements = [],
  simulatedLabel,
  heightClass = "h-full min-h-[420px]",
  indiaStates = [],
  selectedStateIso = null,
  indiaResetSeq = 0,
  onSelectState,
  onSelectHub,
  onResetIndia,
}: WayoraMapProps) {
  const showRoutes = layers.showRoutes ?? true;
  const showStepFreeRoutes = layers.showStepFreeRoutes ?? showRoutes;
  const showLowSensoryRoutes = layers.showLowSensoryRoutes ?? showRoutes;
  const showInfra = layers.showInfra ?? true;
  const showPublicFacilities = layers.showPublicFacilities ?? (layers.showRestStops ?? true);
  const showBarriers = layers.showBarriers ?? true;
  const showCommunityReports = layers.showCommunityReports ?? showBarriers;
  const showResolvedBarriers = layers.showResolvedBarriers ?? false;
  const showUserLocation = layers.showUserLocation ?? true;
  const showUnknown = layers.showUnknown ?? true;
  const showIndiaBoundaries = layers.showIndiaBoundaries ?? indiaStates.length > 0;
  const showDistricts = layers.showDistricts ?? Boolean(selectedStateIso);
  const showIndiaHubs = layers.showIndiaHubs ?? indiaStates.length > 0;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const animFrameRef = useRef<number | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [accessibleListMode, setAccessibleListMode] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [tileWarning, setTileWarning] = useState<string | null>(null);

  // Latest data & callback refs so MapLibre listeners attach once and never duplicate
  const nodesRef = useRef<InfrastructureNode[]>(nodes);
  const barriersRef = useRef<BarrierReport[]>(barriers);
  const hubsRef = useRef<IndiaStateHub[]>([]);
  const onSelectNodeRef = useRef(onSelectNode);
  const onSelectBarrierRef = useRef(onSelectBarrier);
  const onSelectRouteRef = useRef(onSelectRoute);
  const onSelectStateRef = useRef(onSelectState);
  const onSelectHubRef = useRef(onSelectHub);
  const onMapClickCoordsRef = useRef(onMapClickCoords);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  useEffect(() => {
    barriersRef.current = barriers;
  }, [barriers]);
  useEffect(() => {
    hubsRef.current = indiaStates.flatMap((s) => s.hubs || []);
  }, [indiaStates]);
  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);
  useEffect(() => {
    onSelectBarrierRef.current = onSelectBarrier;
  }, [onSelectBarrier]);
  useEffect(() => {
    onSelectRouteRef.current = onSelectRoute;
  }, [onSelectRoute]);
  useEffect(() => {
    onSelectStateRef.current = onSelectState;
  }, [onSelectState]);
  useEffect(() => {
    onSelectHubRef.current = onSelectHub;
  }, [onSelectHub]);
  useEffect(() => {
    onMapClickCoordsRef.current = onMapClickCoords;
  }, [onMapClickCoords]);

  const nodeById = useMemo(() => {
    const map = new Map<string, InfrastructureNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const edgesGeoJson = useMemo(() => {
    const features = edges
      .filter((e) => (showUnknown ? true : e.verification_state !== "unknown"))
      .map((e) => {
        const u = nodeById.get(e.from_node);
        const v = nodeById.get(e.to_node);
        if (!u || !v) return null;
        return {
          type: "Feature" as const,
          id: e.id,
          properties: {
            id: e.id,
            name: e.name,
            verification_state: e.verification_state,
            steps_count: e.steps_count ?? 0,
            blocked: Boolean(e.attributes?.barrier_blocked),
          },
          geometry: {
            type: "LineString" as const,
            coordinates: [
              [u.lng, u.lat],
              [v.lng, v.lat],
            ],
          },
        };
      })
      .filter(Boolean);
    return { type: "FeatureCollection" as const, features };
  }, [edges, nodeById, showUnknown]);

  const routesGeoJson = useMemo(() => {
    const filtered = routes.filter((r) => {
      if (r.strategy === "low_sensory") return showLowSensoryRoutes;
      if (r.strategy === "step_free" || r.strategy === "min_effort") return showStepFreeRoutes;
      return showRoutes;
    });
    const features = filtered.map((r) => ({
      type: "Feature" as const,
      id: r.id,
      properties: {
        id: r.id,
        strategy: r.strategy,
        isSelected: r.id === selectedRouteId ? 1 : 0,
        isUsable: r.is_usable ? 1 : 0,
        isVerifiedAccessible: r.is_verified_accessible === false ? 0 : 1,
      },
      geometry: {
        type: "LineString" as const,
        coordinates: r.geometry,
      },
    }));
    return { type: "FeatureCollection" as const, features };
  }, [routes, selectedRouteId, showRoutes, showStepFreeRoutes, showLowSensoryRoutes]);

  const nodesGeoJson = useMemo(() => {
    const features = nodes
      .filter((n) => {
        if (!showUnknown && n.verification_state === "unknown") return false;
        const isFacility = FACILITY_TYPES.has(n.node_type);
        if (isFacility && !showPublicFacilities) return false;
        if (!isFacility && !showInfra) return false;
        return true;
      })
      .map((n) => {
        const meta = getNodeVisualMeta(n);
        return {
          type: "Feature" as const,
          id: n.id,
          properties: {
            id: n.id,
            name: n.name,
            node_type: n.node_type,
            status: n.status,
            verification_state: n.verification_state,
            source: n.source,
            confidence: Math.round(n.confidence * 100),
            color: meta.color,
            stroke: meta.stroke,
            glyph: meta.glyph,
          },
          geometry: {
            type: "Point" as const,
            coordinates: [n.lng, n.lat],
          },
        };
      });
    return { type: "FeatureCollection" as const, features };
  }, [nodes, showInfra, showPublicFacilities, showUnknown]);

  const barriersGeoJson = useMemo(() => {
    const features = barriers
      .filter((b) => {
        const isResolvedOrExpired = b.resolution_status === "resolved" || b.resolution_status === "expired";
        if (isResolvedOrExpired && !showResolvedBarriers) return false;
        const isCommunity = b.evidence_status === "community_submitted" || b.resolution_status === "reported";
        if (isCommunity && !showCommunityReports) return false;
        if (!isCommunity && !showBarriers) return false;
        return true;
      })
      .map((b) => ({
        type: "Feature" as const,
        id: b.id,
        properties: {
          id: b.id,
          title: b.title,
          category: b.category,
          severity: b.severity,
          resolution_status: b.resolution_status,
          evidence_status: b.evidence_status,
          reported_at: b.reported_at,
          is_resolved: b.resolution_status === "resolved" || b.resolution_status === "expired" ? 1 : 0,
        },
        geometry: {
          type: "Point" as const,
          coordinates: [b.lng, b.lat],
        },
      }));
    return { type: "FeatureCollection" as const, features };
  }, [barriers, showBarriers, showCommunityReports, showResolvedBarriers]);

  const osmGeoJson = useMemo(() => {
    const features = osmOverlayElements
      .filter((el) => {
        if (!showUnknown && el.verification_state === "unknown") return false;
        const isFac = el.category === "facility" || el.category === "transit_station";
        if (isFac && !showPublicFacilities) return false;
        if (!isFac && !showInfra) return false;
        return typeof el.lat === "number" && typeof el.lng === "number";
      })
      .map((el) => ({
        type: "Feature" as const,
        id: el.id,
        properties: {
          id: el.id,
          name: el.name || "OSM Element",
          category: el.category || "general",
          wheelchair: el.wheelchair || "unknown",
          kerb: el.kerb || "unknown",
          ramp: el.ramp || "unknown",
          verification_state: el.verification_state || "unknown",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [el.lng, el.lat],
        },
      }));
    return { type: "FeatureCollection" as const, features };
  }, [osmOverlayElements, showInfra, showPublicFacilities, showUnknown]);

  const userLocationGeoJson = useMemo(() => {
    if (!showUserLocation || !userLocation) {
      return { type: "FeatureCollection" as const, features: [] };
    }
    const radius = Math.min(Math.max(userLocation.accuracyM, 12), 250);
    return {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          id: "user-accuracy-ring",
          properties: { kind: "ring" },
          geometry: {
            type: "Polygon" as const,
            coordinates: [buildAccuracyRingCoords(userLocation.lng, userLocation.lat, radius)],
          },
        },
        {
          type: "Feature" as const,
          id: "user-position-point",
          properties: { kind: "point", accuracyM: userLocation.accuracyM },
          geometry: {
            type: "Point" as const,
            coordinates: [userLocation.lng, userLocation.lat],
          },
        },
      ],
    };
  }, [userLocation, showUserLocation]);

  const pickedPinGeoJson = useMemo(() => {
    if (!pickedCoords) return { type: "FeatureCollection" as const, features: [] };
    return {
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          id: "report-picked-pin",
          properties: { label: "+" },
          geometry: {
            type: "Point" as const,
            coordinates: [pickedCoords.lng, pickedCoords.lat],
          },
        },
      ],
    };
  }, [pickedCoords]);

  const indiaHubsGeoJson = useMemo(() => {
    if (!showIndiaHubs || indiaStates.length === 0) {
      return { type: "FeatureCollection" as const, features: [] };
    }
    const features = indiaStates.flatMap((st) =>
      (st.hubs || []).map((hub) => ({
        type: "Feature" as const,
        id: hub.id,
        properties: {
          id: hub.id,
          name: hub.name,
          state_name: st.name,
          iso_code: st.iso_code,
          hub_type: hub.hub_type,
          verification_state: hub.verification_state || "unknown",
          corridor_id: hub.corridor_id || "",
          provenance: hub.provenance || "curated_civic_reference",
        },
        geometry: {
          type: "Point" as const,
          coordinates: [hub.lng, hub.lat],
        },
      }))
    );
    return { type: "FeatureCollection" as const, features };
  }, [indiaStates, showIndiaHubs]);

  // Initialize single MapLibre instance with stable GeoJSON sources & layers
  useEffect(() => {
    if (!containerRef.current || accessibleListMode) return;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildRasterStyle(theme),
        center,
        zoom,
        attributionControl: false,
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true }), "top-right");
      map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
    } catch {
      setWebglFailed(true);
      return;
    }

    mapRef.current = map;

    map.on("error", (ev) => {
      const msg = String(ev?.error || "");
      if (msg.toLowerCase().includes("webgl")) {
        setWebglFailed(true);
      } else if (msg && !msg.includes("AbortError")) {
        setTileWarning("External map tiles temporarily slow or offline; overlay geometry remains active.");
      }
    });

    map.on("load", () => {
      // Full India 36 States & UTs GeoJSON layer (registered once, sits cleanly beneath corridor paths)
      if (!map.getSource("wayora-india-states")) {
        map.addSource("wayora-india-states", {
          type: "geojson",
          data: "/data/india-states.geojson",
        });
        map.addLayer({
          id: "wayora-india-states-fill",
          type: "fill",
          source: "wayora-india-states",
          paint: {
            "fill-color": "#28664A",
            "fill-opacity": 0.14,
          },
        });
        map.addLayer({
          id: "wayora-india-states-line",
          type: "line",
          source: "wayora-india-states",
          paint: {
            "line-color": "#C5A46D",
            "line-width": 1.15,
            "line-opacity": 0.72,
          },
        });
        map.addLayer({
          id: "wayora-india-state-labels",
          type: "symbol",
          source: "wayora-india-states",
          minzoom: 3.3,
          maxzoom: 8.5,
          layout: {
            "text-field": ["get", "st_nm"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 3.5, 9, 6, 12],
            "text-variable-anchor": ["center"],
          },
          paint: {
            "text-color": "#E9E5D9",
            "text-halo-color": "#101A16",
            "text-halo-width": 1.4,
          },
        });
      }

      if (!map.getSource("wayora-india-districts")) {
        map.addSource("wayora-india-districts", {
          type: "geojson",
          data: "/data/india-districts.geojson",
        });
        map.addLayer({
          id: "wayora-india-districts-line",
          type: "line",
          source: "wayora-india-districts",
          minzoom: 5.3,
          maxzoom: 13.0,
          paint: {
            "line-color": "#74C69D",
            "line-width": 0.8,
            "line-opacity": 0.45,
            "line-dasharray": [2, 2],
          },
        });
        map.addLayer({
          id: "wayora-india-district-labels",
          type: "symbol",
          source: "wayora-india-districts",
          minzoom: 6.2,
          maxzoom: 12.2,
          layout: {
            "text-field": ["get", "district"],
            "text-size": 10,
          },
          paint: {
            "text-color": "#C5A46D",
            "text-halo-color": "#101A16",
            "text-halo-width": 1.2,
          },
        });
      }

      if (!map.getSource("wayora-india-hubs")) {
        map.addSource("wayora-india-hubs", {
          type: "geojson",
          data: indiaHubsGeoJson as any,
        });
        map.addLayer({
          id: "wayora-india-hubs-points",
          type: "circle",
          source: "wayora-india-hubs",
          maxzoom: 13.8,
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, 4.5, 9, 8],
            "circle-color": [
              "case",
              ["==", ["get", "verification_state"], "verified"],
              "#C5A46D",
              ["==", ["get", "verification_state"], "community_reported"],
              "#74C69D",
              "#9CA3AF",
            ],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#101A16",
          },
        });
      }

      if (!map.getSource("infra-edges")) {
        map.addSource("infra-edges", { type: "geojson", data: edgesGeoJson as any });
        map.addLayer({
          id: "infra-edges-base",
          type: "line",
          source: "infra-edges",
          paint: {
            "line-color": [
              "case",
              ["==", ["get", "verification_state"], "unknown"],
              "#8C9690",
              ["==", ["get", "blocked"], true],
              "#B4433C",
              theme === "dark" ? "#3E5B4D" : "#6F8A7C",
            ],
            "line-width": 2.4,
            "line-opacity": 0.65,
            "line-dasharray": [2, 2],
          },
        });
      }

      if (!map.getSource("wayora-routes")) {
        map.addSource("wayora-routes", { type: "geojson", data: routesGeoJson as any });
        // Unselected / OSRM calculated routes
        map.addLayer({
          id: "wayora-routes-alt",
          type: "line",
          source: "wayora-routes",
          filter: ["==", ["get", "isSelected"], 0],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": [
              "case",
              ["==", ["get", "isVerifiedAccessible"], 0],
              "#9CA3AF",
              ["==", ["get", "isUsable"], 0],
              "#B4433C",
              "#74C69D",
            ],
            "line-width": 3.5,
            "line-opacity": 0.48,
            "line-dasharray": [2, 1.8],
          },
        });
        map.addLayer({
          id: "wayora-routes-selected-casing",
          type: "line",
          source: "wayora-routes",
          filter: ["==", ["get", "isSelected"], 1],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#0E1612",
            "line-width": 9.5,
            "line-opacity": 0.85,
          },
        });
        map.addLayer({
          id: "wayora-routes-selected",
          type: "line",
          source: "wayora-routes",
          filter: ["==", ["get", "isSelected"], 1],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": [
              "case",
              ["==", ["get", "isVerifiedAccessible"], 0],
              "#9CA3AF",
              ["==", ["get", "isUsable"], 1],
              "#C8A86B",
              "#D9534F",
            ],
            "line-width": 5,
            "line-opacity": 0.96,
          },
        });
      }

      if (!map.getSource("wayora-osm-infra")) {
        map.addSource("wayora-osm-infra", { type: "geojson", data: osmGeoJson as any });
        map.addLayer({
          id: "wayora-osm-points",
          type: "circle",
          source: "wayora-osm-infra",
          paint: {
            "circle-radius": 5.5,
            "circle-color": [
              "case",
              ["==", ["get", "verification_state"], "unknown"],
              "#6B7280",
              "#40916C",
            ],
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#C8A86B",
          },
        });
      }

      if (!map.getSource("wayora-infra-nodes")) {
        map.addSource("wayora-infra-nodes", { type: "geojson", data: nodesGeoJson as any });
        map.addLayer({
          id: "wayora-infra-circles",
          type: "circle",
          source: "wayora-infra-nodes",
          paint: {
            "circle-radius": 11.5,
            "circle-color": ["get", "color"],
            "circle-stroke-width": 2,
            "circle-stroke-color": ["get", "stroke"],
          },
        });
        map.addLayer({
          id: "wayora-infra-labels",
          type: "symbol",
          source: "wayora-infra-nodes",
          layout: {
            "text-field": ["get", "glyph"],
            "text-size": 11,
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: {
            "text-color": "#F7F4EC",
          },
        });
      }

      if (!map.getSource("wayora-barriers")) {
        map.addSource("wayora-barriers", {
          type: "geojson",
          data: barriersGeoJson as any,
          cluster: true,
          clusterMaxZoom: 15,
          clusterRadius: 42,
        });
        map.addLayer({
          id: "wayora-barrier-clusters",
          type: "circle",
          source: "wayora-barriers",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#B4433C",
            "circle-radius": ["step", ["get", "point_count"], 16, 4, 21, 10, 26],
            "circle-stroke-width": 2.5,
            "circle-stroke-color": "#F7F4EC",
          },
        });
        map.addLayer({
          id: "wayora-barrier-cluster-count",
          type: "symbol",
          source: "wayora-barriers",
          filter: ["has", "point_count"],
          layout: {
            "text-field": "{point_count_abbreviated}",
            "text-size": 12,
            "text-allow-overlap": true,
          },
          paint: {
            "text-color": "#F7F4EC",
          },
        });
        map.addLayer({
          id: "wayora-barrier-points",
          type: "circle",
          source: "wayora-barriers",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-radius": 12,
            "circle-color": [
              "case",
              ["==", ["get", "is_resolved"], 1],
              "#2D6A4F",
              "#B4433C",
            ],
            "circle-stroke-width": 2.2,
            "circle-stroke-color": "#F7F4EC",
          },
        });
        map.addLayer({
          id: "wayora-barrier-symbols",
          type: "symbol",
          source: "wayora-barriers",
          filter: ["!", ["has", "point_count"]],
          layout: {
            "text-field": ["case", ["==", ["get", "is_resolved"], 1], "✓", "▲"],
            "text-size": 11,
            "text-allow-overlap": true,
            "text-ignore-placement": true,
          },
          paint: {
            "text-color": "#F7F4EC",
          },
        });
      }

      if (!map.getSource("wayora-user-location")) {
        map.addSource("wayora-user-location", { type: "geojson", data: userLocationGeoJson as any });
        map.addLayer({
          id: "wayora-user-accuracy",
          type: "fill",
          source: "wayora-user-location",
          filter: ["==", ["get", "kind"], "ring"],
          paint: {
            "fill-color": "#74C69D",
            "fill-opacity": 0.16,
            "fill-outline-color": "#74C69D",
          },
        });
        map.addLayer({
          id: "wayora-user-dot",
          type: "circle",
          source: "wayora-user-location",
          filter: ["==", ["get", "kind"], "point"],
          paint: {
            "circle-radius": 7.5,
            "circle-color": "#C8A86B",
            "circle-stroke-width": 2.5,
            "circle-stroke-color": "#F7F4EC",
          },
        });
      }

      if (!map.getSource("wayora-picked-pin")) {
        map.addSource("wayora-picked-pin", { type: "geojson", data: pickedPinGeoJson as any });
        map.addLayer({
          id: "wayora-picked-pin-circle",
          type: "circle",
          source: "wayora-picked-pin",
          paint: {
            "circle-radius": 11,
            "circle-color": "#C8A86B",
            "circle-stroke-width": 2.5,
            "circle-stroke-color": "#143326",
          },
        });
        map.addLayer({
          id: "wayora-picked-pin-label",
          type: "symbol",
          source: "wayora-picked-pin",
          layout: { "text-field": "+", "text-size": 14, "text-allow-overlap": true },
          paint: { "text-color": "#143326" },
        });
      }

      // Pointer cursors on interactive layers
      const interactiveLayers = [
        "wayora-routes-alt",
        "wayora-infra-circles",
        "wayora-barrier-clusters",
        "wayora-barrier-points",
        "wayora-osm-points",
      ];
      interactiveLayers.forEach((layerId) => {
        map.on("mouseenter", layerId, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layerId, () => {
          map.getCanvas().style.cursor = "";
        });
      });

      // Click alternate route
      map.on("click", "wayora-routes-alt", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id && onSelectRouteRef.current) onSelectRouteRef.current(String(id));
      });

      // Expand barrier cluster on click
      map.on("click", "wayora-barrier-clusters", (e) => {
        const feature = e.features?.[0];
        if (!feature) return;
        const clusterId = feature.properties?.cluster_id;
        const src = map.getSource("wayora-barriers") as maplibregl.GeoJSONSource | undefined;
        if (src && clusterId !== undefined) {
          src.getClusterExpansionZoom(Number(clusterId)).then((expZoom) => {
            const coords = (feature.geometry as any).coordinates as [number, number];
            map.easeTo({ center: coords, zoom: expZoom + 0.5, duration: 450 });
          }).catch(() => undefined);
        }
      });

      // Click unclustered barrier -> Popup + Contextual Action Panel
      map.on("click", "wayora-barrier-points", (e) => {
        const props = e.features?.[0]?.properties;
        const bid = props?.id ? String(props.id) : "";
        const found = barriersRef.current.find((b) => b.id === bid);
        if (!found) return;

        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
          .setLngLat([found.lng, found.lat])
          .setDOMContent(
            buildPopupElement(
              found.title,
              `Barrier · ${found.severity.toUpperCase()} (${found.resolution_status})`,
              [
                `Evidence: ${found.evidence_status.replace(/_/g, " ")}`,
                `Reported: ${new Date(found.reported_at).toLocaleString()}`,
              ]
            )
          )
          .addTo(map);
        onSelectBarrierRef.current?.(found);
      });

      // Click infrastructure node -> Popup + Contextual Action Panel
      map.on("click", "wayora-infra-circles", (e) => {
        const props = e.features?.[0]?.properties;
        const nid = props?.id ? String(props.id) : "";
        const found = nodesRef.current.find((n) => n.id === nid);
        if (!found) return;

        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
          .setLngLat([found.lng, found.lat])
          .setDOMContent(
            buildPopupElement(
              found.name,
              `${found.node_type.replace(/_/g, " ")} · ${found.verification_state}`,
              [
                `Source: ${found.source.replace(/_/g, " ")}`,
                `Confidence: ${Math.round(found.confidence * 100)}%`,
              ]
            )
          )
          .addTo(map);
        onSelectNodeRef.current?.(found);
      });

      // Click Overpass OSM point -> Accessible Popup
      map.on("click", "wayora-osm-points", (e) => {
        const props = e.features?.[0]?.properties;
        const geom = e.features?.[0]?.geometry as any;
        if (!props || !geom?.coordinates) return;
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
          .setLngLat(geom.coordinates)
          .setDOMContent(
            buildPopupElement(
              String(props.name || "OSM Feature"),
              `OpenStreetMap (${props.category}) · ${props.verification_state}`,
              [
                `wheelchair=${props.wheelchair} · ramp=${props.ramp}`,
                `kerb=${props.kerb} · © OpenStreetMap contributors`,
              ]
            )
          )
          .addTo(map);
      });

      // Click nationwide India Accessibility Hub -> Popup + State/Corridor handler
      map.on("click", "wayora-india-hubs-points", (e) => {
        const props = e.features?.[0]?.properties;
        const hid = props?.id ? String(props.id) : "";
        const found = hubsRef.current.find((h) => h.id === hid);
        if (!found) return;
        popupRef.current?.remove();
        popupRef.current = new maplibregl.Popup({ closeButton: true, maxWidth: "280px" })
          .setLngLat([found.lng, found.lat])
          .setDOMContent(
            buildPopupElement(
              found.name,
              `${found.state_name} · ${String(found.verification_state).replace(/_/g, " ")}`,
              [
                `Hub Type: ${found.hub_type.replace(/_/g, " ")}`,
                `Source: ${found.provenance.replace(/_/g, " ")}`,
              ]
            )
          )
          .addTo(map);
        onSelectHubRef.current?.(found);
      });

      // Click Indian State / UT polygon -> drill into State when street objects were not clicked
      map.on("click", "wayora-india-states-fill", (e) => {
        const streetHits = map.queryRenderedFeatures(e.point, {
          layers: [
            "wayora-infra-circles",
            "wayora-barrier-points",
            "wayora-barrier-clusters",
            "wayora-osm-points",
            "wayora-india-hubs-points",
          ],
        });
        if (streetHits.length > 0) return;
        const props = e.features?.[0]?.properties;
        if (props?.iso_code && onSelectStateRef.current) {
          onSelectStateRef.current(String(props.iso_code), String(props.st_nm || props.iso_code));
        }
      });

      // Map coordinate click (e.g., Barrier Report Pinning)
      map.on("click", (e) => {
        const hitFeatures = map.queryRenderedFeatures(e.point, {
          layers: ["wayora-infra-circles", "wayora-barrier-points", "wayora-barrier-clusters"],
        });
        if (hitFeatures.length === 0 && onMapClickCoordsRef.current) {
          onMapClickCoordsRef.current({
            lat: Number(e.lngLat.lat.toFixed(6)),
            lng: Number(e.lngLat.lng.toFixed(6)),
          });
        }
      });

      setMapReady(true);
    });

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      popupRef.current?.remove();
      popupRef.current = null;
      setMapReady(false);
      map.remove();
      mapRef.current = null;
    };
  }, [theme, accessibleListMode]);

  // Update corridor center smoothly
  useEffect(() => {
    if (mapRef.current && !selectedStateIso) {
      mapRef.current.flyTo({ center, zoom, duration: 650 });
    }
  }, [center[0], center[1], zoom]);

  // Reset cleanly to full Country of India viewport when triggered
  useEffect(() => {
    if (mapRef.current && indiaResetSeq > 0) {
      mapRef.current.flyTo({ center: [78.9629, 22.5937], zoom: 4.1, duration: 750 });
    }
  }, [indiaResetSeq]);

  // Fit bounds & style selected State/UT + District boundaries dynamically
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const visStates = showIndiaBoundaries ? "visible" : "none";
    ["wayora-india-states-fill", "wayora-india-states-line", "wayora-india-state-labels"].forEach((lid) => {
      if (map.getLayer(lid)) map.setLayoutProperty(lid, "visibility", visStates);
    });
    const visDistricts = showDistricts ? "visible" : "none";
    ["wayora-india-districts-line", "wayora-india-district-labels"].forEach((lid) => {
      if (map.getLayer(lid)) {
        map.setLayoutProperty(lid, "visibility", visDistricts);
        if (selectedStateIso) {
          map.setFilter(lid, ["==", ["get", "iso_code"], selectedStateIso]);
        } else {
          map.setFilter(lid, null);
        }
      }
    });
    if (map.getLayer("wayora-india-hubs-points")) {
      map.setLayoutProperty("wayora-india-hubs-points", "visibility", showIndiaHubs ? "visible" : "none");
    }

    if (map.getLayer("wayora-india-states-fill")) {
      map.setPaintProperty(
        "wayora-india-states-fill",
        "fill-color",
        selectedStateIso
          ? ["case", ["==", ["get", "iso_code"], selectedStateIso], "#C5A46D", "#28664A"]
          : "#28664A"
      );
      map.setPaintProperty(
        "wayora-india-states-fill",
        "fill-opacity",
        selectedStateIso
          ? ["case", ["==", ["get", "iso_code"], selectedStateIso], 0.28, 0.08]
          : 0.14
      );
    }

    if (selectedStateIso) {
      const st = indiaStates.find((s) => s.iso_code === selectedStateIso);
      if (st?.bbox && st.bbox.length === 4 && typeof map.fitBounds === "function") {
        map.fitBounds(
          [
            [st.bbox[0], st.bbox[1]],
            [st.bbox[2], st.bbox[3]],
          ],
          { padding: 36, maxZoom: 7.4, duration: 700 }
        );
      }
    }
  }, [
    selectedStateIso,
    showIndiaBoundaries,
    showDistricts,
    showIndiaHubs,
    indiaStates,
    mapReady,
  ]);

  // Focus node/stage coordinates smoothly
  useEffect(() => {
    if (mapRef.current && focusCoords) {
      mapRef.current.flyTo({ center: focusCoords, zoom: 16.2, duration: 550 });
    }
  }, [focusCoords?.[0], focusCoords?.[1]]);

  // Recenter on live user position when requested
  useEffect(() => {
    if (mapRef.current && userLocation && userRecenterSeq > 0) {
      mapRef.current.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 16.0,
        duration: 600,
      });
    }
  }, [userRecenterSeq]);

  // Update ALL existing GeoJSON sources cleanly in place (zero duplicate sources or markers)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    (map.getSource("infra-edges") as maplibregl.GeoJSONSource | undefined)?.setData(edgesGeoJson as any);
    (map.getSource("wayora-routes") as maplibregl.GeoJSONSource | undefined)?.setData(routesGeoJson as any);
    (map.getSource("wayora-infra-nodes") as maplibregl.GeoJSONSource | undefined)?.setData(nodesGeoJson as any);
    (map.getSource("wayora-barriers") as maplibregl.GeoJSONSource | undefined)?.setData(barriersGeoJson as any);
    (map.getSource("wayora-osm-infra") as maplibregl.GeoJSONSource | undefined)?.setData(osmGeoJson as any);
    (map.getSource("wayora-india-hubs") as maplibregl.GeoJSONSource | undefined)?.setData(indiaHubsGeoJson as any);
    (map.getSource("wayora-user-location") as maplibregl.GeoJSONSource | undefined)?.setData(
      userLocationGeoJson as any
    );
    (map.getSource("wayora-picked-pin") as maplibregl.GeoJSONSource | undefined)?.setData(pickedPinGeoJson as any);
  }, [
    edgesGeoJson,
    routesGeoJson,
    nodesGeoJson,
    barriersGeoJson,
    osmGeoJson,
    indiaHubsGeoJson,
    userLocationGeoJson,
    pickedPinGeoJson,
    mapReady,
  ]);

  // Subtle animated route pulse/draw when selectedRouteId changes (honors prefers-reduced-motion & Accessibility Center)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedRouteId) return;
    const reduced =
      (typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) ||
      document.documentElement.classList.contains("wayora-reduced-motion");
    if (reduced || !map.getLayer("wayora-routes-selected")) return;

    let start: number | null = null;
    const duration = 450;

    const tick = (ts: number) => {
      if (start === null) start = ts;
      const t = Math.min(1, (ts - start) / duration);
      if (mapRef.current && mapRef.current.getLayer("wayora-routes-selected")) {
        mapRef.current.setPaintProperty("wayora-routes-selected", "line-width", 2.5 + 2.5 * t);
        mapRef.current.setPaintProperty("wayora-routes-selected", "line-opacity", 0.45 + 0.51 * t);
      }
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(tick);
      }
    };
    animFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [selectedRouteId, mapReady]);

  // Accessible screen-reader & WebGL fallback view
  if (webglFailed || accessibleListMode) {
    return (
      <div
        className={`relative flex flex-col justify-between rounded-2xl border p-5 overflow-y-auto ${heightClass} ${
          theme === "dark"
            ? "bg-[#0E1612] text-[#F7F4EC] border-[#283D32]"
            : "bg-[#EFEAE0] text-[#143326] border-[#DDD5C6]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-mono-num uppercase opacity-75">
              {webglFailed ? "Fallback Topological View (WebGL Unavailable)" : "Accessible Text & Keyboard Map"}
            </p>
            <h3 className="font-display text-base font-semibold">
              Spatial Corridor Nodes &amp; Barriers ({nodes.length} nodes · {barriers.length} barriers)
            </h3>
          </div>
          {!webglFailed && (
            <button
              type="button"
              onClick={() => setAccessibleListMode(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-current/25 px-3 py-1.5 text-xs font-medium hover:bg-current/10"
            >
              <Eye className="h-3.5 w-3.5" />
              Return to Interactive Map
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onSelectNode?.(n)}
              className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                theme === "dark"
                  ? "border-[#283D32] bg-[#14221C] hover:border-[#C5A46D]"
                  : "border-[#D2CCB8] bg-[#F4F1E8] hover:border-[#173D30]"
              }`}
            >
              <div>
                <div className="text-sm font-medium">{n.name}</div>
                <div className="text-xs opacity-75 mt-0.5">
                  Type: {n.node_type.replace("_", " ")} · Source: {n.source.replace("_", " ")}
                </div>
                <div className="text-[11px] font-mono-num opacity-60 mt-1">
                  {n.lat.toFixed(4)}, {n.lng.toFixed(4)}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-md border border-current/20 px-2 py-0.5 text-[11px]">
                {n.status === "out_of_service" ? (
                  <OctagonX className="h-3 w-3 text-[#E06D65]" />
                ) : n.verification_state === "unknown" ? (
                  <HelpCircle className="h-3 w-3" />
                ) : (
                  <CheckCircle2 className="h-3 w-3 text-[#74C69D]" />
                )}
                {n.verification_state}
              </span>
            </button>
          ))}
        </div>

        {indiaStates.length > 0 && (
          <div className="mt-5 pt-4 border-t border-current/15">
            <h4 className="text-xs font-mono-num uppercase tracking-wider mb-2 opacity-80">
              All India States &amp; UTs Directory ({indiaStates.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {indiaStates.map((st) => (
                <button
                  key={st.iso_code}
                  type="button"
                  onClick={() => onSelectState?.(st.iso_code, st.name)}
                  className="rounded-lg border border-current/20 px-2.5 py-1 text-xs hover:border-[#C5A46D]"
                >
                  {st.name} ({st.district_count})
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-[#283D32]/60 ${heightClass}`}>
      <div ref={containerRef} className="h-full w-full" aria-label="WAYORA Interactive Geospatial Map" />

      {/* Map Loading State */}
      {!mapReady && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0E1612]/40 backdrop-blur-[1px]">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#283D32] bg-[#0E1612]/90 px-3.5 py-2 text-xs text-[#F7F4EC]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C8A86B]" />
            <span>Initializing MapLibre spatial layers…</span>
          </div>
        </div>
      )}

      {tileWarning && (
        <div className="absolute left-3 bottom-16 z-20 rounded-lg border border-[#C8A86B]/50 bg-[#252014]/95 px-2.5 py-1 text-[11px] text-[#E5C98B]">
          {tileWarning}
        </div>
      )}

      {/* Accessible Mode Toggle, Live Location Recenter & Legend Chip */}
      <div className="absolute right-3 bottom-28 md:bottom-auto md:top-3 z-20 flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {simulatedLabel && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#C5A46D] bg-[#2E2616]/95 px-2.5 py-1 text-[11px] font-medium text-[#E5C98B] shadow">
              <Layers className="h-3.5 w-3.5" />
              {simulatedLabel}
            </span>
          )}
          {onResetIndia && (
            <button
              type="button"
              onClick={() => {
                onResetIndia();
                mapRef.current?.flyTo({ center: [78.9629, 22.5937], zoom: 4.1, duration: 700 });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A46D]/60 bg-[#173D30]/95 px-2.5 py-1.5 text-xs font-medium text-[#E9E5D9] backdrop-blur hover:border-[#C5A46D]"
            >
              <Globe className="h-3.5 w-3.5 text-[#C5A46D]" />
              <span>India View</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAccessibleListMode(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#283D32] bg-[#101A16]/90 px-2.5 py-1.5 text-xs font-medium text-[#E9E5D9] backdrop-blur hover:border-[#C5A46D]"
          >
            <ListFilter className="h-3.5 w-3.5 text-[#C5A46D]" />
            <span>Text Map View</span>
          </button>
          {onRecenterUser && (
            <button
              type="button"
              onClick={onRecenterUser}
              aria-label="Center on my live location"
              title={
                geoPermission === "active" && userLocation
                  ? `Live GPS (±${userLocation.accuracyM}m)`
                  : "Enable / Center live location"
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs backdrop-blur ${
                geoPermission === "active"
                  ? "border-[#74C69D]/60 bg-[#1B4332]/90 text-[#8CE0B4]"
                  : "border-[#283D32] bg-[#0E1612]/90 text-[#F7F4EC] hover:border-[#C8A86B]"
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              {geoPermission === "active" && userLocation && (
                <span className="hidden sm:inline font-mono-num text-[10px]">±{userLocation.accuracyM}m</span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => mapRef.current?.flyTo({ center, zoom, duration: 500 })}
            aria-label="Recenter map to corridor"
            className="inline-flex items-center justify-center rounded-lg border border-[#283D32] bg-[#0E1612]/90 p-1.5 text-[#F7F4EC] backdrop-blur hover:border-[#C8A86B]"
          >
            <LocateFixed className="h-4 w-4" />
          </button>
        </div>

        {/* Compact non-color-only legend */}
        <div className="hidden sm:flex items-center gap-2.5 rounded-lg border border-[#283D32] bg-[#0E1612]/88 px-2.5 py-1 text-[11px] text-[#D7D2C5] backdrop-blur">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#C8A86B]" /> Verified Route
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#9CA3AF]" /> OSRM Unverified
          </span>
          <span className="inline-flex items-center gap-1">
            <AlertTriangle className="h-3 w-3 text-[#B4433C]" /> Barrier / Cluster
          </span>
          <span className="inline-flex items-center gap-1">
            <HelpCircle className="h-3 w-3 text-[#9CA3AF]" /> Unknown
          </span>
        </div>
      </div>
    </div>
  );
}
