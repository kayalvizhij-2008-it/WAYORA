"""Canonical Pydantic v2 models for WAYORA."""

from __future__ import annotations

from enum import Enum
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class VerificationState(str, Enum):
    VERIFIED = "verified"
    COMMUNITY_REPORTED = "community_reported"
    CONFLICTING = "conflicting"
    STALE = "stale"
    UNKNOWN = "unknown"


class DataProvenance(str, Enum):
    VERIFIED_INSPECTION = "verified_inspection"
    OPENSTREETMAP = "openstreetmap"
    COMMUNITY_REPORT = "community_report"
    SAMPLE_CORRIDOR = "sample_corridor"
    SIMULATED_TWIN = "simulated_twin"


class JourneyStageType(str, Enum):
    ORIGIN = "origin"
    SIDEWALK = "sidewalk"
    CROSSING = "crossing"
    TRANSIT_STOP = "transit_stop"
    BOARDING = "boarding"
    INTERCHANGE = "interchange"
    DESTINATION_ENTRANCE = "destination_entrance"
    ELEVATOR = "elevator"
    SERVICE = "service"


class AccessibilityDNA(BaseModel):
    id: str = "dna-custom"
    name: str = "Custom Accessibility Profile"
    persona_label: str = "Independent Navigator"
    mobility_mode: str = "power_wheelchair"  # power_wheelchair | manual_wheelchair | walker_cane | pedestrian | stroller
    requires_step_free: bool = True
    max_slope_pct: float = Field(default=5.0, ge=0.0, le=20.0)
    min_path_width_cm: int = Field(default=100, ge=50, le=250)
    max_continuous_walk_m: int = Field(default=250, ge=50, le=5000)
    rest_stop_interval_m: int = Field(default=200, ge=50, le=2000)
    preferred_surface: str = "smooth_paved"  # smooth_paved | paved_any | any
    crowd_sensitivity: int = Field(default=3, ge=1, le=5)
    noise_sensitivity: int = Field(default=3, ge=1, le=5)
    glare_sensitivity: int = Field(default=2, ge=1, le=5)
    needs_tactile_paving: bool = False
    needs_audio_guidance: bool = False
    needs_visual_alerts: bool = False
    simplified_language: bool = False
    preferred_language: str = "en"
    communication_passport: dict[str, Any] = Field(
        default_factory=lambda: {
            "preferred_contact": "calm_written_or_clear_speech",
            "pace_note": "Allow extra time at kerbs and boarding gates",
            "assistance_phrases": [
                "Please guide me to the step-free entrance.",
                "Could you confirm if the platform lift is working today?",
            ],
            "sensory_note": "Prefer quieter waiting areas away from PA speakers",
        }
    )
    caregiver_permissions: dict[str, Any] = Field(
        default_factory=lambda: {
            "enabled": False,
            "caregiver_name": "",
            "can_view_live_route": False,
            "can_receive_barrier_alerts": False,
            "can_suggest_detours": False,
        }
    )


class InfrastructureNode(BaseModel):
    id: str
    corridor: str
    name: str
    node_type: str  # entrance | elevator | ramp | crossing | transit_stop | rest_stop | service_desk | hub | stairs
    stage_type: JourneyStageType
    lat: float
    lng: float
    status: str = "operational"  # operational | degraded | out_of_service | closed | unknown
    verification_state: VerificationState = VerificationState.UNKNOWN
    source: DataProvenance = DataProvenance.SAMPLE_CORRIDOR
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    last_verified: Optional[str] = None
    attributes: dict[str, Any] = Field(default_factory=dict)


class InfrastructureEdge(BaseModel):
    id: str
    corridor: str
    from_node: str
    to_node: str
    name: str
    length_m: float
    slope_pct: Optional[float] = None
    width_cm: Optional[int] = None
    surface: Optional[str] = None
    steps_count: Optional[int] = None
    has_ramp: Optional[bool] = None
    has_tactile: Optional[bool] = None
    noise_db: Optional[float] = None
    crowd_level: Optional[int] = None  # 1-5
    lighting_score: Optional[int] = None  # 1-5
    verification_state: VerificationState = VerificationState.UNKNOWN
    source: DataProvenance = DataProvenance.SAMPLE_CORRIDOR
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    last_verified: Optional[str] = None
    attributes: dict[str, Any] = Field(default_factory=dict)


