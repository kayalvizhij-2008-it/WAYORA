import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Accessibility,
  AlertTriangle,
  ArrowLeftRight,
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  Camera,
  Crosshair,
  Expand,
  Footprints,
  Image as ImageIcon,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Mic,
  Navigation,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Train,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { NavigationMap } from "../components/NavigationMap";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type {
  NavAccessibilityClass,
  NavConfigResponse,
  NavNearbyPlace,
  NavPlace,
  NavPoint,
  NavRoute,
  NavRouteStrategy,
  NavStyleId,
  NavTravelMode,
  NavTwinResponse,
  TwinMode,
  BarrierReport,
  StreetImage,
  UserLocationState,
} from "../types";

const RECENTS_KEY = "wayora_nav_recents";
const DEFAULT_CENTER: [number, number] = [12.9716, 77.5946];

const BCP47: Record<string, string> = {
  en: "en-IN",
  ta: "ta-IN",
  hi: "hi-IN",
  kn: "kn-IN",
  te: "te-IN",
  ml: "ml-IN",
  mr: "mr-IN",
  bn: "bn-IN",
  gu: "gu-IN",
  pa: "pa-IN",
  es: "es-ES",
};

const CLASS_META: Record<NavAccessibilityClass, { label: string; color: string; bg: string }> = {
  verified: { label: "Verified accessible", color: "#74C69D", bg: "rgba(116,198,157,0.12)" },
  partially_accessible: {
    label: "Partially accessible",
    color: "#C5A46D",
    bg: "rgba(197,164,109,0.12)",
  },
  incomplete: { label: "Information incomplete", color: "#A5B0A8", bg: "rgba(165,176,168,0.12)" },
  known_barrier: { label: "Known barrier", color: "#E07A5F", bg: "rgba(224,122,95,0.14)" },
};

const MODES: Array<{ id: NavTravelMode; label: string; Icon: typeof Footprints }> = [
  { id: "walking", label: "Walk", Icon: Footprints },
  { id: "cycling", label: "Cycle", Icon: Bike },
  { id: "driving", label: "Drive", Icon: Car },
  { id: "transit", label: "Transit", Icon: Train },
];

const OVERLAYS = [
  { id: "toilets", label: "Toilets" },
  { id: "rest", label: "Benches & rest" },
  { id: "hospital", label: "Hospitals" },
  { id: "pharmacy", label: "Pharmacies" },
  { id: "transit", label: "Transit" },
  { id: "atm", label: "ATMs" },
  { id: "parking", label: "Accessible parking" },
  { id: "ramp", label: "Ramps" },
  { id: "elevator", label: "Elevators" },
  { id: "crossing", label: "Crossings" },
];

// These ids must match the backend BarrierReportCreate enum exactly.
const REPORT_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "missing_curb_cut", label: "Missing curb cut or ramp" },
  { id: "steep_temporary_ramp", label: "Steep temporary ramp" },
  { id: "blocked_footpath", label: "Footpath blocked" },
  { id: "broken_elevator", label: "Elevator broken" },
  { id: "closed_entrance", label: "Entrance closed" },
  { id: "construction", label: "Construction" },
  { id: "poor_lighting", label: "Poor lighting" },
  { id: "loud_crowd_hazard", label: "Loud crowd hazard" },
];

const STYLES: Array<{ id: NavStyleId; label: string }> = [
  { id: "standard", label: "Map" },
  { id: "satellite", label: "Satellite" },
  { id: "terrain", label: "Terrain" },
];

interface RecentPlace {
  label: string;
  lat: number;
  lng: number;
}

