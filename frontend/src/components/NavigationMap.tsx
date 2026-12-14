import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { BarrierReport, NavNearbyPlace, NavRoute, NavStyleId, TwinFeature } from "../types";

export interface NavigationMapProps {
  initialCenter: [number, number];
  styleId: NavStyleId;
  routes: NavRoute[];
  selectedRouteId: string | null;
  onSelectRoute: (id: string) => void;
  userLocation: { lat: number; lng: number; accuracyM: number } | null;
  followUser: boolean;
  places: NavNearbyPlace[];
  reports: BarrierReport[];
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  pickedPin: { lat: number; lng: number } | null;
  onMapClick: (coords: { lat: number; lng: number }) => void;
  navigationMode: boolean;
  twinFeatures?: TwinFeature[];
  showTwin?: boolean;
  pitch3d?: boolean;
}

interface RasterSource {
  id: string;
  tiles: string;
  attribution: string;
  maxzoom?: number;
}

const RASTERS: Record<NavStyleId, RasterSource> = {
  standard: {
    id: "nav-osm",
    tiles: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap contributors",
  },
  satellite: {
    id: "nav-satellite",
    tiles:
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    maxzoom: 19,
  },
  terrain: {
    id: "nav-terrain",
    tiles: "https://a.tile.opentopomap.org/{z}/{x}/{y}.png",
    attribution: "© OpenTopoMap (CC-BY-SA), © OpenStreetMap contributors",
    maxzoom: 17,
  },
};

const LAYER_IDS: Record<NavStyleId, string> = {
  standard: "nav-base-standard",
  satellite: "nav-base-satellite",
  terrain: "nav-base-terrain",
};

const POI_COLORS: Record<string, string> = {
  toilets: "#74C69D",
  hospital: "#E07A5F",
  clinic: "#E07A5F",
  pharmacy: "#81B29A",
  station: "#9B8AFB",
  subway_entrance: "#9B8AFB",
  bench: "#C5A46D",
  shelter: "#C5A46D",
  elevator: "#C5A46D",
  crossing: "#E9E5D9",
  ramp: "#74C69D",
  parking: "#6AA9E0",
  atm: "#6AA9E0",
  bank: "#6AA9E0",
};

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function buildStyle(): maplibregl.StyleSpecification {
  const sources: Record<string, maplibregl.RasterSourceSpecification> = {};
  const layers: maplibregl.LayerSpecification[] = [
    { id: "nav-bg", type: "background", paint: { "background-color": "#0B1410" } },
  ];
  (Object.keys(RASTERS) as NavStyleId[]).forEach((key) => {
    const spec = RASTERS[key];
    sources[spec.id] = {
      type: "raster",
      tiles: [spec.tiles],
      tileSize: 256,
      attribution: spec.attribution,
      ...(spec.maxzoom ? { maxzoom: spec.maxzoom } : {}),
    };
    layers.push({
      id: LAYER_IDS[key],
      type: "raster",
      source: spec.id,
      layout: { visibility: key === "standard" ? "visible" : "none" },
      paint: { "raster-opacity": key === "satellite" ? 1 : 0.95 },
    });
  });
  return { version: 8, sources, layers };
}

function routeFeatures(routes: NavRoute[], selectedId: string | null): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: routes.map((r) => ({
      type: "Feature",
      properties: { id: r.id, selected: r.id === selectedId },
      geometry: { type: "LineString", coordinates: r.geometry },
    })),
  };
}

function placeFeatures(places: NavNearbyPlace[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: places.map((p) => ({
      type: "Feature",
      properties: { id: p.id, name: p.name, category: p.category, wheelchair: p.wheelchair },
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
    })),
  };
}

function reportFeatures(reports: BarrierReport[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: reports.map((b) => ({
      type: "Feature",
      properties: { title: b.title, category: b.category, severity: b.severity },
      geometry: { type: "Point", coordinates: [b.lng, b.lat] },
    })),
  };
}

