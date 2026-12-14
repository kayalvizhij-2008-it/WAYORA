export type VerificationState = "verified" | "community_reported" | "conflicting" | "stale" | "unknown";

export type DataProvenance =
  | "verified_inspection"
  | "openstreetmap"
  | "community_report"
  | "sample_corridor"
  | "simulated_twin";

export interface AccessibilityDNA {
  id: string;
  name: string;
  persona_label: string;
  mobility_mode: string;
  requires_step_free: boolean;
  max_slope_pct: number;
  min_path_width_cm: number;
  max_continuous_walk_m: number;
  rest_stop_interval_m: number;
  preferred_surface: string;
  crowd_sensitivity: number;
  noise_sensitivity: number;
  glare_sensitivity: number;
  needs_tactile_paving: boolean;
  needs_audio_guidance: boolean;
  needs_visual_alerts: boolean;
  simplified_language: boolean;
  preferred_language: string;
  communication_passport: {
    preferred_contact?: string;
    pace_note?: string;
    assistance_phrases?: string[];
    sensory_note?: string;
  };
  caregiver_permissions: {
    enabled?: boolean;
    caregiver_name?: string;
    can_view_live_route?: boolean;
    can_receive_barrier_alerts?: boolean;
    can_suggest_detours?: boolean;
  };
}

export interface CorridorInfo {
  id: string;
  name: string;
  subtitle: string;
  center: [number, number];
  zoom: number;
  default_origin_id: string;
  default_destination_id: string;
  provenance_note: string;
}

export interface InfrastructureNode {
  id: string;
  corridor: string;
  name: string;
  node_type: string;
  stage_type: string;
  lat: number;
  lng: number;
  status: string;
  verification_state: VerificationState;
  source: DataProvenance;
  confidence: number;
  last_verified: string | null;
  attributes: Record<string, any>;
}

export interface InfrastructureEdge {
  id: string;
  corridor: string;
  from_node: string;
  to_node: string;
  name: string;
  length_m: number;
  slope_pct: number | null;
  width_cm: number | null;
  surface: string | null;
  steps_count: number | null;
  has_ramp: boolean | null;
  has_tactile: boolean | null;
  noise_db: number | null;
  crowd_level: number | null;
  lighting_score: number | null;
  verification_state: VerificationState;
  source: DataProvenance;
  confidence: number;
  last_verified: string | null;
  attributes: Record<string, any>;
}

export interface BarrierReport {
  id: string;
  corridor: string;
  node_id: string | null;
  edge_id: string | null;
  title: string;
  category: string;
  description: string;
  lat: number;
  lng: number;
  is_temporary: boolean;
  severity: string;
  resolution_status: string;
  evidence_status: string;
  verification_count: number;
  anonymous: boolean;
  image_path: string | null;
  image_analysis: Record<string, any> | null;
  reported_at: string;
  expires_at: string | null;
  resolved_at: string | null;
}

export interface RouteSegmentSummary {
  edge_id: string;
  from_node: string;
  to_node: string;
  name: string;
  length_m: number;
  slope_pct: number | null;
  steps_count: number | null;
  has_ramp: boolean | null;
  surface: string | null;
  noise_db: number | null;
  crowd_level: number | null;
  verification_state: VerificationState;
  source: DataProvenance;
  confidence: number;
  compatibility: "compatible" | "caution" | "blocked" | "unknown";
  reasons: string[];
  coordinates: [number, number][];
  instruction: string;
}

export interface JourneyStageDependency {
  stage_index: number;
  stage_type: string;
  node_id: string;
  label: string;
  status: "usable" | "degraded" | "blocked" | "unknown";
  verification_state: VerificationState;
  source: DataProvenance;
  confidence: number;
  failure_impact: string;
  downstream_blocked_count: number;
  breaking_profiles: string[];
  lat: number;
  lng: number;
}

export interface RouteComparisonMetrics {
  accessibility_compatibility_pct: number;
  steps_count: number;
  ramp_segments: number;
  max_slope_pct: number;
  elevator_dependencies: number;
  walking_effort_score: number;
  rest_opportunities: number;
  transport_accessibility: string;
  evidence_freshness_label: string;
  unknown_infrastructure_pct: number;
  journey_completion_confidence_pct: number;
}

