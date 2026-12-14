import type {
  AccessibilityDNA,
  AccessibilityPreferences,
  AuditLogEntry,
  AuthSession,
  BarrierReport,
  CorridorInfo,
  GeoPlaceResult,
  IndiaSearchResult,
  IndiaStateDetail,
  IndiaStatesResponse,
  InfrastructureEdge,
  InfrastructureNode,
  NavConfigResponse,
  NavImageryResponse,
  NavNearbyResponse,
  NavPoint,
  NavReportsResponse,
  NavReverseResponse,
  NavRoutesResponse,
  NavSearchResponse,
  NavRouteStrategy,
  NavTravelMode,
  NavTwinResponse,
  NavVoiceResult,
  TwinMode,
  RepairImpactEstimate,
  RouteResponse,
  VoiceChatResponse,
  VoiceChatTurn,
  VoiceLanguageInfo,
  VoicePreset,
  VoiceTTSResult,
} from "../types";

const AUTH_TOKEN_KEY = "wayora_auth_token";

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getStoredAuthToken();
  const res = await fetch(url, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    const errText = await res.text();
    let msg = `API error ${res.status}`;
    try {
      const parsed = JSON.parse(errText);
      if (parsed.detail) msg = parsed.detail;
    } catch {
      if (errText) msg = errText;
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<{ status: string; service: string }>("/api/health"),
  getCorridors: () => request<CorridorInfo[]>("/api/corridors"),
  getProfiles: () => request<AccessibilityDNA[]>("/api/profiles"),
  saveProfile: (profile: AccessibilityDNA) =>
    request<AccessibilityDNA>("/api/profiles", {
      method: "POST",
      body: JSON.stringify(profile),
    }),
  getInfrastructure: (params: {
    corridor?: string;
    node_type?: string;
    verification_state?: string;
    q?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params.corridor) sp.set("corridor", params.corridor);
    if (params.node_type && params.node_type !== "all") sp.set("node_type", params.node_type);
    if (params.verification_state && params.verification_state !== "all")
      sp.set("verification_state", params.verification_state);
    if (params.q) sp.set("q", params.q);
    return request<{
      corridor: string;
      nodes: InfrastructureNode[];
      edges: InfrastructureEdge[];
      barriers: BarrierReport[];
    }>(`/api/infrastructure?${sp.toString()}`);
  },
  verifyInfrastructureNode: (nodeId: string, status: string, verificationState: string) =>
    request<InfrastructureNode>(`/api/infrastructure/${nodeId}/verify`, {
      method: "POST",
      body: JSON.stringify({ status, verification_state: verificationState }),
    }),
  getBarriers: (corridor?: string) =>
    request<BarrierReport[]>(`/api/barriers${corridor ? `?corridor=${encodeURIComponent(corridor)}` : ""}`),
  getBarriersFeed: (corridor?: string, signal?: AbortSignal) =>
    request<{
      corridor: string;
      server_timestamp: string;
      recommended_poll_s: number;
      active_count: number;
      resolved_count: number;
      expired_count: number;
      barriers: BarrierReport[];
    }>(`/api/barriers/feed${corridor ? `?corridor=${encodeURIComponent(corridor)}` : ""}`, { signal }),
  uploadBarrierImage: async (file: File, category: string) => {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("category", category);
    return request<{ image_path: string; image_analysis: Record<string, any> }>("/api/barriers/upload-image", {
      method: "POST",
      body: fd,
    });
  },
  createBarrier: (payload: {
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
    image_path?: string | null;
    image_analysis?: Record<string, any> | null;
  }) =>
    request<BarrierReport>("/api/barriers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyBarrier: (barrierId: string, action: "confirm" | "resolve" | "dispute") =>
    request<BarrierReport>(`/api/barriers/${barrierId}/verify`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  updateBarrierStatus: (barrierId: string, resolution_status: string, note: string) =>
    request<BarrierReport>(`/api/barriers/${barrierId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ resolution_status, actor_role: "authority_engineer", note }),
    }),
  computeRoutes: (payload: {
    corridor: string;
    origin_id?: string;
    destination_id?: string;
    profile: AccessibilityDNA;
    simulated_failures?: Record<string, any>[];
  }) =>
    request<RouteResponse>("/api/routes/compute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  requestAssistance: (payload: {
    corridor: string;
    target_node_id: string;
    service_name: string;
    user_confirmed: boolean;
    message: string;
    profile_id: string;
  }) =>
    request<{ status: string; audit_id: string; message: string }>("/api/reverse/request-assistance", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  simulateTwin: (payload: {
    corridor: string;
    origin_id?: string;
    destination_id?: string;
    profile: AccessibilityDNA;
    overrides: Record<string, any>[];
  }) =>
    request<any>("/api/twin/simulate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAuthoritySummary: (corridor: string) =>
    request<{
      corridor: string;
      summary: {
        open_barriers: number;
        resolved_barriers: number;
        unknown_infrastructure_items: number;
        stale_or_conflicting_items: number;
        verified_nodes: number;
        total_nodes: number;
      };
      priority_queue: RepairImpactEstimate[];
      accessibility_gaps: Array<{
        id: string;
        name: string;
        type: string;
        verification_state: string;
        source: string;
        reason: string;
      }>;
      audit_logs: AuditLogEntry[];
    }>(`/api/authority/summary?corridor=${encodeURIComponent(corridor)}`),
  searchGeo: (q: string, corridor: string) =>
    request<{
      query: string;
      provider: string;
      results: GeoPlaceResult[];
      external_used: boolean;
      notice?: string;
    }>(`/api/geo/search?q=${encodeURIComponent(q)}&corridor=${encodeURIComponent(corridor)}`),
  fetchOverpass: (lat: number, lng: number) =>
    request<{
      provider: string;
      elements: Array<Record<string, any>>;
      external_used: boolean;
      notice?: string;
    }>(`/api/geo/overpass?lat=${lat}&lng=${lng}`),
  buildCommunicationPack: (segments: any[], language: string, simplified: boolean) =>
    request<{
      language: string;
      language_label: string;
      simplified: boolean;
      steps: Array<{ step: number; pictogram: string; text: string; distance_m: number; compatibility: string }>;
      tts_script: string;
    }>("/api/communication/pack", {
      method: "POST",
      body: JSON.stringify({ segments, language, simplified }),
    }),

  // Auth & Session
  getAuthMe: () => request<AuthSession>("/api/auth/me"),
  login: (email: string, password: string) =>
    request<AuthSession & { token: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string, preferred_language: string) =>
    request<AuthSession & { token: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password, preferred_language }),
    }),
  logout: () =>
    request<{ status: string }>("/api/auth/logout", {
      method: "POST",
    }),

  // Accessibility Center Preferences
  getAccessibilityPreferences: (prefId = "default") =>
    request<{ id: string; preferences: AccessibilityPreferences; updated_at: string | null }>(
      `/api/accessibility/preferences?pref_id=${encodeURIComponent(prefId)}`
    ),
  saveAccessibilityPreferences: (prefs: AccessibilityPreferences, prefId = "default") =>
    request<{ id: string; preferences: AccessibilityPreferences; updated_at: string }>(
      `/api/accessibility/preferences?pref_id=${encodeURIComponent(prefId)}`,
      {
        method: "PUT",
        body: JSON.stringify(prefs),
      }
    ),

  // Full India Geo Map
  getIndiaStates: () => request<IndiaStatesResponse>("/api/india/states"),
  getIndiaStateDetail: (stateKey: string, liveOsm = false) =>
    request<IndiaStateDetail>(
      `/api/india/states/${encodeURIComponent(stateKey)}?live_osm=${liveOsm ? "true" : "false"}`
    ),
  searchIndia: (q: string) =>
    request<{
      query: string;
      provider: string;
      results: IndiaSearchResult[];
      external_used: boolean;
      last_updated: string;
    }>(`/api/india/search?q=${encodeURIComponent(q)}`),

  // ElevenLabs Multilingual Voice Assistant
  getVoiceConfig: () =>
    request<{
      elevenlabs_configured: boolean;
      model_tts: string;
      model_stt: string;
      default_voice_id: string;
      voices: VoicePreset[];
      supported_languages: VoiceLanguageInfo[];
      notice?: string;
    }>("/api/voice/config"),
  getVoiceSession: (sessionId: string) =>
    request<{
      session_id: string;
      preferred_language: string;
      detected_language: string;
      recording_consent: boolean;
      store_history: boolean;
      turns: VoiceChatTurn[];
    }>(`/api/voice/session/${encodeURIComponent(sessionId)}`),
  clearVoiceSession: (sessionId: string) =>
    request<{ status: string }>(`/api/voice/session/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }),
  voiceChat: (payload: {
    session_id: string;
    message: string;
    preferred_language: string;
    voice_id?: string;
    speak_response: boolean;
    recording_consent: boolean;
    store_history: boolean;
    context: Record<string, any>;
  }) =>
    request<VoiceChatResponse>("/api/voice/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  voiceStt: (file: Blob, languageHint: string, recordingConsent: boolean) => {
    const fd = new FormData();
    fd.append("file", file, "voice.webm");
    fd.append("language_hint", languageHint);
    fd.append("recording_consent", recordingConsent ? "true" : "false");
    return request<{
      elevenlabs_configured: boolean;
      text: string;
      detected_language: string;
      detail?: string;
    }>("/api/voice/stt", {
      method: "POST",
      body: fd,
    });
  },
  voiceTts: (payload: { text: string; language: string; voice_id?: string }) =>
    request<VoiceTTSResult>("/api/voice/tts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Navigation module (/navigate) — OSM fallback providers
  navConfig: (signal?: AbortSignal) => request<NavConfigResponse>("/api/navigate/config", { signal }),
  navSearch: (q: string, near?: { lat: number; lng: number } | null, signal?: AbortSignal) => {
    const sp = new URLSearchParams({ q });
    if (near) {
      sp.set("lat", String(near.lat));
      sp.set("lng", String(near.lng));
    }
    return request<NavSearchResponse>(`/api/navigate/search?${sp.toString()}`, { signal });
  },
  navReverse: (lat: number, lng: number, signal?: AbortSignal) =>
    request<NavReverseResponse>(`/api/navigate/reverse?lat=${lat}&lng=${lng}`, { signal }),
  navNearby: (
    lat: number,
    lng: number,
    category: string,
    radiusM = 1200,
    signal?: AbortSignal
  ) =>
    request<NavNearbyResponse>(
      `/api/navigate/nearby?lat=${lat}&lng=${lng}&category=${encodeURIComponent(category)}&radius_m=${radiusM}`,
      { signal }
    ),
  navReports: (lat: number, lng: number, radiusM = 3000, signal?: AbortSignal) =>
    request<NavReportsResponse>(`/api/navigate/reports?lat=${lat}&lng=${lng}&radius_m=${radiusM}`, {
      signal,
    }),
  navImagery: (lat: number, lng: number, radiusM = 150, signal?: AbortSignal) =>
    request<NavImageryResponse>(
      `/api/navigate/imagery?lat=${lat}&lng=${lng}&radius_m=${radiusM}`,
      { signal }
    ),
  navRoutes: (payload: {
    origin: NavPoint;
    destination: NavPoint;
    waypoints?: NavPoint[];
    mode: NavTravelMode;
    alternatives: number;
    profile: Record<string, unknown>;
    strategy?: NavRouteStrategy;
  }) =>
    request<NavRoutesResponse>("/api/navigate/routes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  navDigitalTwin: (
    lat: number,
    lng: number,
    mode: TwinMode,
    radiusM = 700,
    signal?: AbortSignal
  ) =>
    request<NavTwinResponse>(
      `/api/navigate/digital-twin?lat=${lat}&lng=${lng}&mode=${encodeURIComponent(mode)}&radius_m=${radiusM}`,
      { signal }
    ),
  navVoice: (text: string, language: string) =>
    request<NavVoiceResult>("/api/navigate/voice", {
      method: "POST",
      body: JSON.stringify({ text, language }),
    }),
};