function fmtDist(m: number): string {
  if (!Number.isFinite(m)) return "—";
  if (m < 950) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

function fmtDur(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "—";
  const min = Math.round(s / 60);
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60} min`;
}

function stripHtml(s: string): string {
  if (!s) return "";
  if (typeof document !== "undefined") {
    const el = document.createElement("div");
    el.innerHTML = s;
    return (el.textContent || el.innerText || "").replace(/\s+/g, " ").trim();
  }
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Project a point onto a route polyline and return the distance along it (metres). */
function projectOnPolyline(
  coords: [number, number][],
  lat: number,
  lng: number
): { along: number; total: number; distance: number } {
  if (!coords || coords.length < 2) return { along: 0, total: 0, distance: Infinity };
  const lat0 = (coords[0][1] * Math.PI) / 180;
  const kx = Math.cos(lat0) * 111320;
  const ky = 110540;
  const px = lng * kx;
  const py = lat * ky;
  let total = 0;
  let bestD2 = Infinity;
  let bestAlong = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const x1 = coords[i - 1][0] * kx;
    const y1 = coords[i - 1][1] * ky;
    const x2 = coords[i][0] * kx;
    const y2 = coords[i][1] * ky;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    const d2 = (px - cx) ** 2 + (py - cy) ** 2;
    const segLen = Math.sqrt(len2);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestAlong = total + t * segLen;
    }
    total += segLen;
  }
  return { along: bestAlong, total, distance: Math.sqrt(bestD2) };
}

function readRecents(): RecentPlace[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecent(entry: RecentPlace) {
  try {
    const next = [entry, ...readRecents().filter((r) => r.label !== entry.label)].slice(0, 6);
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return readRecents();
  }
}

export function NavigatePage() {
  const {
    activeProfile,
    accessibilityPrefs,
    announce,
    corridorId,
    userLocation,
    geoPermission,
    geoError,
    enableLiveLocation,
    disableLiveLocation,
  } = useWayora();
  const language = accessibilityPrefs.preferred_language || "en";
  const bcp47 = BCP47[language] || "en-IN";

  const [config, setConfig] = useState<NavConfigResponse | null>(null);
  const [styleId, setStyleId] = useState<NavStyleId>("standard");
  const [mode, setMode] = useState<NavTravelMode>("walking");

  const [origin, setOrigin] = useState<NavPoint | null>(null);
  const [destination, setDestination] = useState<NavPoint | null>(null);
  const [waypoints, setWaypoints] = useState<NavPoint[]>([]);
  const [originQuery, setOriginQuery] = useState("");
  const [destQuery, setDestQuery] = useState("");
  const [activeField, setActiveField] = useState<"origin" | "destination" | null>(null);
  const [searchResults, setSearchResults] = useState<NavPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [recents, setRecents] = useState<RecentPlace[]>([]);

  const [routes, setRoutes] = useState<NavRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [loadingRoutes, setLoadingRoutes] = useState(false);
  const [routeNotice, setRouteNotice] = useState<string | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [stepsOpen, setStepsOpen] = useState(false);

  const [overlays, setOverlays] = useState<Set<string>>(new Set());
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [places, setPlaces] = useState<NavNearbyPlace[]>([]);
  const [overlayLoading, setOverlayLoading] = useState(false);
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);
  const overlayCache = useRef<Map<string, NavNearbyPlace[]>>(new Map());

  const [showReports, setShowReports] = useState(false);
  const [reports, setReports] = useState<BarrierReport[]>([]);

  // Accessibility Digital Twin: area layers, disability mode, 3D tilt and the
  // routing strategy the user wants the engine to optimise for.
  const [twinMode, setTwinMode] = useState<TwinMode>("wheelchair");
  const [twinData, setTwinData] = useState<NavTwinResponse | null>(null);
  const [twinOpen, setTwinOpen] = useState(false);
  const [showTwin, setShowTwin] = useState(true);
  const [twinLoading, setTwinLoading] = useState(false);
  const [twinNotice, setTwinNotice] = useState<string | null>(null);
  const [pitch3d, setPitch3d] = useState(false);
  const [strategy, setStrategy] = useState<NavRouteStrategy>("most_accessible");

  const [navigating, setNavigating] = useState(false);
  const [followUser, setFollowUser] = useState(true);
  const [speakOn, setSpeakOn] = useState(true);
  const [voiceRate, setVoiceRate] = useState<number>(() => {
    const v = Number(localStorage.getItem("wayora_voice_rate"));
    return Number.isFinite(v) && v > 0 ? v : 0.95;
  });
  const [voiceVolume, setVoiceVolume] = useState<number>(() => {
    const v = Number(localStorage.getItem("wayora_voice_volume"));
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 1;
  });
  const [voiceLang, setVoiceLang] = useState<string>(() => localStorage.getItem("wayora_voice_lang") || bcp47);
  const spokenKeys = useRef<Set<string>>(new Set());
  const wakeLockRef = useRef<any>(null);
  const simulateTimer = useRef<number | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [simulatedLocation, setSimulatedLocation] = useState<UserLocationState | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [remainingM, setRemainingM] = useState(0);
  const [remainingS, setRemainingS] = useState(0);
  const [distToTurn, setDistToTurn] = useState(0);
  const [offRoute, setOffRoute] = useState(false);

  const [pickedPin, setPickedPin] = useState<{ lat: number; lng: number } | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const [voiceReply, setVoiceReply] = useState<{ text: string; lang: string } | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportForm, setReportForm] = useState({
    title: "",
    category: "missing_curb_cut",
    description: "",
    severity: "medium",
    lat: 0,
    lng: 0,
  });
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMsg, setReportMsg] = useState<string | null>(null);

  // Pause/resume live guidance, street-level imagery (Mapillary) and an honestly
  // labelled camera simulation (no CV model is configured, so no detections are claimed).
  const [navPaused, setNavPaused] = useState(false);
  const [showImagery, setShowImagery] = useState(false);
  const [imageryImages, setImageryImages] = useState<StreetImage[]>([]);
  const [imageryNotice, setImageryNotice] = useState<string | null>(null);
  const [imageryLoading, setImageryLoading] = useState(false);
  const [showCameraSim, setShowCameraSim] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;
  const navUserLocation = simulatedLocation ?? userLocation;
  const missCount = useRef(0);
  const lastReroute = useRef(0);
  const lastSpokenStep = useRef(-1);
  const routeRef = useRef<NavRoute | null>(null);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId]
  );
  routeRef.current = selectedRoute;

  const mapCenter: [number, number] = userLocation
    ? [userLocation.lat, userLocation.lng]
    : destination
      ? [destination.lat, destination.lng]
      : origin
        ? [origin.lat, origin.lng]
        : DEFAULT_CENTER;

  const speechSupported =
    typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined";

  const speak = useCallback(
    (text: string, lang = voiceLang || bcp47, force = false) => {
      if (!force && (!speakOn || !accessibilityPrefs.tts_enabled)) return;
      if (typeof window === "undefined") return;
      const synth = window.speechSynthesis;
      if (!synth) return;
      const clean = stripHtml(text);
      if (!clean) return;
      try {
        synth.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = lang;
        utter.rate = voiceRate;
        utter.volume = voiceVolume;
        // Pick a matching voice if available.
        const voices = synth.getVoices();
        const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
        if (match) utter.voice = match;
        synth.speak(utter);
      } catch {
        // Browser speech is a best-effort fallback.
      }
    },
    [speakOn, accessibilityPrefs.tts_enabled, voiceLang, voiceRate, voiceVolume, bcp47]
  );

  // Keep the speech voice list fresh (voices load async in many browsers).
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    const synth = window.speechSynthesis;
    const handler = () => synth.getVoices();
    synth.addEventListener("voiceschanged", handler);
    return () => synth.removeEventListener("voiceschanged", handler);
  }, []);

  // Load provider configuration once.
  useEffect(() => {
    const ctrl = new AbortController();
    api
      .navConfig(ctrl.signal)
      .then(setConfig)
      .catch(() => setConfig(null));
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    setRecents(readRecents());
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("wayora_voice_rate", String(voiceRate));
      localStorage.setItem("wayora_voice_volume", String(voiceVolume));
      localStorage.setItem("wayora_voice_lang", voiceLang);
    } catch {
      /* ignore */
    }
  }, [voiceRate, voiceVolume, voiceLang]);

  // Adopt the first GPS fix as the origin when the user has not chosen one.
  useEffect(() => {
    if (!userLocation) return;
    setOrigin((prev) => prev ?? { lat: userLocation.lat, lng: userLocation.lng, label: "My location" });
    setOriginQuery((prev) => prev || "My location");
  }, [userLocation]);

  // Debounced autocomplete for the focused search field.
  useEffect(() => {
    if (!activeField) return;
    const q = (activeField === "origin" ? originQuery : destQuery).trim();
    if (q.length < 3 || q === "My location") {
      setSearchResults([]);
      setSearchNotice(null);
      return;
    }
    const ctrl = new AbortController();
    const near = userLocationRef.current;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchNotice(null);
      try {
        const res = await api.navSearch(
          q,
          near ? { lat: near.lat, lng: near.lng } : null,
          ctrl.signal
        );
        setSearchResults(res.results);
        setSearchNotice(res.notice ?? null);
      } catch (err) {
        if (!ctrl.signal.aborted) {
          setSearchResults([]);
          setSearchNotice(err instanceof Error ? err.message : "Search failed.");
        }
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 400);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [originQuery, destQuery, activeField]);

  const navProfile = useMemo(
    () => ({
      mobility_mode: activeProfile.mobility_mode,
      requires_step_free: activeProfile.requires_step_free,
      avoid_stairs: activeProfile.requires_step_free,
      needs_rest_stops: activeProfile.rest_stop_interval_m > 0,
      max_slope_pct: activeProfile.max_slope_pct,
      min_path_width_cm: activeProfile.min_path_width_cm,
      max_continuous_walk_m: activeProfile.max_continuous_walk_m,
      preferred_surface: activeProfile.preferred_surface,
      crowd_sensitivity: activeProfile.crowd_sensitivity,
    }),
    [activeProfile]
  );

  const runRoutes = useCallback(
    async (
      o: NavPoint | null,
      d: NavPoint | null,
      travelMode: NavTravelMode = mode,
      routeStrategy: NavRouteStrategy = strategy
    ) => {
      if (!o || !d) return;
      setLoadingRoutes(true);
      setRouteError(null);
      setRouteNotice(null);
      try {
        const res = await api.navRoutes({
          origin: o,
          destination: d,
          waypoints,
          mode: travelMode,
          alternatives: 3,
          profile: navProfile,
          strategy: routeStrategy,
        });
        setRoutes(res.routes ?? []);
        setRouteNotice(res.notice ?? null);
        setSelectedRouteId(res.routes?.[0]?.id ?? null);
        setStepsOpen(false);
        if (!res.routes?.length) {
          setRouteError(res.notice || "No route found between these points. Try another travel mode.");
        } else {
          announce(`Route ready. ${res.routes[0].accessibility.label}.`, { caption: true });
        }
      } catch (err) {
        setRoutes([]);
        setRouteError(err instanceof Error ? err.message : "Could not calculate a route.");
      } finally {
        setLoadingRoutes(false);
      }
    },
    [mode, navProfile, announce, strategy, waypoints]
  );

  // Area-level Digital Twin evidence for the current map centre and mode.
  const twinLat = Math.round(mapCenter[0] * 1000) / 1000;
  const twinLng = Math.round(mapCenter[1] * 1000) / 1000;
  useEffect(() => {
    if (!showTwin) return;
    const ctrl = new AbortController();
    setTwinLoading(true);
    setTwinNotice(null);
    api
      .navDigitalTwin(twinLat, twinLng, twinMode, 700, ctrl.signal)
      .then((res) => {
        setTwinData(res);
        setTwinNotice(res.notice ?? null);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setTwinData(null);
        setTwinNotice(err instanceof Error ? err.message : "Area accessibility data unavailable.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setTwinLoading(false);
      });
    return () => ctrl.abort();
  }, [twinLat, twinLng, twinMode, showTwin]);

  const chooseStrategy = (next: NavRouteStrategy) => {
    setStrategy(next);
    if (origin && destination) void runRoutes(origin, destination, mode, next);
  };

  const choosePlace = (place: NavPlace, field: "origin" | "destination") => {
    const point: NavPoint = {
      lat: place.lat,
      lng: place.lng,
      label: place.name || place.display_name,
    };
    setActiveField(null);
    setSearchResults([]);
    setSearchNotice(null);
    if (field === "origin") {
      setOrigin(point);
      setOriginQuery(point.label);
      if (destination) void runRoutes(point, destination);
    } else {
      setDestination(point);
      setDestQuery(point.label);
      setRecents(saveRecent({ label: point.label, lat: point.lat, lng: point.lng }));
      void runRoutes(origin ?? (userLocation ? { lat: userLocation.lat, lng: userLocation.lng, label: "My location" } : null), point);
    }
  };

  const useMyLocationAsOrigin = () => {
    if (!userLocation) {
      enableLiveLocation();
      return;
    }
    const point: NavPoint = { lat: userLocation.lat, lng: userLocation.lng, label: "My location" };
    setOrigin(point);
    setOriginQuery("My location");
    if (destination) void runRoutes(point, destination);
  };

  const addPickedPinAsStop = async () => {
    if (!pickedPin || waypoints.length >= 8) return;
    let label = "Intermediate stop";
    try {
      const reverse = await api.navReverse(pickedPin.lat, pickedPin.lng);
      if (reverse.display_name) label = reverse.display_name;
    } catch {
      // Coordinates remain usable even if reverse geocoding is unavailable.
    }
    const next = [...waypoints, { lat: pickedPin.lat, lng: pickedPin.lng, label }];
    setWaypoints(next);
    setPickedPin(null);
    if (origin && destination) {
      setLoadingRoutes(true);
      try {
        const res = await api.navRoutes({
          origin,
          destination,
          waypoints: next,
          mode,
          alternatives: 3,
          profile: navProfile,
          strategy,
        });
        setRoutes(res.routes ?? []);
        setRouteNotice(res.notice ?? null);
        setSelectedRouteId(res.routes?.[0]?.id ?? null);
      } finally {
        setLoadingRoutes(false);
      }
    }
  };

  const swapEnds = () => {
    if (!origin || !destination) return;
    const o = destination;
    const d = origin;
    setOrigin(o);
    setDestination(d);
    setOriginQuery(o.label);
    setDestQuery(d.label);
    void runRoutes(o, d);
  };

  const changeMode = (next: NavTravelMode) => {
    setMode(next);
    if (origin && destination) void runRoutes(origin, destination, next);
  };

  const toggleOverlay = (category: string) => {
    const next = new Set(overlays);
    if (next.has(category)) next.delete(category);
    else next.add(category);
    setOverlays(next);
    void refreshOverlayPlaces(next);
  };

  const refreshOverlayPlaces = async (cats: Set<string>) => {
    const center = userLocation ?? destination ?? origin;
    if (!center || cats.size === 0) {
      setPlaces([]);
      return;
    }
    setOverlayLoading(true);
    setOverlayNotice(null);
    const collected: NavNearbyPlace[] = [];
    for (const cat of Array.from(cats)) {
      let cached = overlayCache.current.get(cat);
      if (!cached) {
        try {
          const res = await api.navNearby(center.lat, center.lng, cat, 1500);
          cached = res.places ?? [];
          overlayCache.current.set(cat, cached);
          if (res.notice) setOverlayNotice(res.notice);
        } catch {
          cached = [];
          setOverlayNotice("Nearby places unavailable right now.");
        }
      }
      collected.push(...cached);
    }
    const seen = new Set<string>();
    setPlaces(
      collected
        .filter((p) => {
          if (seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        })
        .slice(0, 150)
    );
    setOverlayLoading(false);
  };

  // Community reports around the current area.
  const reportsCenter = userLocation ?? destination ?? origin;
  const reportsLat = reportsCenter ? Math.round(reportsCenter.lat * 100) / 100 : null;
  const reportsLng = reportsCenter ? Math.round(reportsCenter.lng * 100) / 100 : null;

  useEffect(() => {
    if (!showReports || reportsLat == null || reportsLng == null) {
      setReports([]);
      return;
    }
    const ctrl = new AbortController();
    api
      .navReports(reportsLat, reportsLng, 3000, ctrl.signal)
      .then((res) => setReports(res.barriers ?? []))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, [showReports, reportsLat, reportsLng]);

  // Live navigation: progress, next turn and deviation detection.
  useEffect(() => {
    if (!navigating || navPaused || !navUserLocation || !selectedRoute) return;
    const route = selectedRoute;
    const prog = projectOnPolyline(route.geometry, navUserLocation.lat, navUserLocation.lng);
    const remaining = Math.max(0, prog.total - prog.along);
    setRemainingM(remaining);
    setRemainingS(prog.total > 0 ? route.duration_s * (remaining / prog.total) : route.duration_s);

    let nextIdx = route.steps.length - 1;
    let toTurn = 0;
    for (let i = 1; i < route.steps.length; i += 1) {
      const step = route.steps[i];
      if (!step.location) continue;
      const at = projectOnPolyline(route.geometry, step.location[1], step.location[0]).along;
      if (at > prog.along + 5) {
        nextIdx = i;
        toTurn = at - prog.along;
        break;
      }
    }
    setStepIndex(nextIdx);
    setDistToTurn(toTurn);

    const step = route.steps[nextIdx];
    if (step) {
      const cleanInstr = stripHtml(step.instruction);
      if (nextIdx !== lastSpokenStep.current) {
        lastSpokenStep.current = nextIdx;
        spokenKeys.current.clear();
        if (toTurn > 50) speak(`In ${fmtDist(toTurn)}, ${cleanInstr}`);
        else speak(cleanInstr);
        spokenKeys.current.add("initial");
      } else {
        if (toTurn <= 100 && toTurn > 25 && !spokenKeys.current.has("approach")) {
          spokenKeys.current.add("approach");
          speak(`In 100 metres, ${cleanInstr}`);
        }
        if (toTurn <= 25 && !spokenKeys.current.has("now")) {
          spokenKeys.current.add("now");
          speak(cleanInstr);
          if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(200);
        }
      }
    }

    // Arrival detection.
    if (remaining <= 20 && !spokenKeys.current.has("arrival")) {
      spokenKeys.current.add("arrival");
      speak("You have arrived at your destination.");
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }

    if (prog.distance > 45) {
      missCount.current += 1;
      if (missCount.current >= 2) setOffRoute(true);
      if (missCount.current >= 2 && Date.now() - lastReroute.current > 15000 && destination) {
        lastReroute.current = Date.now();
        missCount.current = 0;
        setOffRoute(false);
        announce("You have left the route. Recalculating.", { caption: true });
        void runRoutes(
          { lat: navUserLocation.lat, lng: navUserLocation.lng, label: "Current location" },
          destination
        );
      }
    } else {
      missCount.current = 0;
    }
  }, [navigating, navPaused, navUserLocation, selectedRoute, destination, speak, announce, runRoutes]);

  const startNavigation = () => {
    if (!selectedRoute) return;
    if (!navUserLocation) {
      enableLiveLocation();
      announce("Waiting for GPS. Allow location access to start turn-by-turn guidance.", {
        caption: true,
        visualTitle: "GPS needed",
        tone: "warn",
      });
      return;
    }
    // Unlock speech on the user gesture (required by mobile Safari/Chrome).
    if (speechSupported) {
      try {
        const synth = window.speechSynthesis;
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        synth.speak(u);
      } catch {
        /* ignore */
      }
    }
    // Keep the screen awake during navigation where supported.
    if ("wakeLock" in navigator) {
      (navigator as any)
        .wakeLock.request("screen")
        .then((lock: any) => {
          wakeLockRef.current = lock;
        })
        .catch(() => {
          wakeLockRef.current = null;
        });
    }
    setNavPaused(false);
    setNavigating(true);
    setFollowUser(true);
    setStepIndex(0);
    lastSpokenStep.current = -1;
    missCount.current = 0;
    spokenKeys.current.clear();
    const first = selectedRoute.steps[0];
    announce("Navigation started.", { caption: true });
    if (first) speak(first.instruction, voiceLang || bcp47, true);
  };

  const togglePauseNavigation = useCallback(() => {
    setNavPaused((paused) => {
      const next = !paused;
      if (next && typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
      announce(next ? "Navigation paused. Guidance is muted until you resume." : "Navigation resumed.", {
        caption: true,
        visualTitle: next ? "Paused" : "Resumed",
        tone: next ? "warn" : "info",
      });
      return next;
    });
  }, [announce]);

  const stopNavigation = useCallback(() => {
    setNavPaused(false);
    setNavigating(false);
    setOffRoute(false);
    missCount.current = 0;
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    if (wakeLockRef.current) {
      try {
        wakeLockRef.current.release();
      } catch {
        /* ignore */
      }
      wakeLockRef.current = null;
    }
    if (simulateTimer.current) {
      window.clearInterval(simulateTimer.current);
      simulateTimer.current = null;
    }
    setSimulating(false);
    disableLiveLocation();
    announce("Navigation ended.", { caption: true });
  }, [disableLiveLocation, announce]);

  const startSimulateDrive = () => {
    if (!selectedRoute || simulating) return;
    const coords = selectedRoute.geometry;
    if (!coords || coords.length < 2) return;
    setSimulatedLocation({ lat: coords[0][1], lng: coords[0][0], accuracyM: 5, updatedAt: new Date().toISOString() });
    setSimulating(true);
    let idx = 0;
    simulateTimer.current = window.setInterval(() => {
      idx = Math.min(coords.length - 1, idx + 1);
      const c = coords[idx];
      setSimulatedLocation({ lat: c[1], lng: c[0], accuracyM: 5, updatedAt: new Date().toISOString() });
      if (idx >= coords.length - 1) {
        if (simulateTimer.current) window.clearInterval(simulateTimer.current);
        simulateTimer.current = null;
        setSimulating(false);
      }
    }, 700);
  };

  // Street-level imagery (Mapillary) for the destination / dropped pin / origin.
  const imageryTarget = destination ?? pickedPin ?? origin;
  useEffect(() => {
    if (!showImagery || !imageryTarget) {
      setImageryImages([]);
      setImageryNotice(imageryTarget ? null : "Set a destination or drop a pin first, then open street imagery.");
      return;
    }
    const ctrl = new AbortController();
    setImageryLoading(true);
    api
      .navImagery(imageryTarget.lat, imageryTarget.lng, 250, ctrl.signal)
      .then((res) => {
        setImageryImages(res.images ?? []);
        setImageryNotice(res.notice ?? null);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setImageryImages([]);
        setImageryNotice(err instanceof Error ? err.message : "Street imagery unavailable.");
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setImageryLoading(false);
      });
    return () => ctrl.abort();
  }, [showImagery, imageryTarget?.lat, imageryTarget?.lng]);

  const stopCameraSim = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = null;
    setShowCameraSim(false);
    setCameraError(null);
  }, []);

  const startCameraSim = useCallback(async () => {
    setCameraError(null);
    setShowCameraSim(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      cameraStreamRef.current = stream;
      if (cameraVideoRef.current) {
        cameraVideoRef.current.srcObject = stream;
        await cameraVideoRef.current.play().catch(() => undefined);
      }
    } catch {
      setCameraError(
        "Camera unavailable or permission denied. Obstacle awareness stays in simulation mode — no real detection is claimed."
      );
    }
  }, []);

  useEffect(() => () => stopCameraSim(), [stopCameraSim]);

  // Keyboard: Escape exits navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && navigating) stopNavigation();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigating, stopNavigation]);

  const submitVoice = async (text: string) => {
    const command = text.trim();
    if (!command) return;
    setVoiceBusy(true);
    setVoiceReply(null);
    try {
      const res = await api.navVoice(command, language);
      setVoiceReply({ text: res.reply, lang: res.bcp47 });
      speak(res.reply, res.bcp47);
      announce(res.reply, { caption: true });
      if (res.intent === "stop_navigation") stopNavigation();
      if (res.intent === "nearest_place" && res.category) {
        const next = new Set(overlays);
        next.add(res.category);
        setOverlays(next);
        void refreshOverlayPlaces(next);
      }
      if (res.intent === "navigate_to" && res.destination_query) {
        setDestQuery(res.destination_query);
        setActiveField("destination");
        try {
          const search = await api.navSearch(res.destination_query, userLocation);
          const best = search.results?.[0];
          if (best) choosePlace(best, "destination");
        } catch {
          setSearchNotice("Destination search failed. Type it instead.");
        }
      }
      if (res.intent === "accessible_route") setStepsOpen(true);
    } catch (err) {
      setVoiceReply({ text: err instanceof Error ? err.message : "Voice command failed.", lang: bcp47 });
    } finally {
      setVoiceBusy(false);
      setVoiceText("");
    }
  };

  const startSpeechInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceReply({ text: "This browser does not support microphone input. Type the command instead.", lang: bcp47 });
      return;
    }
    const recognition = new Ctor();
    recognition.lang = bcp47;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) void submitVoice(transcript);
    };
    recognition.onerror = () => setVoiceReply({ text: "Microphone input failed. Type the command instead.", lang: bcp47 });
    recognition.start();
  };

  const openReportAt = (lat: number, lng: number) => {
    setReportForm((prev) => ({ ...prev, lat, lng }));
    setReportMsg(null);
    setReportOpen(true);
  };

  const submitReport = async () => {
    if (!reportForm.title.trim()) return;
    setReportBusy(true);
    try {
      await api.createBarrier({
        corridor: corridorId || "bengaluru-central",
        node_id: null,
        edge_id: null,
        title: reportForm.title.trim(),
        category: reportForm.category,
        description: reportForm.description.trim() || `Reported from /navigate (${reportForm.category}).`,
        lat: reportForm.lat,
        lng: reportForm.lng,
        is_temporary: reportForm.category === "construction",
        severity: reportForm.severity,
        anonymous: true,
      });
      setReportMsg("Report sent to the WAYORA community.");
      setReportForm((prev) => ({ ...prev, title: "", description: "" }));
      announce("Community report submitted.", { caption: true, tone: "success" });
      if (showReports && reportsLat != null && reportsLng != null) {
        const res = await api.navReports(reportsLat, reportsLng, 3000);
        setReports(res.barriers ?? []);
      }
    } catch (err) {
      setReportMsg(err instanceof Error ? err.message : "Could not send the report.");
    } finally {
      setReportBusy(false);
    }
  };

  const currentStep = selectedRoute?.steps[stepIndex] ?? null;
  const arrival = new Date(Date.now() + remainingS * 1000);
  const progressPct =
    selectedRoute && selectedRoute.distance_m > 0
      ? Math.min(100, Math.max(0, ((selectedRoute.distance_m - remainingM) / selectedRoute.distance_m) * 100))
      : 0;

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#101A16] text-[#E9E5D9]">
      <div className="absolute inset-0">
        <NavigationMap
          initialCenter={mapCenter}
          styleId={styleId}
          routes={routes}
          selectedRouteId={selectedRoute?.id ?? null}
          onSelectRoute={setSelectedRouteId}
          userLocation={navUserLocation}
          followUser={followUser && navigating}
          places={places}
          reports={reports}
          origin={origin}
          destination={destination}
          pickedPin={pickedPin}
          onMapClick={(coords) => setPickedPin(coords)}
          navigationMode={navigating}
          twinFeatures={twinData?.features ?? []}
          showTwin={showTwin && !navigating}
          pitch3d={pitch3d}
        />
      </div>

      {/* Top overlay: search, modes and map tools */}
      {!navigating && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 p-3 sm:p-4">
          <div className="flex flex-wrap items-start gap-2">
            <Link
              to="/workspace"
              className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#C5A46D]/40 bg-[#101A16]/95 text-[#E9E5D9] shadow-xl backdrop-blur hover:bg-[#173D30]"
              aria-label="Back to workspace"
            >
              <Navigation className="h-5 w-5" />
            </Link>

            <div className="pointer-events-auto w-full max-w-[440px] flex-1 rounded-2xl border border-[#C5A46D]/30 bg-[#101A16]/95 p-2 shadow-2xl backdrop-blur-md">
              <div className="relative">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 rounded-xl bg-[#173D30]/60 px-3 py-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#74C69D]" />
                    <input
                      value={originQuery}
                      onChange={(e) => {
                        setOriginQuery(e.target.value);
                        setActiveField("origin");
                      }}
                      onFocus={() => setActiveField("origin")}
                      placeholder="Start point"
                      aria-label="Start point"
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#E9E5D9] placeholder-[#A5B0A8] outline-none"
                    />
                    <button
                      type="button"
                      onClick={useMyLocationAsOrigin}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#74C69D] hover:bg-[#28664A]/40"
                      aria-label="Use my current location as the start point"
                    >
                      <LocateFixed className="h-3.5 w-3.5" /> GPS
                    </button>
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-[#173D30]/60 px-3 py-2">
                    <MapPin className="h-4 w-4 shrink-0 text-[#C5A46D]" />
                    <input
                      value={destQuery}
                      onChange={(e) => {
                        setDestQuery(e.target.value);
                        setActiveField("destination");
                      }}
                      onFocus={() => setActiveField("destination")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && searchResults[0]) choosePlace(searchResults[0], "destination");
                      }}
                      placeholder="Where to? Search hospitals, stations, addresses…"
                      aria-label="Destination"
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#E9E5D9] placeholder-[#A5B0A8] outline-none"
                    />
                    {searching && <Loader2 className="h-4 w-4 animate-spin text-[#C5A46D]" />}
                  </div>
                </div>

                <div className="absolute -top-1 right-2 z-10 flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={swapEnds}
                    disabled={!origin || !destination}
                    className="rounded-md border border-[#C5A46D]/40 bg-[#101A16] p-1 text-[#C5A46D] disabled:opacity-40"
                    aria-label="Swap start and destination"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {destination && !origin && (
                  <p className="mt-2 rounded-lg border border-[#C5A46D]/20 bg-[#173D30]/50 px-2 py-1.5 text-[11px] text-[#E9E5D9]">
                    Set a start point, or tap GPS to use your location.
                  </p>
                )}

                {activeField && (searchResults.length > 0 || recents.length > 0) && (
                  <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-[#C5A46D]/20 bg-[#0E1714]">
                    {searchResults.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => choosePlace(place, activeField)}
                        className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-[#173D30]"
                      >
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C5A46D]" />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold">{place.name}</span>
                          <span className="block truncate text-[11px] text-[#A5B0A8]">{place.display_name}</span>
                        </span>
                      </button>
                    ))}
                    {(activeField === "origin" ? originQuery : destQuery).trim().length < 3 &&
                      recents.map((recent) => (
                        <button
                          key={`${recent.label}-${recent.lat}`}
                          type="button"
                          onClick={() => {
                            const point: NavPoint = { ...recent };
                            if (activeField === "origin") {
                              setOrigin(point);
                              setOriginQuery(point.label);
                              setActiveField(null);
                            } else {
                              setDestination(point);
                              setDestQuery(point.label);
                              setActiveField(null);
                              void runRoutes(origin ?? (userLocation ? { lat: userLocation.lat, lng: userLocation.lng, label: "My location" } : null), point);
                            }
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-[#A5B0A8] hover:bg-[#173D30]"
                        >
                          <Compass className="h-3.5 w-3.5 text-[#74C69D]" /> {recent.label}
                        </button>
                      ))}
                    {searchNotice && <p className="px-3 py-2 text-[11px] text-[#E07A5F]">{searchNotice}</p>}
                  </div>
                )}

                <div className="mt-2 flex items-center gap-1">
                  {MODES.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => changeMode(id)}
                      aria-pressed={mode === id}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        mode === id
                          ? "bg-[#C5A46D] text-[#101A16]"
                          : "bg-[#173D30]/60 text-[#A5B0A8] hover:text-[#E9E5D9]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setVoiceOpen((v) => !v)}
                    aria-expanded={voiceOpen}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[#173D30]/60 px-2.5 py-1.5 text-[11px] font-semibold text-[#E9E5D9] hover:bg-[#28664A]"
                  >
                    <Mic className="h-3.5 w-3.5 text-[#C5A46D]" /> Voice
                  </button>
                </div>

                {voiceOpen && (
                  <div className="mt-2 rounded-xl border border-[#C5A46D]/20 bg-[#0E1714] p-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        value={voiceText}
                        onChange={(e) => setVoiceText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void submitVoice(voiceText);
                        }}
                        placeholder='Say or type: "Take me to the nearest hospital"'
                        aria-label="Navigation voice command"
                        className="min-w-0 flex-1 rounded-lg bg-[#173D30]/70 px-2.5 py-2 text-xs outline-none placeholder-[#A5B0A8]"
                      />
                      <button
                        type="button"
                        onClick={startSpeechInput}
                        className="rounded-lg bg-[#173D30] p-2 text-[#C5A46D] hover:bg-[#28664A]"
                        aria-label="Speak command"
                      >
                        <Mic className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitVoice(voiceText)}
                        disabled={voiceBusy || !voiceText.trim()}
                        className="rounded-lg bg-[#C5A46D] p-2 text-[#101A16] disabled:opacity-40"
                        aria-label="Send command"
                      >
                        {voiceBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      </button>
                    </div>
                    {voiceReply && (
                      <p className="mt-1.5 text-[11px] leading-snug text-[#E9E5D9]" lang={voiceReply.lang}>
                        {voiceReply.text}
                      </p>
                    )}
                    <div className="mt-2 border-t border-[#C5A46D]/15 pt-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A5B0A8]">Voice settings</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                        <label className="flex items-center gap-1">
                          <span>Lang</span>
                          <select
                            value={voiceLang}
                            onChange={(e) => setVoiceLang(e.target.value)}
                            className="rounded bg-[#173D30] px-1 py-0.5 text-[#E9E5D9]"
                          >
                            {Object.entries(BCP47).map(([k, v]) => (
                              <option key={k} value={v} className="bg-[#101A16]">
                                {k}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex items-center gap-1">
                          <span>Rate</span>
                          <input
                            type="range"
                            min={0.6}
                            max={1.4}
                            step={0.05}
                            value={voiceRate}
                            onChange={(e) => setVoiceRate(Number(e.target.value))}
                            className="w-20"
                            aria-label="Speech rate"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span>Vol</span>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.05}
                            value={voiceVolume}
                            onChange={(e) => setVoiceVolume(Number(e.target.value))}
                            className="w-20"
                            aria-label="Speech volume"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pointer-events-auto ml-auto flex flex-col items-end gap-1.5">
              <div className="flex overflow-hidden rounded-xl border border-[#C5A46D]/30 bg-[#101A16]/95 shadow-xl backdrop-blur">
                {STYLES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStyleId(s.id)}
                    aria-pressed={styleId === s.id}
                    className={`px-2.5 py-2 text-[11px] font-semibold ${
                      styleId === s.id ? "bg-[#C5A46D] text-[#101A16]" : "text-[#A5B0A8] hover:text-[#E9E5D9]"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOverlayOpen((v) => !v)}
                aria-expanded={overlayOpen}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border shadow-xl backdrop-blur ${
                  overlays.size > 0
                    ? "border-[#C5A46D] bg-[#C5A46D] text-[#101A16]"
                    : "border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9]"
                }`}
                aria-label="Accessible place layers"
              >
                <Layers className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowReports((v) => !v)}
                aria-pressed={showReports}
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold shadow-xl backdrop-blur ${
                  showReports
                    ? "border-[#E07A5F] bg-[#E07A5F] text-[#101A16]"
                    : "border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9]"
                }`}
                aria-label="Toggle community barrier reports"
              >
                <ShieldAlert className="h-4 w-4" /> {reports.length}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!twinOpen) {
                    setTwinOpen(true);
                    setShowTwin(true);
                  } else {
                    setTwinOpen(false);
                  }
                }}
                aria-pressed={showTwin}
                className={`inline-flex h-9 items-center gap-1 rounded-xl border px-2 text-[11px] font-semibold shadow-xl backdrop-blur ${
                  showTwin
                    ? "border-[#74C69D] bg-[#74C69D] text-[#101A16]"
                                              : "border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9]"
                }`}
                aria-label="Toggle Accessibility Digital Twin area layers"
                aria-expanded={twinOpen}
              >
                <Accessibility className="h-4 w-4" /> Twin
              </button>
              <button
                type="button"
                onClick={() => setPitch3d((v) => !v)}
                aria-pressed={pitch3d}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border text-[11px] font-bold shadow-xl backdrop-blur ${
                  pitch3d
                    ? "border-[#C5A46D] bg-[#C5A46D] text-[#101A16]"
                    : "border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9]"
                }`}
                aria-label="Tilt the map into a 3D view"
              >
                3D
              </button>
              <button
                type="button"
                onClick={() => {
                  enableLiveLocation();
                  setFollowUser(true);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9] shadow-xl backdrop-blur"
                aria-label="Show my location"
              >
                <Crosshair className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.querySelector('[role="application"]');
                  if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
                }}
                className="hidden h-9 w-9 items-center justify-center rounded-xl border border-[#C5A46D]/30 bg-[#101A16]/95 text-[#E9E5D9] shadow-xl backdrop-blur sm:inline-flex"
                aria-label="Fullscreen map"
              >
                <Expand className="h-4 w-4" />
              </button>
              </div>

              {twinOpen && (
                <div className="mt-1.5 w-[262px] rounded-2xl border border-[#74C69D]/30 bg-[#101A16]/97 p-2 text-left shadow-2xl backdrop-blur-md">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A5B0A8]">
                      Digital Twin layers
                    </p>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowTwin((v) => !v)}
                        aria-pressed={showTwin}
                        aria-label="Draw Digital Twin area layers on the map"
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          showTwin ? "bg-[#74C69D] text-[#101A16]" : "bg-[#173D30] text-[#A5B0A8]"
                        }`}
                      >
                        {showTwin ? "On map" : "Hidden"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTwinOpen(false)}
                        className="rounded p-0.5 text-[#A5B0A8] hover:text-white"
                        aria-label="Close Digital Twin layers panel"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 grid grid-cols-2 gap-1">
                    {(twinData?.modes ?? []).length === 0 &&
                      (
                        [
                          { id: "wheelchair", label: "Wheelchair" },
                          { id: "vision", label: "Visual" },
                          { id: "hearing", label: "Hearing" },
                          { id: "mobility", label: "Mobility" },
                          { id: "elderly", label: "Elderly" },
                        ] as Array<{ id: TwinMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setTwinMode(m.id)}
                          aria-pressed={twinMode === m.id}
                          className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-medium ${
                            twinMode === m.id
                              ? "bg-[#74C69D] text-[#101A16]"
                              : "bg-[#173D30]/60 text-[#E9E5D9]"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    {(twinData?.modes ?? []).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTwinMode(m.id)}
                        aria-pressed={twinMode === m.id}
                        title={m.description}
                        className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-medium ${
                          twinMode === m.id
                            ? "bg-[#74C69D] text-[#101A16]"
                            : "bg-[#173D30]/60 text-[#E9E5D9]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="mt-1.5 rounded-lg bg-[#173D30]/40 px-2 py-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#A5B0A8]">Legend</p>
                    <ul className="mt-1 space-y-0.5">
                      {(twinData?.legend ?? [
                        { status: "verified_accessible", label: "Verified accessible", color: "#74C69D" },
                        { status: "partial", label: "Partial or limited evidence", color: "#C5A46D" },
                        { status: "barrier", label: "Verified barrier", color: "#E07A5F" },
                        { status: "unknown", label: "Unknown / not mapped", color: "#7E8B83" },
                      ]).map((entry) => (
                        <li key={entry.status} className="flex items-center gap-1.5 text-[10px] text-[#E9E5D9]">
                          <span
                            aria-hidden="true"
                            className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: entry.color }}
                          />
                          {entry.label}
                        </li>
                      ))}
                      <li className="flex items-center gap-1.5 text-[10px] text-[#E9E5D9]">
                        <span aria-hidden="true" className="inline-block h-0.5 w-2.5 rounded bg-[#1A73E8]" />
                        Selected navigation route
                      </li>
                    </ul>
                  </div>

                  <p className="mt-1.5 px-1 text-[10px] leading-snug text-[#A5B0A8]" role="status">
                    {twinLoading
                      ? "Loading OpenStreetMap accessibility features…"
                      : twinData
                        ? `${twinData.counts.total} features within ${twinData.radius_m} m · ${twinData.counts.barrier} barrier(s) · ${twinData.counts.verified_accessible} verified · ${twinData.evidence_coverage_pct}% carry accessibility tags`
                        : "Area layers are off until data loads."}
                  </p>
                  {!showTwin && twinData && (
                    <p className="mt-1 px-1 text-[10px] leading-snug text-[#C5A46D]">
                      Layers are hidden. Press “On map” to draw them again.
                    </p>
                  )}
                  {twinNotice && (
                    <p className="mt-1 px-1 text-[10px] leading-snug text-[#E07A5F]">{twinNotice}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {overlayOpen && (
            <div className="pointer-events-auto mt-2 ml-auto w-full max-w-[280px] rounded-2xl border border-[#C5A46D]/30 bg-[#101A16]/97 p-2 shadow-2xl backdrop-blur-md">
              <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#A5B0A8]">
                Accessible places
              </p>
              <div className="grid grid-cols-2 gap-1">
                {OVERLAYS.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => toggleOverlay(o.id)}
                    aria-pressed={overlays.has(o.id)}
                    className={`rounded-lg px-2 py-1.5 text-left text-[11px] font-medium ${
                      overlays.has(o.id) ? "bg-[#C5A46D] text-[#101A16]" : "bg-[#173D30]/60 text-[#E9E5D9]"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {overlayLoading && (
                <p className="mt-1 flex items-center gap-1 px-1 text-[10px] text-[#A5B0A8]">
                  <Loader2 className="h-3 w-3 animate-spin" /> Loading OpenStreetMap places…
                </p>
              )}
              {overlayNotice && <p className="mt-1 px-1 text-[10px] text-[#E07A5F]">{overlayNotice}</p>}
              {overlays.size === 0 && (
                <p className="mt-1 px-1 text-[10px] text-[#A5B0A8]">
                  Choose a category to load real OpenStreetMap places near the map centre.
                </p>
              )}
            </div>
          )}

          {(geoPermission === "denied" || geoError) && (
            <div className="pointer-events-auto mt-2 max-w-[440px] rounded-xl border border-[#E07A5F]/50 bg-[#101A16]/95 px-3 py-2 text-[11px] text-[#E9E5D9] shadow-xl">
              <span className="font-semibold text-[#E07A5F]">Location unavailable. </span>
              {geoError || "Allow location access in your browser to use live GPS guidance."}
            </div>
          )}
        </div>
      )}

      {/* Route results / accessibility panel */}
      {!navigating && (loadingRoutes || routeError || routes.length > 0 || routeNotice) && (
        <div className="absolute inset-x-3 bottom-3 z-20 max-h-[50dvh] overflow-y-auto rounded-2xl border border-[#C5A46D]/30 bg-[#101A16]/97 p-3 shadow-2xl backdrop-blur-md sm:inset-x-auto sm:left-4 sm:bottom-4 sm:w-[420px]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#C5A46D]">
              Route options
            </h2>
            <button
              type="button"
              onClick={() => {
                setRoutes([]);
                setRouteError(null);
                setRouteNotice(null);
                setDestination(null);
                setDestQuery("");
              }}
              className="rounded-md p-1 text-[#A5B0A8] hover:text-white"
              aria-label="Clear route"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-2 flex flex-wrap gap-1" role="group" aria-label="Route strategy">
            {(
              [
                { id: "most_accessible", label: "Most accessible" },
                { id: "safest", label: "Safest" },
                { id: "shortest", label: "Shortest" },
                { id: "balanced", label: "Balanced" },
              ] as Array<{ id: NavRouteStrategy; label: string }>
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => chooseStrategy(option.id)}
                aria-pressed={strategy === option.id}
                className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                  strategy === option.id
                    ? "bg-[#C5A46D] text-[#101A16]"
                    : "bg-[#173D30]/60 text-[#A5B0A8] hover:text-[#E9E5D9]"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {loadingRoutes && (
            <p className="flex items-center gap-2 py-3 text-xs text-[#A5B0A8]" role="status">
              <Loader2 className="h-4 w-4 animate-spin text-[#C5A46D]" /> Calculating routes from OSRM…
            </p>
          )}

          {routeError && (
            <p className="rounded-lg border border-[#E07A5F]/40 bg-[#E07A5F]/10 px-2.5 py-2 text-xs text-[#E9E5D9]" role="alert">
              {routeError}
            </p>
          )}

          {!loadingRoutes &&
            routes.map((route) => {
              const meta = CLASS_META[route.accessibility.classification] ?? CLASS_META.incomplete;
              const active = route.id === selectedRoute?.id;
              return (
                <div
                  key={route.id}
                  className={`mb-2 rounded-xl border p-2.5 transition-colors ${
                    active ? "border-[#C5A46D] bg-[#173D30]/40" : "border-[#C5A46D]/15 hover:border-[#C5A46D]/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRouteId(route.id);
                      setStepsOpen(false);
                    }}
                    className="w-full text-left"
                    aria-pressed={active}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold">{route.title || "Route"}</span>
                      <span className="text-xs font-semibold tabular-nums">
                        {fmtDist(route.distance_m)} · {fmtDur(route.duration_s)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                        style={{ color: meta.color, backgroundColor: meta.bg }}
                      >
                        {meta.label}
                      </span>
                      {route.accessibility.reports_nearby.length > 0 && (
                        <span className="text-[10px] text-[#E07A5F]">
                          {route.accessibility.reports_nearby.length} report(s) nearby
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#A5B0A8]">
                      {route.accessibility.reasons[0]}
                    </p>
                  </button>
                  {active && (
                    <button
                      type="button"
                      onClick={startNavigation}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#C5A46D] px-3 py-2 text-xs font-bold text-[#101A16] hover:bg-[#d4b47c]"
                    >
                      <Navigation className="h-3.5 w-3.5" /> Start navigation
                    </button>
                  )}
                  {import.meta.env.DEV && selectedRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigating) startNavigation();
                        window.setTimeout(startSimulateDrive, 300);
                      }}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#C5A46D]/50 bg-[#173D30]/40 px-3 py-2 text-xs font-semibold text-[#E9E5D9] hover:bg-[#28664A]"
                      aria-label="Simulate a drive along the route for testing"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Simulate drive (dev)
                    </button>
                  )}
                </div>
              );
            })}

          {selectedRoute && (
            <div className="mt-1 border-t border-[#C5A46D]/15 pt-2">
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#A5B0A8]">
                <span>Accessibility score {selectedRoute.accessibility.score}/100</span>
                <span>Strategy: {strategy.replace(/_/g, " ")}</span>
                <span>Evidence: OpenStreetMap tags</span>
                {selectedRoute.traffic && <span>Traffic: {selectedRoute.traffic.available ? "live" : "unavailable"}</span>}
              </div>
              {selectedRoute.choice_reason && (
                <p className="mt-1.5 rounded-lg border border-[#C5A46D]/20 bg-[#173D30]/40 px-2 py-1.5 text-[10px] leading-snug text-[#E9E5D9]">
                  Why this route: {selectedRoute.choice_reason}
                </p>
              )}
              <ul className="mt-1.5 space-y-1">
                {selectedRoute.accessibility.reasons.slice(0, 3).map((reason) => (
                  <li key={reason} className="flex gap-1.5 text-[11px] leading-snug text-[#E9E5D9]">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#C5A46D]" /> {reason}
                  </li>
                ))}
              </ul>
              {selectedRoute.accessibility.missing_information.length > 0 && (
                <p className="mt-1.5 rounded-lg bg-[#173D30]/50 px-2 py-1.5 text-[10px] leading-snug text-[#A5B0A8]">
                  Not supplied by current data: {selectedRoute.accessibility.missing_information.slice(0, 3).join("; ")}.
                </p>
              )}
              <button
                type="button"
                onClick={() => setStepsOpen((v) => !v)}
                className="mt-2 flex w-full items-center justify-between rounded-lg bg-[#173D30]/60 px-2.5 py-2 text-[11px] font-semibold"
                aria-expanded={stepsOpen}
              >
                <span>Turn-by-turn steps ({selectedRoute.steps.length})</span>
                {stepsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
              {stepsOpen && (
                <ol className="mt-1 max-h-48 space-y-1 overflow-y-auto pr-1">
                  {selectedRoute.steps.map((step, idx) => (
                    <li key={`${step.instruction}-${idx}`} className="flex gap-2 text-[11px] leading-snug">
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#C5A46D]/20 text-[9px] font-bold text-[#C5A46D]">
                        {idx + 1}
                      </span>
                      <span className="flex-1">
                        {stripHtml(step.instruction)}
                        <span className="ml-1 text-[#A5B0A8]">({fmtDist(step.distance_m)})</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}

          {routeNotice && <p className="mt-2 text-[10px] leading-snug text-[#A5B0A8]">{routeNotice}</p>}
          <p className="mt-1.5 text-[10px] leading-snug text-[#6F7F75]">
            {config?.notice ??
              "Development fallback: OpenStreetMap tiles, Nominatim search, Overpass places and OSRM routes."}
            {config && !config.traffic.available ? " Live traffic is unavailable." : ""}
          </p>
        </div>
      )}

      {/* Turn-by-turn HUD */}
      {navigating && selectedRoute && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-30 sm:inset-x-auto sm:left-1/2 sm:w-[640px] sm:-translate-x-1/2">
          <div className="pointer-events-auto rounded-2xl border border-[#C5A46D]/40 bg-[#101A16]/97 p-3 shadow-2xl backdrop-blur-md">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C5A46D] text-[#101A16]">
                <Navigation className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {navPaused
                    ? "Paused — press play to resume guidance"
                    : currentStep
                      ? stripHtml(currentStep.instruction)
                      : "Continue on the route"}
                </p>
                <p className="mt-0.5 text-[11px] text-[#A5B0A8]">
                  In {fmtDist(distToTurn)} · {fmtDist(remainingM)} left · {fmtDur(remainingS)} · ETA{" "}
                  {arrival.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (currentStep) speak(currentStep.instruction, voiceLang || bcp47, true);
                  }}
                  className="rounded-lg bg-[#173D30] p-2 text-[#E9E5D9]"
                  aria-label="Repeat current instruction"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSpeakOn((v) => !v)}
                  className="rounded-lg bg-[#173D30] p-2 text-[#E9E5D9]"
                  aria-label={speakOn ? "Mute spoken guidance" : "Unmute spoken guidance"}
                >
                  {speakOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFollowUser((v) => !v)}
                  aria-pressed={followUser}
                  className={`rounded-lg p-2 ${followUser ? "bg-[#C5A46D] text-[#101A16]" : "bg-[#173D30] text-[#E9E5D9]"}`}
                  aria-label="Follow my location"
                >
                  <LocateFixed className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePauseNavigation}
                  className={`rounded-lg p-2 ${navPaused ? "bg-[#C5A46D] text-[#101A16]" : "bg-[#173D30] text-[#E9E5D9]"}`}
                  aria-label={navPaused ? "Resume navigation" : "Pause navigation"}
                  aria-pressed={navPaused}
                >
                  {navPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={stopNavigation}
                  className="rounded-lg bg-[#E07A5F] p-2 text-[#101A16]"
                  aria-label="End navigation"
                >
                  <Square className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#173D30]">
              <div className="h-full rounded-full bg-[#C5A46D] transition-all" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[10px]">
              <span className={offRoute ? "font-semibold text-[#E07A5F]" : "text-[#A5B0A8]"}>
                {offRoute ? "Off route — recalculating…" : `${selectedRoute.accessibility.label}`}
              </span>
              <span className="text-[#A5B0A8]">
                GPS ±{userLocation ? Math.round(userLocation.accuracyM) : "—"} m
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Notice when GPS is still pending */}
      {navigating && !userLocation && (
        <div className="absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-xl border border-[#C5A46D]/40 bg-[#101A16]/95 px-3 py-2 text-xs shadow-xl">
          Waiting for GPS… allow location access to see live guidance.
        </div>
      )}

      {/* Dropped pin actions */}
      {pickedPin && !navigating && (
        <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#C5A46D]/40 bg-[#101A16]/95 px-3 py-2 text-[11px] shadow-xl">
          <MapPin className="h-3.5 w-3.5 text-[#E07A5F]" />
          <span className="tabular-nums">
            {pickedPin.lat.toFixed(5)}, {pickedPin.lng.toFixed(5)}
          </span>
          <button
            type="button"
            onClick={() => {
              setDestination({ ...pickedPin, label: "Dropped pin" });
              setDestQuery("Dropped pin");
              void runRoutes(origin, { ...pickedPin, label: "Dropped pin" });
              setPickedPin(null);
            }}
            className="rounded-full bg-[#C5A46D] px-2.5 py-1 font-semibold text-[#101A16]"
          >
            Route here
          </button>
          <button
            type="button"
            onClick={() => openReportAt(pickedPin.lat, pickedPin.lng)}
            className="rounded-full border border-[#E07A5F]/60 px-2.5 py-1 font-semibold text-[#E07A5F]"
          >
            Report barrier
          </button>
          <button
            type="button"
            onClick={() => setPickedPin(null)}
            className="rounded-full p-1 text-[#A5B0A8] hover:text-white"
            aria-label="Remove dropped pin"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Street imagery + camera simulation (bottom-left cluster) */}
      <div className="absolute bottom-4 left-4 z-20 flex flex-col gap-2">
        {(showImagery || showCameraSim) && (
          <div className="w-[300px] max-w-[86vw] rounded-2xl border border-[#C5A46D]/40 bg-[#101A16]/97 p-3 shadow-2xl backdrop-blur-md">
            {showImagery && (
              <section aria-label="Street-level imagery">
                <h3 className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <ImageIcon className="h-3.5 w-3.5 text-[#C5A46D]" /> Street imagery
                  <span className="text-[9px] font-normal text-[#A5B0A8]">Mapillary community photos</span>
                </h3>
                {imageryLoading ? (
                  <p className="inline-flex items-center gap-2 text-[11px] text-[#A5B0A8]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Looking for imagery near the selected place…
                  </p>
                ) : imageryImages.length > 0 ? (
                  <>
                    <div className="grid grid-cols-3 gap-1.5">
                      {imageryImages.slice(0, 6).map((img) =>
                        img.image_url ? (
                          <a
                            key={img.id}
                            href={img.image_url}
                            target="_blank"
                            rel="noreferrer"
                            className="block overflow-hidden rounded-lg border border-white/10"
                            aria-label={`Street photo near selected place, captured ${img.captured_at ?? "unknown date"}`}
                          >
                            <img src={img.image_url} alt="" className="h-16 w-full object-cover" loading="lazy" />
                          </a>
                        ) : null
                      )}
                    </div>
                    <p className="mt-1.5 text-[9px] leading-snug text-[#A5B0A8]">
                      © Mapillary contributors. Community-captured imagery — conditions may have changed; verify on site.
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] leading-snug text-[#A5B0A8]">
                    {imageryNotice ?? "No street imagery covers this location yet."}
                  </p>
                )}
              </section>
            )}
            {showCameraSim && (
              <section aria-label="Camera obstacle awareness simulation" className={showImagery ? "mt-3 border-t border-white/10 pt-3" : ""}>
                <h3 className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Camera className="h-3.5 w-3.5 text-[#C5A46D]" /> Obstacle awareness
                  <span className="rounded bg-[#E07A5F]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#E07A5F]">
                    Simulation
                  </span>
                </h3>
                <video ref={cameraVideoRef} playsInline muted className="h-36 w-full rounded-lg bg-black object-cover" aria-label="Camera preview (simulation only)" />
                <p className="mt-1.5 text-[10px] leading-snug text-[#A5B0A8]">
                  {cameraError ??
                    "Preview only — no computer-vision model is configured, so WAYORA is NOT detecting obstacles. Report hazards with “Report barrier”."}
                </p>
                <button
                  type="button"
                  onClick={stopCameraSim}
                  className="mt-2 rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#E9E5D9] hover:bg-[#173D30]"
                >
                  Stop camera
                </button>
              </section>
            )}
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setShowImagery((v) => !v);
              if (showCameraSim) stopCameraSim();
            }}
            aria-pressed={showImagery}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold shadow-xl backdrop-blur ${
              showImagery
                ? "border-[#C5A46D] bg-[#C5A46D] text-[#101A16]"
                : "border-[#C5A46D]/50 bg-[#101A16]/95 hover:bg-[#173D30]"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> Street imagery
          </button>
          <button
            type="button"
            onClick={() => {
              if (showCameraSim) stopCameraSim();
              else void startCameraSim();
            }}
            aria-pressed={showCameraSim}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-[11px] font-semibold shadow-xl backdrop-blur ${
              showCameraSim
                ? "border-[#C5A46D] bg-[#C5A46D] text-[#101A16]"
                : "border-[#C5A46D]/50 bg-[#101A16]/95 hover:bg-[#173D30]"
            }`}
          >
            <Camera className="h-3.5 w-3.5" /> Camera (simulation)
          </button>
        </div>
      </div>

      {/* Community reporting */}
      <button
        type="button"
        onClick={() => {
          const at = userLocation ?? destination ?? origin;
          if (at) openReportAt(at.lat, at.lng);
        }}
        className="absolute bottom-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#C5A46D]/50 bg-[#101A16]/95 px-3 py-2 text-[11px] font-semibold shadow-xl backdrop-blur hover:bg-[#173D30]"
        aria-label="Report an accessibility barrier"
      >
        <Plus className="h-3.5 w-3.5 text-[#E07A5F]" /> Report barrier
      </button>

      {reportOpen && (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Report an accessibility barrier">
          <div className="w-full max-w-md rounded-2xl border border-[#C5A46D]/40 bg-[#101A16] p-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-semibold">
                <Accessibility className="h-4 w-4 text-[#C5A46D]" /> Report a barrier
              </h3>
              <button type="button" onClick={() => setReportOpen(false)} className="rounded p-1 text-[#A5B0A8] hover:text-white" aria-label="Close report dialog">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-2 text-[11px] text-[#A5B0A8]">
              Location: {reportForm.lat.toFixed(5)}, {reportForm.lng.toFixed(5)} · shared with the WAYORA community
            </p>
            <label className="block text-[11px] font-semibold text-[#C5A46D]" htmlFor="nav-report-title">
              What is the barrier?
            </label>
            <input
              id="nav-report-title"
              value={reportForm.title}
              onChange={(e) => setReportForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Broken ramp at metro entrance"
              className="mt-1 w-full rounded-lg bg-[#173D30]/70 px-3 py-2 text-xs outline-none placeholder-[#A5B0A8]"
            />
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="block text-[11px] font-semibold text-[#C5A46D]">
                Category
                <select
                  value={reportForm.category}
                  onChange={(e) => setReportForm((p) => ({ ...p, category: e.target.value }))}
                  className="mt-1 w-full rounded-lg bg-[#173D30]/70 px-2 py-2 text-xs text-[#E9E5D9] outline-none"
                >
                  {REPORT_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#101A16]">
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-[#C5A46D]">
                Severity
                <select
                  value={reportForm.severity}
                  onChange={(e) => setReportForm((p) => ({ ...p, severity: e.target.value }))}
                  className="mt-1 w-full rounded-lg bg-[#173D30]/70 px-2 py-2 text-xs text-[#E9E5D9] outline-none"
                >
                  {["low", "medium", "high", "critical"].map((s) => (
                    <option key={s} value={s} className="bg-[#101A16]">
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="mt-2 block text-[11px] font-semibold text-[#C5A46D]" htmlFor="nav-report-desc">
              Details
            </label>
            <textarea
              id="nav-report-desc"
              value={reportForm.description}
              onChange={(e) => setReportForm((p) => ({ ...p, description: e.target.value }))}
              rows={3}
              placeholder="Describe the barrier and what would help."
              className="mt-1 w-full resize-none rounded-lg bg-[#173D30]/70 px-3 py-2 text-xs outline-none placeholder-[#A5B0A8]"
            />
            {reportMsg && <p className="mt-2 text-[11px] text-[#74C69D]">{reportMsg}</p>}
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setReportOpen(false)} className="rounded-lg px-3 py-2 text-xs text-[#A5B0A8] hover:text-white">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitReport()}
                disabled={reportBusy || !reportForm.title.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C5A46D] px-3 py-2 text-xs font-bold text-[#101A16] disabled:opacity-50"
              >
                {reportBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Map data credits */}
      <div className="pointer-events-none absolute bottom-1 left-1/2 z-10 -translate-x-1/2 text-center text-[9px] text-[#A5B0A8]/80">
        <span className="rounded bg-[#101A16]/70 px-1.5 py-0.5">
          © OpenStreetMap contributors · Esri · OpenTopoMap · OSRM
          {config && !config.google_maps_configured ? " · OSM development fallback" : ""}
        </span>
      </div>

      {/* Live region for navigation announcements */}
      <div className="sr-only" role="status" aria-live="polite">
        {navigating && currentStep ? `${currentStep.instruction}. ${fmtDist(distToTurn)} ahead.` : ""}
      </div>
      <div className="sr-only" role="status" aria-live="assertive">
        {navigating && currentStep ? stripHtml(currentStep.instruction) : ""}
      </div>

    </div>
  );
}