class BarrierReportCreate(BaseModel):
    corridor: str = "bengaluru-central"
    node_id: Optional[str] = None
    edge_id: Optional[str] = None
    title: str = Field(..., min_length=3, max_length=140)
    category: Literal[
        "broken_elevator",
        "blocked_footpath",
        "missing_curb_cut",
        "steep_temporary_ramp",
        "construction",
        "loud_crowd_hazard",
        "poor_lighting",
        "closed_entrance",
    ]
    description: str = Field(..., min_length=5, max_length=1200)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    is_temporary: bool = True
    severity: Literal["critical", "high", "medium", "low"] = "high"
    anonymous: bool = True
    image_path: Optional[str] = Field(default=None, max_length=300)
    image_analysis: Optional[dict[str, Any]] = None


class BarrierReport(BaseModel):
    id: str
    corridor: str
    node_id: Optional[str] = None
    edge_id: Optional[str] = None
    title: str
    category: str
    description: str
    lat: float
    lng: float
    is_temporary: bool
    severity: str
    resolution_status: str  # reported | verified | scheduled | in_repair | resolved | expired
    evidence_status: str  # community_submitted | photo_attached | authority_verified | disputed
    verification_count: int
    anonymous: bool
    image_path: Optional[str] = None
    image_analysis: Optional[dict[str, Any]] = None
    reported_at: str
    expires_at: Optional[str] = None
    resolved_at: Optional[str] = None


class BarrierStatusUpdate(BaseModel):
    resolution_status: str
    actor_role: str = "authority_engineer"
    note: str = ""


class RouteRequest(BaseModel):
    corridor: str = "bengaluru-central"
    origin_id: Optional[str] = None
    destination_id: Optional[str] = None
    origin_coords: Optional[tuple[float, float]] = None
    destination_coords: Optional[tuple[float, float]] = None
    origin_label: Optional[str] = None
    destination_label: Optional[str] = None
    profile: AccessibilityDNA = Field(default_factory=AccessibilityDNA)
    simulated_failures: list[dict[str, Any]] = Field(default_factory=list)


class RouteSegmentSummary(BaseModel):
    edge_id: str
    from_node: str
    to_node: str
    name: str
    length_m: float
    slope_pct: Optional[float]
    steps_count: Optional[int]
    has_ramp: Optional[bool]
    surface: Optional[str]
    noise_db: Optional[float]
    crowd_level: Optional[int]
    verification_state: VerificationState
    source: DataProvenance
    confidence: float
    compatibility: str  # compatible | caution | blocked | unknown
    reasons: list[str]
    coordinates: list[list[float]]  # [[lng, lat], ...]
    instruction: str


class JourneyStageDependency(BaseModel):
    stage_index: int
    stage_type: JourneyStageType
    node_id: str
    label: str
    status: str  # usable | degraded | blocked | unknown
    verification_state: VerificationState
    source: DataProvenance
    confidence: float
    failure_impact: str
    downstream_blocked_count: int
    breaking_profiles: list[str]
    lat: float
    lng: float


class RouteComparisonMetrics(BaseModel):
    accessibility_compatibility_pct: float
    steps_count: int
    ramp_segments: int
    max_slope_pct: float
    elevator_dependencies: int
    walking_effort_score: float  # 0-100 lower is easier
    rest_opportunities: int
    transport_accessibility: str
    evidence_freshness_label: str
    unknown_infrastructure_pct: float
    journey_completion_confidence_pct: float


class RouteCandidate(BaseModel):
    id: str
    strategy: str  # step_free | low_sensory | min_effort | baseline_shortest | osrm_baseline
    title: str
    is_recommended: bool
    is_usable: bool
    is_verified_accessible: bool = True
    recommendation_reason: str
    warnings: list[str]
    total_distance_m: float
    estimated_minutes: int
    metrics: RouteComparisonMetrics
    geometry: list[list[float]]  # [[lng, lat], ...]
    segments: list[RouteSegmentSummary]
    dependency_chain: list[JourneyStageDependency]
    provenance_summary: dict[str, int]
    cross_ability_notes: list[dict[str, Any]]


class RecoveryPathOption(BaseModel):
    id: str
    recovery_type: str  # alternative_entrance | alternative_interchange | ground_floor_service | nearby_facility | remote_service | user_approved_assistance
    title: str
    description: str
    minimum_change: str
    extra_distance_m: int
    confidence: float
    requires_explicit_user_approval: bool = False
    target_node_id: Optional[str] = None
    coordinates: Optional[list[float]] = None  # [lng, lat]