export interface RouteCandidate {
  id: string;
  strategy: string;
  title: string;
  is_recommended: boolean;
  is_usable: boolean;
  is_verified_accessible?: boolean;
  recommendation_reason: string;
  warnings: string[];
  total_distance_m: number;
  estimated_minutes: number;
  metrics: RouteComparisonMetrics;
  geometry: [number, number][];
  segments: RouteSegmentSummary[];
  dependency_chain: JourneyStageDependency[];
  provenance_summary: Record<string, number>;
  cross_ability_notes: {
    profile_id: string;
    profile_name: string;
    status: string;
    reason: string;
  }[];
}

export interface RecoveryPathOption {
  id: string;
  recovery_type: string;
  title: string;
  description: string;
  minimum_change: string;
  extra_distance_m: number;
  confidence: number;
  requires_explicit_user_approval: boolean;
  target_node_id?: string | null;
  coordinates?: [number, number] | null;
}

export interface ReverseAccessibilityPlan {
  journey_possible: boolean;
  blocking_stage: JourneyStageDependency | null;
  blocking_reasons: string[];
  minimum_fix_summary: string;
  recovery_options: RecoveryPathOption[];
  assistance_draft: {
    target_service: string;
    target_node_id: string;
    requires_explicit_user_approval: boolean;
    suggested_message: string;
  };
}

export interface RouteResponse {
  corridor: string;
  origin_label: string;
  destination_label: string;
  routes: RouteCandidate[];
  reverse_accessibility: ReverseAccessibilityPlan;
  active_barriers_count: number;
  external_osrm_used: boolean;
  osrm_route?: Record<string, any> | null;
  data_source_meta?: {
    server_timestamp?: string;
    recommended_poll_s?: number;
    osrm_cached?: boolean;
    osrm_endpoint?: string;
    overpass_endpoint?: string;
  };
  data_notice: string;
}

export interface UserLocationState {
  lat: number;
  lng: number;
  accuracyM: number;
  updatedAt: string;
}

export type GeoPermissionState = "idle" | "requesting" | "active" | "denied" | "unavailable";

export interface GeoPlaceResult {
  id: string;
  display_name: string;
  lat: number;
  lng: number;
  node_id: string | null;
  source: string;
  verification_state: string;
}

export interface RepairImpactEstimate {
  barrier_id: string;
  barrier_title: string;
  corridor: string;
  severity: string;
  resolution_status: string;
  priority_score: number;
  affected_routes_count: number;
  recovered_journeys_estimate: number;
  affected_profiles: string[];
  dependency_stages_unblocked: string[];
  redesign_suggestion: string;
}

export interface AuditLogEntry {
  id: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: string;
  payload: Record<string, any>;
  created_at: string;
}

export interface IndiaStateHub {
  id: string;
  name: string;
  lat: number;
  lng: number;
  hub_type: string;
  verification_state: VerificationState | string;
  corridor_id?: string | null;
  iso_code: string;
  state_name: string;
  provenance: string;
}

export interface IndiaStateSummary {
  iso_code: string;
  st_code: string;
  name: string;
  is_ut: boolean;
  admin_type: "State" | "Union Territory";
  capital: string;
  region: string;
  languages: string[];
  bbox: [number, number, number, number];
  centroid: [number, number];
  district_count: number;
  corridor_id?: string | null;
  verified_nodes_count: number;
  active_barriers_count: number;
  hub_count: number;
  hubs: IndiaStateHub[];
  boundary_source: string;
}

export interface IndiaStatesResponse {
  country: string;
  center: [number, number];
  zoom: number;
  states_count: number;
  ut_count: number;
  total_units: number;
  total_districts: number;
  total_hubs: number;
  last_updated: string;
  states: IndiaStateSummary[];
}

export interface IndiaStateDetail extends IndiaStateSummary {
  districts: string[];
  nodes: InfrastructureNode[];
  barriers: BarrierReport[];
  osm_live?: {
    provider: string;
    elements: Array<Record<string, any>>;
    external_used: boolean;
    notice?: string;
  } | null;
  last_updated: string;
  data_notice: string;
}