/** Status colours are the shared accessibility language: green, yellow, red, grey. */
const TWIN_COLOR: maplibregl.ExpressionSpecification = [
  "match",
  ["get", "status"],
  "verified_accessible",
  "#74C69D",
  "partial",
  "#C5A46D",
  "barrier",
  "#E07A5F",
  "#7E8B83",
] as unknown as maplibregl.ExpressionSpecification;

function twinCollections(features: TwinFeature[]): {
  points: GeoJSON.FeatureCollection;
  lines: GeoJSON.FeatureCollection;
} {
  const points: GeoJSON.Feature[] = [];
  const lines: GeoJSON.Feature[] = [];
  features.forEach((f) => {
    const properties = {
      id: f.id,
      name: f.name,
      category: f.category,
      status: f.status,
      community: f.community,
      evidence: f.evidence.slice(0, 4).join(" · "),
    };
    if (f.kind === "line" && f.coordinates && f.coordinates.length > 1) {
      lines.push({
        type: "Feature",
        properties,
        geometry: { type: "LineString", coordinates: f.coordinates },
      });
    } else {
      points.push({
        type: "Feature",
        properties,
        geometry: { type: "Point", coordinates: [f.lng, f.lat] },
      });
    }
  });
  return {
    points: { type: "FeatureCollection", features: points },
    lines: { type: "FeatureCollection", features: lines },
  };
}

/** Take the first `fraction` of a polyline, by length, for the draw-on animation. */
function slicePolyline(coords: [number, number][], fraction: number): [number, number][] {
  if (coords.length < 2) return coords;
  const f = Math.max(0, Math.min(1, fraction));
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const dx = coords[i][0] - coords[i - 1][0];
    const dy = coords[i][1] - coords[i - 1][1];
    const len = Math.hypot(dx, dy);
    lengths.push(len);
    total += len;
  }
  const target = total * f;
  const out: [number, number][] = [coords[0]];
  let walked = 0;
  for (let i = 0; i < lengths.length; i += 1) {
    if (walked + lengths[i] > target) {
      const t = lengths[i] === 0 ? 0 : (target - walked) / lengths[i];
      out.push([
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * t,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * t,
      ]);
      break;
    }
    walked += lengths[i];
    out.push(coords[i + 1]);
  }
  return out.length > 1 ? out : [coords[0], coords[coords.length - 1]];
}

function setSourceData(map: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection) {
  const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
  if (src) src.setData(data);
}

function webglAvailable(): boolean {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") || probe.getContext("webgl"));
  } catch {
    return false;
  }
}

function bearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δλ = ((lng2 - lng1) * Math.PI) / 180;
  const y = Math.sin(Δλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function popupContent(title: string, lines: string[]): HTMLElement {
  const root = document.createElement("div");
  root.style.cssText =
    "font-family:inherit;color:#E9E5D9;background:#101A16;padding:8px 10px;border-radius:8px;min-width:150px";
  const heading = document.createElement("div");
  heading.style.cssText = "font-weight:600;font-size:12px;line-height:1.35";
  heading.textContent = title;
  root.appendChild(heading);
  lines.forEach((line) => {
    const row = document.createElement("div");
    row.style.cssText = "font-size:11px;color:#A5B0A8;margin-top:2px";
    row.textContent = line;
    root.appendChild(row);
  });
  return root;
}

export function NavigationMap({
  initialCenter,
  styleId,
  routes,
  selectedRouteId,
  onSelectRoute,
  userLocation,
  followUser,
  places,
  reports,
  origin,
  destination,
  pickedPin,
  onMapClick,
  navigationMode,
  twinFeatures = [],
  showTwin = false,
  pitch3d = false,
}: NavigationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const revealRef = useRef<number | null>(null);
  const headingRef = useRef<{ lat: number; lng: number; bearing: number } | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const loadedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [tileWarning, setTileWarning] = useState(false);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const didInitialFly = useRef(false);

  const callbacksRef = useRef({ onSelectRoute, onMapClick });
  callbacksRef.current = { onSelectRoute, onMapClick };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    if (!webglAvailable()) {
      setMapError(
        "This browser cannot draw the map because WebGL is turned off. Enable hardware acceleration or use another browser. Search and routing still work."
      );
      return;
    }
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: buildStyle(),
        center: [initialCenter[1], initialCenter[0]],
        zoom: 13,
        attributionControl: { compact: true },
      });
    } catch {
      setMapError("The map could not start in this browser. Search and routing still work.");
      return;
    }
    mapRef.current = map;
    if (import.meta.env.DEV) {
      // Debug handle used to force a frame when a hidden tab pauses animation.
      (window as unknown as { __navMap?: maplibregl.Map }).__navMap = map;
    }
    map.dragRotate.enable();
    map.touchZoomRotate.enableRotation();
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");

    // `style.load` fires as soon as the style is parsed. Waiting for `load`
    // can stall while raster tiles are still arriving, which would leave the
    // route and place layers unregistered.
    let layersAdded = false;
    const addNavigationLayers = () => {
      if (layersAdded || !map.getStyle() || map.getSource("nav-routes")) return;
      layersAdded = true;
      loadedRef.current = true;
      setReady(true);
      map.addSource("nav-routes", { type: "geojson", data: EMPTY });
      map.addSource("nav-route-progress", { type: "geojson", data: EMPTY });

      // Accessibility Digital Twin area layers sit under the route so the blue
      // route line always stays on top of the evidence around it.
      map.addSource("nav-twin-lines", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "nav-twin-lines",
        type: "line",
        source: "nav-twin-lines",
        layout: { "line-cap": "round", "line-join": "round", visibility: "none" },
        paint: {
          "line-color": TWIN_COLOR,
          "line-width": [
            "match",
            ["get", "category"],
            "steps",
            5,
            "footway",
            3.2,
            "bridge",
            3.2,
            "underpass",
            3.2,
            2.4,
          ],
          "line-opacity": 0.9,
        },
      });
      map.addSource("nav-twin-points", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "nav-twin-points",
        type: "circle",
        source: "nav-twin-points",
        layout: { visibility: "none" },
        paint: {
          "circle-radius": [
            "match",
            ["get", "category"],
            "crossing",
            7,
            "elevator",
            7,
            "ramp",
            7,
            "steps",
            7,
            5,
          ],
          "circle-color": TWIN_COLOR,
          "circle-stroke-width": ["case", ["get", "community"], 3, 1.5],
          "circle-stroke-color": ["case", ["get", "community"], "#E9E5D9", "#101A16"],
          "circle-opacity": 0.92,
        },
      });

      // Blue route: soft glow, dark casing, dashed alternatives, solid main line.
      map.addLayer({
        id: "nav-route-glow",
        type: "line",
        source: "nav-routes",
        filter: ["==", ["get", "selected"], true],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#1A73E8",
          "line-width": 24,
          "line-opacity": 0.22,
          "line-blur": 8,
        },
      });
      map.addLayer({
        id: "nav-route-casing",
        type: "line",
        source: "nav-routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#0B1410",
          "line-width": ["case", ["get", "selected"], 12, 7],
          "line-opacity": 0.85,
        },
      });
      map.addLayer({
        id: "nav-route-alt",
        type: "line",
        source: "nav-routes",
        filter: ["!=", ["get", "selected"], true],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#8AB4F8",
          "line-width": 5,
          "line-opacity": 0.85,
          "line-dasharray": [2, 1.4],
        },
      });
      map.addLayer({
        id: "nav-route-line",
        type: "line",
        source: "nav-routes",
        filter: ["==", ["get", "selected"], true],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#1A73E8",
          "line-width": 8,
        },
      });
      // Draw-on highlight that animates from start to destination at navigation start.
      map.addLayer({
        id: "nav-route-progress",
        type: "line",
        source: "nav-route-progress",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#4C9AFF", "line-width": 9, "line-opacity": 0.95 },
      });
      map.addLayer({
        id: "nav-route-hit",
        type: "line",
        source: "nav-routes",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#000000", "line-width": 24, "line-opacity": 0.01 },
      });

      map.addSource("nav-places", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "nav-place-dots",
        type: "circle",
        source: "nav-places",
        paint: {
          "circle-radius": 6,
          "circle-color": [
            "match",
            ["get", "category"],
            "toilets", "#74C69D",
            "hospital", "#E07A5F",
            "clinic", "#E07A5F",
            "pharmacy", "#81B29A",
            "station", "#9B8AFB",
            "bench", "#C5A46D",
            "elevator", "#C5A46D",
            "crossing", "#E9E5D9",
            "ramp", "#74C69D",
            "parking", "#6AA9E0",
            "#E9E5D9",
          ],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#101A16",
        },
      });

      map.addSource("nav-reports", { type: "geojson", data: EMPTY });
      map.addLayer({
        id: "nav-report-dots",
        type: "circle",
        source: "nav-reports",
        paint: {
          "circle-radius": 7,
          "circle-color": "#E07A5F",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#E9E5D9",
        },
      });
    };

    map.on("style.load", addNavigationLayers);
    map.on("load", addNavigationLayers);

    // Report tile and source failures instead of failing silently.
    map.on("error", (event) => {
      const message = String((event as { error?: { message?: string } }).error?.message ?? "");
      if (/tile|source|style|load/i.test(message) && !/cancel/i.test(message)) setTileWarning(true);
    });

    // MapLibre follows window resizes, not container resizes. The navigation
    // panel and mobile URL bar both change the container height.
    const observer = new ResizeObserver(() => {
      if (mapRef.current === map) map.resize();
    });
    observer.observe(containerRef.current);

    map.on("click", "nav-route-hit", (e) => {
      const feature = e.features?.[0];
      const id = feature?.properties?.id;
      if (typeof id === "string") callbacksRef.current.onSelectRoute(id);
    });
    map.on("click", "nav-place-dots", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const coords = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      new maplibregl.Popup({ closeButton: true, maxWidth: "240px" })
        .setLngLat(coords)
        .setDOMContent(
          popupContent(String(f.properties?.name ?? "Place"), [
            `Category: ${String(f.properties?.category ?? "place")}`,
            `Wheelchair: ${String(f.properties?.wheelchair ?? "unknown")}`,
            "Source: OpenStreetMap",
          ])
        )
        .addTo(map);
    });
    const twinPopup = (e: maplibregl.MapLayerMouseEvent, kind: string) => {
      const f = e.features?.[0];
      if (!f) return;
      const coords = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      new maplibregl.Popup({ closeButton: true, maxWidth: "260px" })
        .setLngLat(coords)
        .setDOMContent(
          popupContent(String(f.properties?.name ?? "Map feature"), [
            `Layer: ${kind}`,
            `Accessibility: ${String(f.properties?.status ?? "unknown").replace(/_/g, " ")}`,
            String(f.properties?.evidence || "No accessibility tag mapped"),
            String(f.properties?.community) === "true" ? "Source: WAYORA community" : "Source: OpenStreetMap",
          ])
        )
        .addTo(map);
    };
    map.on("click", "nav-twin-points", (e) => twinPopup(e, "point feature"));
    map.on("click", "nav-twin-lines", (e) => twinPopup(e, "line feature"));

    map.on("click", "nav-report-dots", (e) => {
      const f = e.features?.[0];
      if (!f) return;
      const coords = (f.geometry as GeoJSON.Point).coordinates as [number, number];
      new maplibregl.Popup({ closeButton: true, maxWidth: "240px" })
        .setLngLat(coords)
        .setDOMContent(
          popupContent(String(f.properties?.title ?? "Community report"), [
            `Severity: ${String(f.properties?.severity ?? "unknown")}`,
            `Category: ${String(f.properties?.category ?? "barrier")}`,
            "Source: WAYORA community",
          ])
        )
        .addTo(map);
    });
    map.on("click", (e) => {
      const hits = map.queryRenderedFeatures(e.point, {
        layers: ["nav-route-hit", "nav-place-dots", "nav-report-dots"],
      });
      if (hits.length) return;
      callbacksRef.current.onMapClick({ lat: e.lngLat.lat, lng: e.lngLat.lng });
    });
    map.on("mousemove", "nav-route-hit", () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseout", "nav-route-hit", () => {
      map.getCanvas().style.cursor = "";
    });

    return () => {
      observer.disconnect();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      loadedRef.current = false;
      setReady(false);
    };
    // The map is created once. Live props are synced by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    (Object.keys(LAYER_IDS) as NavStyleId[]).forEach((key) => {
      if (!map.getLayer(LAYER_IDS[key])) return;
      map.setLayoutProperty(LAYER_IDS[key], "visibility", key === styleId ? "visible" : "none");
    });
  }, [styleId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    setSourceData(map, "nav-routes", routeFeatures(routes, selectedRouteId));
    map.triggerRepaint();
  }, [routes, selectedRouteId, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    setSourceData(map, "nav-places", placeFeatures(places));
  }, [places, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    setSourceData(map, "nav-reports", reportFeatures(reports));
  }, [reports, ready]);

  // Digital Twin area layers. Switching mode changes the actual features drawn.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const { points, lines } = twinCollections(twinFeatures);
    setSourceData(map, "nav-twin-points", points);
    setSourceData(map, "nav-twin-lines", lines);
    const visibility = showTwin ? "visible" : "none";
    ["nav-twin-points", "nav-twin-lines"].forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visibility);
    });
    map.triggerRepaint();
  }, [twinFeatures, showTwin, ready]);

  // 3D view: tilt and rotate where the browser supports it. Building geometry is
  // not in the raster basemap, so this tilts the real map; it invents no buildings.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ pitch: pitch3d ? 55 : 0, bearing: pitch3d ? -20 : 0, duration: 800 });
  }, [pitch3d]);

  // Draw the selected route from start to destination when navigation begins.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (revealRef.current !== null) cancelAnimationFrame(revealRef.current);
    const selected = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
    if (!navigationMode || !selected) {
      setSourceData(map, "nav-route-progress", EMPTY);
      return;
    }
    const coords = selected.geometry;
    if (!coords || coords.length < 2) {
      setSourceData(map, "nav-route-progress", EMPTY);
      return;
    }
    const started = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / 1500);
      setSourceData(map, "nav-route-progress", {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: {},
            geometry: { type: "LineString", coordinates: slicePolyline(coords, t) },
          },
        ],
      });
      if (t < 1) revealRef.current = requestAnimationFrame(tick);
      else revealRef.current = null;
    };
    revealRef.current = requestAnimationFrame(tick);
    return () => {
      if (revealRef.current !== null) cancelAnimationFrame(revealRef.current);
      revealRef.current = null;
    };
  }, [navigationMode, selectedRouteId, routes, ready]);

  // Origin, destination, picked pin and the live user dot as DOM markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const addMarker = (lngLat: [number, number], color: string, size: number, aria: string) => {
      const el = document.createElement("div");
      el.setAttribute("role", "img");
      el.setAttribute("aria-label", aria);
      el.style.cssText = `width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid #101A16;box-shadow:0 0 0 3px rgba(233,229,217,0.35)`;
      markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat(lngLat).addTo(map));
    };

    if (origin) addMarker([origin.lng, origin.lat], "#74C69D", 16, "Route start");
    if (destination) addMarker([destination.lng, destination.lat], "#C5A46D", 18, "Route destination");
    if (pickedPin) addMarker([pickedPin.lng, pickedPin.lat], "#E07A5F", 16, "Dropped pin");
    if (userLocation) {
      const previous = headingRef.current;
      let bearing = previous?.bearing ?? 0;
      if (previous) {
        const metres = Math.hypot(
          (userLocation.lat - previous.lat) * 111320,
          (userLocation.lng - previous.lng) * 111320 * Math.cos((userLocation.lat * Math.PI) / 180)
        );
        if (metres > 3) bearing = bearingDeg(previous.lat, previous.lng, userLocation.lat, userLocation.lng);
      }
      headingRef.current = { lat: userLocation.lat, lng: userLocation.lng, bearing };

      if (navigationMode) {
        // Directional navigation marker: an arrow that turns with the heading.
        const el = document.createElement("div");
        el.setAttribute("role", "img");
        el.setAttribute("aria-label", "Your current position and heading");
        el.style.cssText = `width:28px;height:28px;display:flex;align-items:center;justify-content:center;transform:rotate(${bearing}deg);`;
        el.innerHTML =
          '<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">' +
          '<circle cx="12" cy="12" r="11" fill="#1A73E8" stroke="#E9E5D9" stroke-width="2"/>' +
          '<path d="M12 5.5 L16.5 17 L12 14.5 L7.5 17 Z" fill="#FFFFFF"/></svg>';
        markersRef.current.push(
          new maplibregl.Marker({ element: el, rotationAlignment: "map" })
            .setLngLat([userLocation.lng, userLocation.lat])
            .addTo(map)
        );
      } else {
        addMarker([userLocation.lng, userLocation.lat], "#1A73E8", 18, "Your live location");
      }
    }
  }, [origin, destination, pickedPin, userLocation, navigationMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;
    if (followUser) {
      map.easeTo({ center: [userLocation.lng, userLocation.lat], zoom: Math.max(map.getZoom(), 16), duration: 800 });
    } else if (!didInitialFly.current) {
      didInitialFly.current = true;
      map.flyTo({ center: [userLocation.lng, userLocation.lat], zoom: 15, duration: 900 });
    }
  }, [userLocation, followUser]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (origin && destination) {
      const bounds = new maplibregl.LngLatBounds(
        [Math.min(origin.lng, destination.lng), Math.min(origin.lat, destination.lat)],
        [Math.max(origin.lng, destination.lng), Math.max(origin.lat, destination.lat)]
      );
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: navigationMode ? { top: 140, bottom: 220, left: 60, right: 60 } : { top: 160, bottom: 320, left: 60, right: 60 },
          maxZoom: 16,
          duration: 900,
        });
      }
    } else if (destination) {
      map.flyTo({ center: [destination.lng, destination.lat], zoom: 15, duration: 900 });
    }
  }, [origin, destination, navigationMode]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="application"
        aria-label="Navigation map. Drag to pan, scroll or pinch to zoom, and use the compass control to rotate."
      />
      {mapError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#101A16] p-6" role="alert">
          <div className="max-w-sm rounded-2xl border border-[#E07A5F]/50 bg-[#0E1714] p-4 text-center">
            <p className="text-sm font-semibold text-[#E9E5D9]">Map unavailable</p>
            <p className="mt-1 text-xs leading-relaxed text-[#A5B0A8]">{mapError}</p>
          </div>
        </div>
      )}
      {tileWarning && !mapError && (
        <div className="absolute left-1/2 top-2 z-10 -translate-x-1/2 rounded-full border border-[#C5A46D]/40 bg-[#101A16]/95 px-3 py-1 text-[10px] text-[#E9E5D9] shadow-lg">
          Some map tiles did not load. Check your connection.
        </div>
      )}
    </div>
  );
}