class ReverseAccessibilityPlan(BaseModel):
    journey_possible: bool
    blocking_stage: Optional[JourneyStageDependency] = None
    blocking_reasons: list[str]
    minimum_fix_summary: str
    recovery_options: list[RecoveryPathOption]
    assistance_draft: dict[str, Any]


class AssistanceApprovalRequest(BaseModel):
    corridor: str
    target_node_id: str
    service_name: str
    user_confirmed: bool
    message: str = Field(default="", max_length=2000)
    profile_id: str


class RouteResponse(BaseModel):
    corridor: str
    origin_label: str
    destination_label: str
    routes: list[RouteCandidate]
    reverse_accessibility: ReverseAccessibilityPlan
    active_barriers_count: int
    external_osrm_used: bool = False
    osrm_route: Optional[dict[str, Any]] = None
    data_source_meta: dict[str, Any] = Field(default_factory=dict)
    data_notice: str


class DigitalTwinScenario(BaseModel):
    corridor: str = "bengaluru-central"
    origin_id: Optional[str] = None
    destination_id: Optional[str] = None
    profile: AccessibilityDNA = Field(default_factory=AccessibilityDNA)
    overrides: list[dict[str, Any]] = Field(default_factory=list)


class RepairImpactEstimate(BaseModel):
    barrier_id: str
    barrier_title: str
    corridor: str
    severity: str
    resolution_status: str
    priority_score: float
    affected_routes_count: int
    recovered_journeys_estimate: int
    affected_profiles: list[str]
    dependency_stages_unblocked: list[str]
    redesign_suggestion: str


class AuthLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=4, max_length=128)


class AuthRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=6, max_length=128)
    preferred_language: str = "en"


class AccessibilityPreferencesModel(BaseModel):
    # Vision
    high_contrast: bool = False
    font_scale: float = Field(default=1.0, ge=0.85, le=1.5)
    text_spacing: Literal["normal", "relaxed", "wide"] = "normal"
    enhanced_focus: bool = False
    reduced_motion: bool = False
    screen_reader_announcements: bool = True
    # Hearing
    live_captions: bool = True
    caption_size: Literal["sm", "md", "lg"] = "md"
    visual_notifications: bool = True
    # Speech
    tts_enabled: bool = True
    text_only_mode: bool = False
    # Motor
    large_targets: bool = False
    simplified_interactions: bool = False
    keyboard_hints: bool = False
    # Cognitive
    simple_language_mode: bool = False
    distraction_reduced: bool = False
    guided_workflows: bool = True
    # Language
    preferred_language: str = "en"


class VoiceChatRequest(BaseModel):
    session_id: str = Field(default="default-session", min_length=1, max_length=96)
    message: str = Field(..., min_length=1, max_length=2000)
    preferred_language: str = "auto"  # "auto" or ISO-639-1 like "ta", "hi", "en", "kn", "te", "ml", "bn", "mr", "gu", "es"
    voice_id: Optional[str] = None
    speak_response: bool = False
    recording_consent: bool = False
    store_history: bool = True
    context: dict[str, Any] = Field(default_factory=dict)


class VoiceTTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    language: str = "en"
    voice_id: Optional[str] = None
    model_id: Optional[str] = None


class NavPoint(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    label: Optional[str] = None


class NavAccessibilityProfile(BaseModel):
    profile_id: Optional[str] = None
    requires_step_free: bool = False
    avoid_stairs: bool = False
    max_slope_pct: Optional[float] = None
    min_path_width_cm: Optional[float] = None
    needs_rest_stops: bool = False
    reduced_sensory: bool = False
    preferred_language: str = "en"


class NavRouteRequest(BaseModel):
    origin: NavPoint
    destination: NavPoint
    waypoints: list[NavPoint] = Field(default_factory=list, max_length=8)
    mode: Literal["walking", "cycling", "driving", "transit"] = "walking"
    alternatives: int = Field(default=3, ge=1, le=3)
    profile: NavAccessibilityProfile = Field(default_factory=NavAccessibilityProfile)
    strategy: Literal["balanced", "most_accessible", "safest", "shortest"] = "balanced"


class NavVoiceRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=600)
    language: str = "auto"
