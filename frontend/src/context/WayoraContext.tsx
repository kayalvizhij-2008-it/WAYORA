import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, getStoredAuthToken, setStoredAuthToken } from "../lib/api";
import { cloudSignIn, cloudSignOut, cloudSignUp, supabase, supabaseConfigured } from "../lib/supabase";
import type { Session } from "@supabase/supabase-js";

/** Map a Supabase session to the session shape the UI already uses. */
function sessionFromCloud(session: Session): AuthSession {
  const meta = session.user.user_metadata || {};
  const email = session.user.email || "";
  return {
    authenticated: true,
    user_id: session.user.id,
    role: "traveler",
    name: meta.full_name || meta.name || email.split("@")[0] || "WAYORA traveler",
    email,
    expires_at: session.expires_at ? new Date(session.expires_at * 1000).toISOString() : undefined,
  };
}
import type {
  AccessibilityDNA,
  AccessibilityPreferences,
  AuthSession,
  BarrierReport,
  CorridorInfo,
  GeoPermissionState,
  IndiaStateDetail,
  IndiaStatesResponse,
  InfrastructureEdge,
  InfrastructureNode,
  RouteCandidate,
  RouteResponse,
  UserLocationState,
} from "../types";

export interface SelectedMapObject {
  kind: "node" | "edge" | "barrier";
  data: InfrastructureNode | InfrastructureEdge | BarrierReport;
}

export interface OfflineBarrierDraft {
  id: string;
  queuedAt: string;
  payload: {
    corridor: string;
    node_id?: string | null;
    edge_id?: string | null;
    title: string;
    category: string;
    description: string;
    lat: number;
    lng: number;
    is_temporary: boolean;
    severity: string;
    anonymous: boolean;
  };
}

export interface OfflineSavedPack {
  id: string;
  savedAt: string;
  corridorName: string;
  originLabel: string;
  destinationLabel: string;
  routeTitle: string;
  distanceM: number;
  steps: { step: number; text: string; distance_m: number; compatibility: string }[];
}

export const DEFAULT_A11Y_PREFS: AccessibilityPreferences = {
  high_contrast: false,
  font_scale: 1.0,
  text_spacing: "normal",
  enhanced_focus: false,
  reduced_motion: false,
  screen_reader_announcements: true,
  live_captions: true,
  caption_size: "md",
  visual_notifications: true,
  tts_enabled: true,
  text_only_mode: false,
  large_targets: false,
  simplified_interactions: false,
  keyboard_hints: false,
  simple_language_mode: false,
  distraction_reduced: false,
  guided_workflows: true,
  preferred_language: "en",
};