export interface IndiaSearchResult {
  id: string;
  kind: "state" | "hub" | "district" | "place";
  iso_code?: string;
  display_name: string;
  lat: number;
  lng: number;
  bbox?: [number, number, number, number];
  corridor_id?: string | null;
  source: string;
  verification_state: string;
}

export interface AccessibilityPreferences {
  // Vision
  high_contrast: boolean;
  font_scale: number;
  text_spacing: "normal" | "relaxed" | "wide";
  enhanced_focus: boolean;
  reduced_motion: boolean;
  screen_reader_announcements: boolean;
  // Hearing
  live_captions: boolean;
  caption_size: "sm" | "md" | "lg";
  visual_notifications: boolean;
  // Speech
  tts_enabled: boolean;
  text_only_mode: boolean;
  // Motor
  large_targets: boolean;
  simplified_interactions: boolean;
  keyboard_hints: boolean;
  // Cognitive
  simple_language_mode: boolean;
  distraction_reduced: boolean;
  guided_workflows: boolean;
  // Language
  preferred_language: string;
}

export interface AuthSession {
  authenticated: boolean;
  user_id?: string;
  role: string;
  name: string;
  email?: string | null;
  token?: string;
  expires_at?: string;
}

export interface VoiceLanguageInfo {
  code: string;
  label: string;
  native: string;
  bcp47: string;
  iso639_3: string;
}

export interface VoicePreset {
  voice_id: string;
  name: string;
  category?: string;
  languages?: string[];
}

export interface VoiceChatTurn {
  role: "user" | "assistant";
  text: string;
  language: string;
}

export interface VoiceTTSResult {
  elevenlabs_configured: boolean;
  mode: "elevenlabs_tts" | "browser_speech_fallback";
  voice_id?: string;
  model_id?: string;
  language?: string;
  bcp47: string;
  content_type?: string;
  audio_base64: string | null;
  error?: string;
}

export interface VoiceChatResponse {
  session_id: string;
  reply: string;
  language: string;
  language_label: string;
  bcp47: string;
  detected_language: string;
  suggested_actions: Array<{ label: string; route: string }>;
  context_used: {
    corridor: string;
    page: string;
    state?: string | null;
    barriers_count: number;
  };
  tts?: VoiceTTSResult | null;
  elevenlabs_configured: boolean;
  history_stored: boolean;
}


// ---------------------------------------------------------------------------
// Navigation module (/navigate) — real OSM/Nominatim/Overpass/OSRM responses
// ---------------------------------------------------------------------------

export type NavStyleId = "standard" | "satellite" | "terrain";
export type NavTravelMode = "walking" | "cycling" | "driving" | "transit";

export interface NavPoint {
  lat: number;
  lng: number;
  label: string;
}

export interface NavPlace {
  id: string;
  name: string;
  display_name: string;
  lat: number;
  lng: number;
  category: string;
  source: string;
  verification_state: string;
}

export interface NavSearchResponse {
  query: string;
  provider: string;
  results: NavPlace[];
  external_used?: boolean;
  notice?: string;
  attribution?: string;
}

export interface NavReverseResponse {
  lat: number;
  lng: number;
  display_name: string | null;
  name?: string;
  provider: string;
  address?: Record<string, string>;
  notice?: string;
}

export interface NavNearbyPlace {
  id: string;
  name: string;
  category: string;
  lat: number;
  lng: number;
  wheelchair: string;
  ramp: string;
  kerb: string;
  surface: string;
  incline: string;
  tactile_paving: string;
  source: string;
  verification_state: string;
}

export interface NavNearbyResponse {
  provider: string;
  category: string;
  places: NavNearbyPlace[];
  external_used: boolean;
  notice?: string;
  fetched_at?: string;
  attribution?: string;
}

export interface StreetImage {
  id: string;
  image_url: string | null;
  lat: number;
  lng: number;
  captured_at: string | null;
  is_pano: boolean;
  source: "mapillary";
  attribution: string;
  license_notice: string;
  analysis_status: "not_performed";
  detections: Array<{ label: string; confidence: number; verification_status: string }>;
}

export interface NavImageryResponse {
  provider: string;
  images: StreetImage[];
  external_used: boolean;
  notice?: string;
  attribution?: string;
}

export type NavAccessibilityClass =
  | "verified"
  | "partially_accessible"
  | "incomplete"
  | "known_barrier";

export interface NavAccessibility {
  classification: NavAccessibilityClass;
  label: string;
  score: number;
  reasons: string[];
  evidence_sources: Array<{ source: string; detail: string; count: number }>;
  missing_information: string[];
  reports_nearby: Array<{
    id: string;
    title: string;
    category: string;
    severity: string;
    lat: number;
    lng: number;
    distance_m: number;
  }>;
  community_verified: boolean;
  official_dataset: boolean;
}

export interface NavRouteStep {
  instruction: string;
  instruction_tamil?: string;
  instruction_hindi?: string;
  maneuver: string | null;
  modifier: string | null;
  name: string;
  distance_m: number;
  duration_s: number;
  location: [number, number] | null;
  geometry: [number, number][];
}

export interface NavRoute {
  id: string;
  title: string;
  summary?: string;
  distance_m: number;
  duration_s: number;
  geometry: [number, number][];
  steps: NavRouteStep[];
  mode: NavTravelMode;
  accessibility: NavAccessibility;
  accessibility_rank: number;
  is_recommended?: boolean;
  choice_reason?: string;
  strategy_scores?: Record<string, number>;
  traffic: { available: boolean; mode: string; reason: string; duration_in_traffic_s: number | null };
}

export interface NavRoutesResponse {
  provider: string;
  routes: NavRoute[];
  strategy?: NavRouteStrategy;
  strategy_reason?: string | null;
  strategies?: Array<{ id: NavRouteStrategy; label: string }>;
  external_used: boolean;
  notice?: string;
  cached?: boolean;
  attribution?: string;
  origin?: NavPoint;
  destination?: NavPoint;
  mode?: NavTravelMode;
  traffic?: { available: boolean; mode: string; reason: string };
  providers?: Record<string, unknown>;
  evidence_elements_considered?: number;
  evidence_timed_out?: boolean;
}

export type NavRouteStrategy = "balanced" | "most_accessible" | "safest" | "shortest";

// ---------------------------------------------------------------------------
// Digital Twin accessibility layers (/api/navigate/digital-twin)
// ---------------------------------------------------------------------------

export type TwinStatus = "verified_accessible" | "partial" | "barrier" | "unknown";
export type TwinMode = "wheelchair" | "vision" | "hearing" | "mobility" | "elderly";

export interface TwinFeature {
  id: string;
  name: string;
  category: string;
  kind: "point" | "line";
  lat: number;
  lng: number;
  coordinates: [number, number][] | null;
  status: TwinStatus;
  evidence: string[];
  source: string;
  verification_state: string;
  community: boolean;
  modes: string[];
  tags: Record<string, unknown>;
}

export interface NavTwinResponse {
  mode: TwinMode;
  mode_label: string;
  mode_description: string;
  center: { lat: number; lng: number };
  radius_m: number;
  provider: string;
  external_used: boolean;
  notice?: string | null;
  fetched_at: string;
  attribution: string;
  features: TwinFeature[];
  counts: Record<string, number>;
  evidence_coverage_pct: number;
  legend: Array<{ status: TwinStatus; label: string; color: string }>;
  modes: Array<{ id: TwinMode; label: string; description: string }>;
  data_notice: string;
}

export interface NavReportsResponse {
  provider: string;
  count: number;
  barriers: BarrierReport[];
  attribution: string;
}

export interface NavVoiceResult {
  intent: "stop_navigation" | "accessible_route" | "nearest_place" | "navigate_to" | "help";
  language: string;
  bcp47: string;
  reply: string;
  text: string;
  destination_query?: string;
  category?: string;
}

export interface NavConfigResponse {
  google_maps_configured: boolean;
  map_tiles: Array<{ id: string; label: string; provider: string }>;
  geocoding: string;
  places: string;
  routing: string;
  traffic: { available: boolean; reason: string };
  notice: string;
}