interface WayoraContextValue {
  corridors: CorridorInfo[];
  corridorId: string;
  setCorridorId: (id: string) => void;
  profiles: AccessibilityDNA[];
  activeProfile: AccessibilityDNA;
  setActiveProfile: (profile: AccessibilityDNA) => void;
  saveAndSelectProfile: (profile: AccessibilityDNA) => Promise<void>;
  originId: string;
  setOriginId: (id: string) => void;
  destinationId: string;
  setDestinationId: (id: string) => void;
  nodes: InfrastructureNode[];
  edges: InfrastructureEdge[];
  barriers: BarrierReport[];
  routeResponse: RouteResponse | null;
  selectedRoute: RouteCandidate | null;
  selectedRouteId: string;
  setSelectedRouteId: (id: string) => void;
  selectedObject: SelectedMapObject | null;
  setSelectedObject: (obj: SelectedMapObject | null) => void;
  loadingRoutes: boolean;
  errorMsg: string | null;
  refreshAll: () => Promise<void>;
  recomputeRoutes: (overrideProfile?: AccessibilityDNA) => Promise<void>;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  largeText: boolean;
  setLargeText: (v: boolean) => void;
  isOffline: boolean;
  offlineBarrierQueue: OfflineBarrierDraft[];
  enqueueOfflineBarrier: (payload: OfflineBarrierDraft["payload"]) => void;
  syncOfflineBarriers: () => Promise<number>;
  offlinePacks: OfflineSavedPack[];
  saveOfflinePack: (pack: OfflineSavedPack) => void;
  // Live location intelligence
  userLocation: UserLocationState | null;
  geoPermission: GeoPermissionState;
  geoError: string | null;
  enableLiveLocation: () => void;
  disableLiveLocation: () => void;
  userRecenterSeq: number;
  triggerRecenterOnUser: () => void;
  // Real-time barrier sync
  pollIntervalSec: number;
  setPollIntervalSec: (sec: number) => void;
  lastBarrierSync: string | null;
  syncingBarriers: boolean;
  syncBarriersNow: () => Promise<void>;
  // Full India interactive map state
  indiaSummary: IndiaStatesResponse | null;
  selectedStateCode: string | null;
  selectedStateDetail: IndiaStateDetail | null;
  indiaLoading: boolean;
  indiaResetSeq: number;
  selectIndiaState: (isoCode: string | null, opts?: { fetchOsm?: boolean; jumpToCorridor?: boolean }) => Promise<void>;
  resetToIndiaView: () => void;
  refreshIndiaData: () => Promise<void>;
  // Accessibility Center global engine
  accessibilityPrefs: AccessibilityPreferences;
  updateAccessibilityPrefs: (patch: Partial<AccessibilityPreferences>) => Promise<void>;
  resetAccessibilityPrefs: () => Promise<void>;
  liveAnnouncement: string;
  liveCaption: string;
  setLiveCaption: (text: string) => void;
  visualNotice: { title: string; body: string; tone?: "info" | "success" | "warn" } | null;
  clearVisualNotice: () => void;
  announce: (text: string, opts?: { caption?: boolean; visualTitle?: string; tone?: "info" | "success" | "warn" }) => void;
  // Auth session state
  authSession: AuthSession;
  loginAccount: (email: string, password: string) => Promise<void>;
  registerAccount: (name: string, email: string, password: string, preferredLanguage: string) => Promise<void>;
  logoutAccount: () => Promise<void>;
  // Global Voice Assistant panel state
  voiceDrawerOpen: boolean;
  setVoiceDrawerOpen: (open: boolean) => void;
  voiceSessionId: string;
}

const DEFAULT_DNA: AccessibilityDNA = {
  id: "dna-wheelchair",
  name: "Maya — Step-Free Power Wheelchair",
  persona_label: "Power Wheelchair Navigator",
  mobility_mode: "power_wheelchair",
  requires_step_free: true,
  max_slope_pct: 5.0,
  min_path_width_cm: 105,
  max_continuous_walk_m: 600,
  rest_stop_interval_m: 400,
  preferred_surface: "smooth_paved",
  crowd_sensitivity: 3,
  noise_sensitivity: 2,
  glare_sensitivity: 2,
  needs_tactile_paving: false,
  needs_audio_guidance: false,
  needs_visual_alerts: false,
  simplified_language: false,
  preferred_language: "en",
  communication_passport: {
    preferred_contact: "Direct eye-level conversation",
    pace_note: "Allow 110cm clear turning space at elevator lobbies",
    assistance_phrases: ["I require a completely step-free path with slopes at or below 5%."],
    sensory_note: "Standard tolerance",
  },
  caregiver_permissions: {
    enabled: false,
    caregiver_name: "",
    can_view_live_route: false,
    can_receive_barrier_alerts: false,
    can_suggest_detours: false,
  },
};

const WayoraContext = createContext<WayoraContextValue | null>(null);

const QUEUE_KEY = "wayora_offline_barrier_queue";
const PACKS_KEY = "wayora_offline_route_packs";
const PROFILE_KEY = "wayora_active_profile_id";
const A11Y_KEY = "wayora_a11y_prefs";
const VOICE_SID_KEY = "wayora_voice_session_id";

export function WayoraProvider({ children }: { children: React.ReactNode }) {
  const [corridors, setCorridors] = useState<CorridorInfo[]>([]);
  const [corridorId, setCorridorIdState] = useState<string>("bengaluru-central");
  const [profiles, setProfiles] = useState<AccessibilityDNA[]>([DEFAULT_DNA]);
  const [activeProfile, setActiveProfileState] = useState<AccessibilityDNA>(DEFAULT_DNA);
  const [originId, setOriginId] = useState<string>("blr-cubbon-metro");
  const [destinationId, setDestinationId] = useState<string>("blr-atrium-service");
  const [nodes, setNodes] = useState<InfrastructureNode[]>([]);
  const [edges, setEdges] = useState<InfrastructureEdge[]>([]);
  const [barriers, setBarriers] = useState<BarrierReport[]>([]);
  const [routeResponse, setRouteResponse] = useState<RouteResponse | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const [selectedObject, setSelectedObject] = useState<SelectedMapObject | null>(null);
  const [loadingRoutes, setLoadingRoutes] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  // Accessibility Center global engine
  const [accessibilityPrefs, setAccessibilityPrefs] = useState<AccessibilityPreferences>(() => {
    try {
      const saved = localStorage.getItem(A11Y_KEY);
      if (saved) return { ...DEFAULT_A11Y_PREFS, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_A11Y_PREFS;
  });
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [liveCaption, setLiveCaption] = useState<string>("");
  const [visualNotice, setVisualNotice] = useState<{ title: string; body: string; tone?: "info" | "success" | "warn" } | null>(null);

  // Full India Atlas state
  const [indiaSummary, setIndiaSummary] = useState<IndiaStatesResponse | null>(null);
  const [selectedStateCode, setSelectedStateCode] = useState<string | null>(null);
  const [selectedStateDetail, setSelectedStateDetail] = useState<IndiaStateDetail | null>(null);
  const [indiaLoading, setIndiaLoading] = useState<boolean>(false);
  const [indiaResetSeq, setIndiaResetSeq] = useState<number>(0);

  // Auth & Voice Drawer
  const [authSession, setAuthSession] = useState<AuthSession>({
    authenticated: false,
    role: "traveler",
    name: "Guest Navigator",
    email: null,
  });
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState<boolean>(false);
  const [voiceSessionId] = useState<string>(() => {
    try {
      const existing = localStorage.getItem(VOICE_SID_KEY);
      if (existing) return existing;
      const fresh = `vs-${Date.now().toString(36)}`;
      localStorage.setItem(VOICE_SID_KEY, fresh);
      return fresh;
    } catch {
      return `vs-${Date.now().toString(36)}`;
    }
  });

  // Live geolocation state (single watcher reference to prevent duplicates)
  const [userLocation, setUserLocation] = useState<UserLocationState | null>(null);
  const [geoPermission, setGeoPermission] = useState<GeoPermissionState>("idle");
  const [geoError, setGeoError] = useState<string | null>(null);
  const [userRecenterSeq, setUserRecenterSeq] = useState<number>(0);
  const watchIdRef = useRef<number | null>(null);

  // Real-time barrier polling state (deduplicated)
  const [pollIntervalSec, setPollIntervalSec] = useState<number>(30);
  const [lastBarrierSync, setLastBarrierSync] = useState<string | null>(null);
  const [syncingBarriers, setSyncingBarriers] = useState<boolean>(false);
  const feedAbortRef = useRef<AbortController | null>(null);
  const routeRequestSeqRef = useRef<number>(0);

  const [offlineBarrierQueue, setOfflineBarrierQueue] = useState<OfflineBarrierDraft[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    } catch {
      return [];
    }
  });
  const [offlinePacks, setOfflinePacks] = useState<OfflineSavedPack[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(PACKS_KEY) || "[]");
    } catch {
      return [];
    }
  });

  // Apply Accessibility Center preferences onto <html> DOM globally across all pages
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("wayora-high-contrast", accessibilityPrefs.high_contrast);
    root.classList.toggle("wayora-text-scale-large", accessibilityPrefs.font_scale > 1.05);
    root.classList.toggle("wayora-spacing-relaxed", accessibilityPrefs.text_spacing === "relaxed");
    root.classList.toggle("wayora-spacing-wide", accessibilityPrefs.text_spacing === "wide");
    root.classList.toggle("wayora-enhanced-focus", accessibilityPrefs.enhanced_focus);
    root.classList.toggle("wayora-reduced-motion", accessibilityPrefs.reduced_motion);
    root.classList.toggle("wayora-large-targets", accessibilityPrefs.large_targets);
    root.classList.toggle("wayora-distraction-reduced", accessibilityPrefs.distraction_reduced);
    root.style.setProperty("--wayora-font-scale", String(accessibilityPrefs.font_scale || 1));
    root.lang = accessibilityPrefs.preferred_language || "en";
    try {
      localStorage.setItem(A11Y_KEY, JSON.stringify(accessibilityPrefs));
    } catch {
      // ignore storage errors
    }
  }, [accessibilityPrefs]);

  const announce = useCallback(
    (
      text: string,
      opts?: { caption?: boolean; visualTitle?: string; tone?: "info" | "success" | "warn" }
    ) => {
      if (accessibilityPrefs.screen_reader_announcements) {
        setLiveAnnouncement(text);
      }
      if (opts?.caption && accessibilityPrefs.live_captions) {
        setLiveCaption(text);
      }
      if (opts?.visualTitle && accessibilityPrefs.visual_notifications) {
        setVisualNotice({ title: opts.visualTitle, body: text, tone: opts.tone || "info" });
      }
    },
    [
      accessibilityPrefs.screen_reader_announcements,
      accessibilityPrefs.live_captions,
      accessibilityPrefs.visual_notifications,
    ]
  );

  const clearVisualNotice = useCallback(() => setVisualNotice(null), []);

  const updateAccessibilityPrefs = useCallback(async (patch: Partial<AccessibilityPreferences>) => {
    setAccessibilityPrefs((prev) => {
      const next = { ...prev, ...patch };
      api.saveAccessibilityPreferences?.(next).catch(() => undefined);
      return next;
    });
  }, []);

  const resetAccessibilityPrefs = useCallback(async () => {
    setAccessibilityPrefs(DEFAULT_A11Y_PREFS);
    await api.saveAccessibilityPreferences?.(DEFAULT_A11Y_PREFS).catch(() => undefined);
  }, []);

  // Backwards-compatible quick toggles on rail
  const highContrast = accessibilityPrefs.high_contrast;
  const setHighContrast = useCallback(
    (v: boolean) => {
      updateAccessibilityPrefs({ high_contrast: v });
    },
    [updateAccessibilityPrefs]
  );
  const largeText = accessibilityPrefs.font_scale > 1.05;
  const setLargeText = useCallback(
    (v: boolean) => {
      updateAccessibilityPrefs({ font_scale: v ? 1.15 : 1.0 });
    },
    [updateAccessibilityPrefs]
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Clean up geolocation watcher on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const disableLiveLocation = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGeoPermission("idle");
  }, []);

  const enableLiveLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoPermission("unavailable");
      setGeoError("Browser geolocation is unavailable on this device.");
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setGeoPermission("requesting");
    setGeoError(null);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGeoPermission("active");
        setGeoError(null);
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyM: Math.round(pos.coords.accuracy || 15),
          updatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        if (err.code === 1) {
          setGeoPermission("denied");
          setGeoError("Location permission denied. You can still select origins manually or via India search.");
        } else {
          setGeoPermission("unavailable");
          setGeoError(`Location unavailable (${err.message || "signal timeout"}).`);
        }
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );
  }, []);

  const triggerRecenterOnUser = useCallback(() => {
    if (userLocation) {
      setUserRecenterSeq((s) => s + 1);
    } else {
      enableLiveLocation();
    }
  }, [userLocation, enableLiveLocation]);

  const setActiveProfile = useCallback((p: AccessibilityDNA) => {
    setActiveProfileState(p);
    try {
      localStorage.setItem(PROFILE_KEY, p.id);
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const loadCorridorInfraAndRoutes = useCallback(
    async (cId: string, oId: string, dId: string, prof: AccessibilityDNA) => {
      const seq = ++routeRequestSeqRef.current;
      setLoadingRoutes(true);
      setErrorMsg(null);
      try {
        const [infra, routeData] = await Promise.all([
          api.getInfrastructure({ corridor: cId }),
          api.computeRoutes({
            corridor: cId,
            origin_id: oId,
            destination_id: dId,
            profile: prof,
          }),
        ]);
        if (seq !== routeRequestSeqRef.current) return;
        setNodes(infra.nodes);
        setEdges(infra.edges);
        setBarriers(infra.barriers);
        setLastBarrierSync(routeData.data_source_meta?.server_timestamp || new Date().toISOString());
        setRouteResponse(routeData);
        const rec = routeData.routes.find((r) => r.is_recommended) || routeData.routes[0];
        if (rec) setSelectedRouteId(rec.id);
      } catch (err: any) {
        if (seq === routeRequestSeqRef.current) {
          setErrorMsg(err?.message || "Failed to load corridor data");
        }
      } finally {
        if (seq === routeRequestSeqRef.current) {
          setLoadingRoutes(false);
        }
      }
    },
    []
  );

  // Full India Atlas helpers
  const refreshIndiaData = useCallback(async () => {
    if (!api.getIndiaStates) return;
    setIndiaLoading(true);
    try {
      const summary = await api.getIndiaStates();
      setIndiaSummary(summary);
    } catch {
      // non-fatal offline resilience
    } finally {
      setIndiaLoading(false);
    }
  }, []);

  const selectIndiaState = useCallback(
    async (isoCode: string | null, opts?: { fetchOsm?: boolean; jumpToCorridor?: boolean }) => {
      setSelectedStateCode(isoCode);
      if (!isoCode) {
        setSelectedStateDetail(null);
        return;
      }
      if (!api.getIndiaStateDetail) return;
      setIndiaLoading(true);
      try {
        const detail = await api.getIndiaStateDetail(isoCode, Boolean(opts?.fetchOsm));
        setSelectedStateDetail(detail);
        announce(`Selected ${detail.name} (${detail.district_count} districts, ${detail.hub_count} hubs).`, {
          visualTitle: detail.name,
          tone: "info",
        });
        if (opts?.jumpToCorridor && detail.corridor_id) {
          const corr = corridors.find((c) => c.id === detail.corridor_id);
          if (corr) {
            setCorridorIdState(corr.id);
            setOriginId(corr.default_origin_id);
            setDestinationId(corr.default_destination_id);
            loadCorridorInfraAndRoutes(corr.id, corr.default_origin_id, corr.default_destination_id, activeProfile);
          }
        }
      } catch {
        // ignore if state lookup unavailable
      } finally {
        setIndiaLoading(false);
      }
    },
    [corridors, activeProfile, loadCorridorInfraAndRoutes, announce]
  );

  const resetToIndiaView = useCallback(() => {
    setSelectedStateCode(null);
    setSelectedStateDetail(null);
    setIndiaResetSeq((s) => s + 1);
  }, []);

  // Deduplicated barrier feed sync
  const syncBarriersNow = useCallback(async () => {
    if (isOffline) return;
    if (feedAbortRef.current) {
      feedAbortRef.current.abort();
    }
    const ctrl = new AbortController();
    feedAbortRef.current = ctrl;
    setSyncingBarriers(true);
    try {
      const feed = await api.getBarriersFeed(corridorId, ctrl.signal);
      setBarriers(feed.barriers);
      setLastBarrierSync(feed.server_timestamp);
      if (api.getIndiaStates) {
        api.getIndiaStates().then(setIndiaSummary).catch(() => undefined);
      }
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        // Silent fallback on transient background polling errors
      }
    } finally {
      if (feedAbortRef.current === ctrl) {
        feedAbortRef.current = null;
        setSyncingBarriers(false);
      }
    }
  }, [corridorId, isOffline]);

  useEffect(() => {
    if (pollIntervalSec <= 0 || isOffline) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        syncBarriersNow();
      }
    }, pollIntervalSec * 1000);
    return () => {
      window.clearInterval(timer);
      feedAbortRef.current?.abort();
    };
  }, [pollIntervalSec, isOffline, syncBarriersNow]);

  // Initial bootstrap (runs once)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [corrList, profList] = await Promise.all([api.getCorridors(), api.getProfiles()]);
        if (!active) return;
        setCorridors(corrList);
        if (profList.length > 0) {
          setProfiles(profList);
          const storedId = localStorage.getItem(PROFILE_KEY);
          const matched = profList.find((p) => p.id === storedId) || profList[0];
          setActiveProfileState(matched);
          const corr = corrList.find((c) => c.id === "bengaluru-central") || corrList[0];
          if (corr) {
            setCorridorIdState(corr.id);
            setOriginId(corr.default_origin_id);
            setDestinationId(corr.default_destination_id);
            await loadCorridorInfraAndRoutes(
              corr.id,
              corr.default_origin_id,
              corr.default_destination_id,
              matched
            );
          }
        }
        // Secondary non-blocking metadata hydration (India Atlas, A11y prefs, Auth session)
        if (api.getIndiaStates) {
          api.getIndiaStates().then((s) => active && setIndiaSummary(s)).catch(() => undefined);
        }
        if (api.getAccessibilityPreferences) {
          api.getAccessibilityPreferences()
            .then((res) => {
              if (active && res?.preferences && res.updated_at) {
                setAccessibilityPrefs((prev) => ({ ...prev, ...res.preferences }));
              }
            })
            .catch(() => undefined);
        }
        if (supabaseConfigured && supabase) {
          supabase.auth
            .getSession()
            .then(({ data }) => {
              if (active && data.session) setAuthSession(sessionFromCloud(data.session));
            })
            .catch(() => undefined);
        } else if (getStoredAuthToken() && api.getAuthMe) {
          api.getAuthMe().then((me) => active && setAuthSession(me)).catch(() => undefined);
        }
      } catch (err: any) {
        if (active) setErrorMsg(err?.message || "Unable to connect to WAYORA API");
      }
    })();
    return () => {
      active = false;
    };
  }, [loadCorridorInfraAndRoutes]);

  const setCorridorId = useCallback(
    (nextId: string) => {
      setCorridorIdState(nextId);
      setSelectedObject(null);
      const corr = corridors.find((c) => c.id === nextId);
      const o = corr?.default_origin_id || "";
      const d = corr?.default_destination_id || "";
      setOriginId(o);
      setDestinationId(d);
      loadCorridorInfraAndRoutes(nextId, o, d, activeProfile);
    },
    [corridors, activeProfile, loadCorridorInfraAndRoutes]
  );

  const recomputeRoutes = useCallback(
    async (overrideProfile?: AccessibilityDNA) => {
      const prof = overrideProfile || activeProfile;
      await loadCorridorInfraAndRoutes(corridorId, originId, destinationId, prof);
    },
    [corridorId, originId, destinationId, activeProfile, loadCorridorInfraAndRoutes]
  );

  const refreshAll = useCallback(async () => {
    const profList = await api.getProfiles();
    setProfiles(profList);
    await loadCorridorInfraAndRoutes(corridorId, originId, destinationId, activeProfile);
    refreshIndiaData();
  }, [corridorId, originId, destinationId, activeProfile, loadCorridorInfraAndRoutes, refreshIndiaData]);

  const saveAndSelectProfile = useCallback(
    async (prof: AccessibilityDNA) => {
      const saved = await api.saveProfile(prof);
      const profList = await api.getProfiles();
      setProfiles(profList);
      setActiveProfile(saved);
      await loadCorridorInfraAndRoutes(corridorId, originId, destinationId, saved);
    },
    [corridorId, originId, destinationId, setActiveProfile, loadCorridorInfraAndRoutes]
  );

  const enqueueOfflineBarrier = useCallback((payload: OfflineBarrierDraft["payload"]) => {
    const item: OfflineBarrierDraft = {
      id: `offline-${Date.now()}`,
      queuedAt: new Date().toISOString(),
      payload,
    };
    setOfflineBarrierQueue((prev) => {
      const next = [item, ...prev];
      localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const syncOfflineBarriers = useCallback(async () => {
    if (offlineBarrierQueue.length === 0) return 0;
    let synced = 0;
    const remaining: OfflineBarrierDraft[] = [];
    for (const item of offlineBarrierQueue) {
      try {
        await api.createBarrier(item.payload);
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    setOfflineBarrierQueue(remaining);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    if (synced > 0) {
      await loadCorridorInfraAndRoutes(corridorId, originId, destinationId, activeProfile);
    }
    return synced;
  }, [offlineBarrierQueue, corridorId, originId, destinationId, activeProfile, loadCorridorInfraAndRoutes]);

  const saveOfflinePack = useCallback((pack: OfflineSavedPack) => {
    setOfflinePacks((prev) => {
      const next = [pack, ...prev.filter((p) => p.id !== pack.id)].slice(0, 8);
      localStorage.setItem(PACKS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const loginAccount = useCallback(
    async (email: string, password: string) => {
      if (supabaseConfigured) {
        const session = await cloudSignIn(email, password);
        const next = sessionFromCloud(session);
        setAuthSession(next);
        announce(`Signed in as ${next.name}.`, { visualTitle: "Session Active", tone: "success" });
        return;
      }
      const res = await api.login(email, password);
      setStoredAuthToken(res.token);
      setAuthSession({
        authenticated: true,
        user_id: res.user_id,
        role: res.role,
        name: res.name,
        email: res.email,
        expires_at: res.expires_at,
      });
      announce(`Signed in as ${res.name} (${res.role}).`, { visualTitle: "Session Active", tone: "success" });
    },
    [announce]
  );

  const registerAccount = useCallback(
    async (name: string, email: string, password: string, preferredLanguage: string) => {
      if (supabaseConfigured) {
        const session = await cloudSignUp(name, email, password, preferredLanguage);
        const next = sessionFromCloud(session);
        setAuthSession(next);
        announce(`Account created for ${next.name}.`, { visualTitle: "Welcome to WAYORA", tone: "success" });
        return;
      }
      const res = await api.register(name, email, password, preferredLanguage);
      setStoredAuthToken(res.token);
      setAuthSession({
        authenticated: true,
        user_id: res.user_id,
        role: res.role,
        name: res.name,
        email: res.email,
        expires_at: res.expires_at,
      });
      announce(`Account created for ${res.name}.`, { visualTitle: "Welcome to WAYORA", tone: "success" });
    },
    [announce]
  );

  const logoutAccount = useCallback(async () => {
    if (supabaseConfigured) {
      await cloudSignOut();
    } else {
      try {
        await api.logout();
      } catch {
        // clear local token even if offline
      }
    }
    setStoredAuthToken(null);
    setAuthSession({ authenticated: false, role: "traveler", name: "Guest Navigator", email: null });
    announce("Signed out safely.", { visualTitle: "Session Closed", tone: "info" });
  }, [announce]);

  const selectedRoute =
    routeResponse?.routes.find((r) => r.id === selectedRouteId) || routeResponse?.routes[0] || null;

  return (
    <WayoraContext.Provider
      value={{
        corridors,
        corridorId,
        setCorridorId,
        profiles,
        activeProfile,
        setActiveProfile,
        saveAndSelectProfile,
        originId,
        setOriginId,
        destinationId,
        setDestinationId,
        nodes,
        edges,
        barriers,
        routeResponse,
        selectedRoute,
        selectedRouteId,
        setSelectedRouteId,
        selectedObject,
        setSelectedObject,
        loadingRoutes,
        errorMsg,
        refreshAll,
        recomputeRoutes,
        highContrast,
        setHighContrast,
        largeText,
        setLargeText,
        isOffline,
        offlineBarrierQueue,
        enqueueOfflineBarrier,
        syncOfflineBarriers,
        offlinePacks,
        saveOfflinePack,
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
        refreshIndiaData,
        accessibilityPrefs,
        updateAccessibilityPrefs,
        resetAccessibilityPrefs,
        liveAnnouncement,
        liveCaption,
        setLiveCaption,
        visualNotice,
        clearVisualNotice,
        announce,
        authSession,
        loginAccount,
        registerAccount,
        logoutAccount,
        voiceDrawerOpen,
        setVoiceDrawerOpen,
        voiceSessionId,
      }}
    >
      {children}
    </WayoraContext.Provider>
  );
}

export function useWayora() {
  const ctx = useContext(WayoraContext);
  if (!ctx) throw new Error("useWayora must be used inside WayoraProvider");
  return ctx;
}
