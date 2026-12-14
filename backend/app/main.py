"""WAYORA — Spatial Journey Intelligence FastAPI Application."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

import httpx
from fastapi import Body, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import (
    add_audit_log,
    authenticate_user,
    clear_voice_session,
    create_barrier,
    get_accessibility_preferences,
    get_session_by_token,
    get_voice_session,
    init_db,
    list_audit_logs,
    list_barriers,
    list_edges,
    list_nodes,
    list_profiles,
    register_user,
    revoke_session,
    save_accessibility_preferences,
    save_profile,
    verify_infrastructure_node,
    verify_or_update_barrier,
)
from .models import (
    AccessibilityDNA,
    AccessibilityPreferencesModel,
    AssistanceApprovalRequest,
    AuthLoginRequest,
    AuthRegisterRequest,
    BarrierReportCreate,
    BarrierStatusUpdate,
    DigitalTwinScenario,
    RouteCandidate,
    RouteComparisonMetrics,
    RouteRequest,
    RouteResponse,
    RouteSegmentSummary,
    VerificationState,
    DataProvenance,
    NavRouteRequest,
    NavVoiceRequest,
    VoiceChatRequest,
    VoiceTTSRequest,
)
from .services.authority_engine import compute_authority_intelligence
from .services.digital_twin import TWIN_MODES, fetch_area_twin
from .services.communication_engine import build_communication_pack
from .services.geo_clients import fetch_osrm_foot_route, fetch_overpass_accessibility, search_places
from .services.graph_engine import compute_routes
from .services.image_inspector import InvalidImageError, save_and_inspect_barrier_image
from .services.india_geo import get_india_state_detail, list_all_india_states, search_india_locations
from .services.navigation import (
    compute_navigation_routes,
    nearby_street_imagery,
    nearby_places,
    nearby_reports,
    parse_navigation_voice,
    reverse_geocode,
    search_places_nav,
)
from .services.security import extract_client_key, rate_limiter
from .services.voice_assistant import (
    SUPPORTED_LANGUAGES,
    handle_voice_chat,
    list_elevenlabs_voices,
    synthesize_speech_elevenlabs,
    transcribe_audio_elevenlabs,
)

init_db()

# Valid state vocabularies — free-form strings are rejected before they can
# poison route computation or the authority audit trail.
VALID_NODE_STATUS = {"operational", "degraded", "out_of_service", "unknown"}
VALID_VERIFICATION_STATES = {"verified", "community_reported", "conflicting", "stale", "unknown"}
VALID_ACTOR_ROLES = {
    "field_inspector",
    "authority_engineer",
    "community_verifier",
    "route_planner",
    "system_admin",
    "user_profile",
}

app = FastAPI(title=settings.app_name, version=settings.app_version)

app.add_middleware(
    CORSMiddleware,
    # Explicit allow-list only — never combined with a wildcard (which would
    # defeat the list and allow any origin to call the API with credentials).
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

CORRIDORS = [
    {
        "id": "bengaluru-central",
        "name": "Bengaluru Civic & Metro Corridor",
        "subtitle": "Cubbon Park Metro · Kasturba · MG Road · Civic Health Atrium",
        "state_iso": "IN-KA",
        "center": [77.5998, 12.9766],
        "zoom": 15.1,
        "default_origin_id": "blr-cubbon-metro",
        "default_destination_id": "blr-atrium-service",
        "provenance_note": "Curated real-coordinate corridor with verified inspections, active barriers, and unmapped OSM test segment.",
    },
    {
        "id": "chennai-central",
        "name": "Chennai Central & MMC Step-Free Corridor",
        "subtitle": "Chennai Central Metro Lift · EVR Periyar Salai · Ripon Garden · MMC Desk",
        "state_iso": "IN-TN",
        "center": [80.2752, 13.0812],
        "zoom": 15.2,
        "default_origin_id": "chn-central-metro",
        "default_destination_id": "chn-civic-desk",
        "provenance_note": "Curated Chennai Metro & Ripon promenade corridor with Wall Tax unverified test bypass.",
    },
    {
        "id": "delhi-rajiv-chowk",
        "name": "New Delhi Rajiv Chowk & Janpath Corridor",
        "subtitle": "Rajiv Chowk Lift Gate-6 · Central Park Canopy · Janpath Civic Hub",
        "state_iso": "IN-DL",
        "center": [77.2189, 28.6311],
        "zoom": 15.2,
        "default_origin_id": "del-rajiv-lift",
        "default_destination_id": "del-civic-service",
        "provenance_note": "Curated Delhi NCR step-free & low-sensory commuter corridor modeling acoustic bypass.",
    },
    {
        "id": "mumbai-csmt",
        "name": "Mumbai CSMT & Horniman Inclusive Spine",
        "subtitle": "CSMT Aqua Line Lift · DN Road Arcade · Azad Maidan · Horniman Circle",
        "state_iso": "IN-MH",
        "center": [72.8342, 18.9355],
        "zoom": 15.1,
        "default_origin_id": "bom-csmt-metro",
        "default_destination_id": "bom-civic-desk",
        "provenance_note": "Curated South Mumbai multimodal corridor linking Aqua Line lifts with step-free heritage arcade.",
    },
    {
        "id": "london-bloomsbury",
        "name": "London Bloomsbury & King's Cross",
        "subtitle": "King's Cross Step-Free · British Library · Russell Sq · Bloomsbury Archive",
        "state_iso": None,
        "center": [-0.1262, 51.5266],
        "zoom": 15.0,
        "default_origin_id": "lon-kx-metro",
        "default_destination_id": "lon-archive-service",
        "provenance_note": "Curated real-coordinate corridor modeling transit lift outage and courtyard ramp recovery.",
    },
]


@app.get("/health")
@app.get("/api/supabase/status")
def supabase_status() -> dict[str, Any]:
    """Tell the client whether the cloud store is set up and answering.

    Only booleans and status text leave this endpoint. Keys never do.
    """
    url = settings.supabase_url.strip().rstrip("/")
    key = settings.supabase_service_role_key.strip()
    if not url or not key:
        return {
            "configured": False,
            "reachable": False,
            "detail": "Supabase values are not set on this server.",
        }
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    try:
        res = httpx.get(
            f"{url}/rest/v1/barriers",
            params={"select": "id", "limit": 1},
            headers={**headers, "Prefer": "count=exact"},
            timeout=10.0,
        )
    except httpx.HTTPError:
        return {
            "configured": True,
            "reachable": False,
            "detail": "The Supabase project did not answer. Check the project URL and network.",
        }
    if res.status_code >= 400:
        return {
            "configured": True,
            "reachable": False,
            "detail": f"Supabase answered with HTTP {res.status_code}. Run backend/schema_supabase.sql.",
        }
    count_text = (res.headers.get("content-range") or "").split("/")[-1]
    rows = int(count_text) if count_text.isdigit() else len(res.json() or [])
    return {
        "configured": True,
        "reachable": True,
        "barriers_in_cloud": rows,
        "detail": "Cloud store is connected.",
    }


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "wayora-api",
        "version": settings.app_version,
        "recommended_poll_s": settings.barrier_poll_default_s,
        "elevenlabs_configured": bool(settings.elevenlabs_api_key.strip()),
        "supabase_configured": bool(
            settings.supabase_url.strip() and settings.supabase_service_role_key.strip()
        ),
        "endpoints": {
            "nominatim": settings.nominatim_url,
            "overpass": settings.overpass_url,
            "osrm": settings.osrm_url,
        },
    }


@app.get("/api/corridors")
def get_corridors() -> list[dict[str, Any]]:
    return CORRIDORS


@app.get("/api/profiles")
def get_profiles() -> list[dict[str, Any]]:
    return list_profiles()


@app.post("/api/profiles")
def upsert_profile(profile: AccessibilityDNA) -> dict[str, Any]:
    saved = save_profile(profile.model_dump())
    add_audit_log(
        actor_role="user_profile",
        action="profile_saved",
        target_type="accessibility_dna",
        target_id=saved["id"],
        summary=f"Saved Accessibility DNA profile '{saved['name']}' (step_free={saved['requires_step_free']}, max_slope={saved['max_slope_pct']}%).",
        payload={"mobility_mode": saved["mobility_mode"]},
    )
    return saved


@app.get("/api/infrastructure")
def get_infrastructure(
    corridor: Optional[str] = Query(default=None),
    node_type: Optional[str] = Query(default=None),
    verification_state: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    nodes = list_nodes(corridor)
    edges = list_edges(corridor)
    barriers = list_barriers(corridor, include_resolved=True)

    if node_type and node_type != "all":
        nodes = [n for n in nodes if n["node_type"] == node_type]
    if verification_state and verification_state != "all":
        nodes = [n for n in nodes if n["verification_state"] == verification_state]
        edges = [e for e in edges if e["verification_state"] == verification_state]
    if q:
        ql = q.lower()
        nodes = [n for n in nodes if ql in n["name"].lower() or ql in n["node_type"].lower()]
        edges = [e for e in edges if ql in e["name"].lower()]

    return {
        "corridor": corridor or "all",
        "nodes": nodes,
        "edges": edges,
        "barriers": barriers,
    }


@app.post("/api/infrastructure/{node_id}/verify")
def verify_node(
    node_id: str,
    status: str = Body(default="operational"),
    verification_state: str = Body(default="verified"),
    actor_role: str = Body(default="field_inspector"),
) -> dict[str, Any]:
    if status not in VALID_NODE_STATUS:
        raise HTTPException(status_code=422, detail=f"Invalid status; expected one of {sorted(VALID_NODE_STATUS)}")
    if verification_state not in VALID_VERIFICATION_STATES:
        raise HTTPException(
            status_code=422,
            detail=f"Invalid verification_state; expected one of {sorted(VALID_VERIFICATION_STATES)}",
        )
    if actor_role not in VALID_ACTOR_ROLES:
        raise HTTPException(status_code=422, detail=f"Invalid actor_role; expected one of {sorted(VALID_ACTOR_ROLES)}")
    updated = verify_infrastructure_node(node_id, status=status, verification_state=verification_state, actor_role=actor_role)
    if not updated:
        raise HTTPException(status_code=404, detail="Infrastructure node not found")
    return updated


@app.get("/api/barriers")
def get_barriers(corridor: Optional[str] = Query(default=None), include_resolved: bool = True) -> list[dict[str, Any]]:
    return list_barriers(corridor, include_resolved=include_resolved)


@app.get("/api/barriers/feed")
def get_barriers_feed(corridor: Optional[str] = Query(default=None)) -> dict[str, Any]:
    all_items = list_barriers(corridor, include_resolved=True)
    active = [b for b in all_items if b["resolution_status"] not in ("resolved", "expired")]
    resolved = [b for b in all_items if b["resolution_status"] == "resolved"]
    expired = [b for b in all_items if b["resolution_status"] == "expired"]
    return {
        "corridor": corridor or "all",
        "server_timestamp": datetime.now(timezone.utc).isoformat(),
        "recommended_poll_s": settings.barrier_poll_default_s,
        "active_count": len(active),
        "resolved_count": len(resolved),
        "expired_count": len(expired),
        "barriers": all_items,
    }


@app.post("/api/barriers")
def post_barrier(report: BarrierReportCreate) -> dict[str, Any]:
    return create_barrier(report.model_dump())


@app.post("/api/barriers/upload-image")
async def upload_barrier_image(
    file: UploadFile = File(...),
    category: str = Form(default="blocked_footpath"),
) -> dict[str, Any]:
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty file uploaded")
    if len(data) > 6 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds 6MB limit")
    try:
        return save_and_inspect_barrier_image(file.filename or "evidence.png", data, category)
    except InvalidImageError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/barriers/{barrier_id}/verify")
def verify_barrier_action(
    barrier_id: str,
    action: str = Body(default="confirm", embed=True),
) -> dict[str, Any]:
    if action not in ("confirm", "resolve", "dispute"):
        raise HTTPException(status_code=400, detail="Action must be confirm, resolve, or dispute")
    updated = verify_or_update_barrier(barrier_id, action=action)
    if not updated:
        raise HTTPException(status_code=404, detail="Barrier report not found")
    return updated


@app.patch("/api/barriers/{barrier_id}/status")
def update_barrier_status(barrier_id: str, update: BarrierStatusUpdate) -> dict[str, Any]:
    allowed = {"reported", "verified", "scheduled", "in_repair", "resolved", "expired"}
    if update.resolution_status not in allowed:
        raise HTTPException(status_code=400, detail=f"Invalid resolution_status; expected one of {sorted(allowed)}")
    updated = verify_or_update_barrier(
        barrier_id,
        action="status_change",
        resolution_status=update.resolution_status,
        actor_role=update.actor_role,
        note=update.note,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Barrier report not found")
    return updated


@app.post("/api/routes/compute", response_model=RouteResponse)
async def compute_routes_endpoint(req: RouteRequest) -> RouteResponse:
    nodes = list_nodes(req.corridor)
    edges = list_edges(req.corridor)
    barriers = list_barriers(req.corridor, include_resolved=False)
    ref_profiles = [AccessibilityDNA(**p) for p in list_profiles()]

    if not nodes:
        raise HTTPException(status_code=404, detail=f"Corridor '{req.corridor}' not found")

    try:
        routes, reverse_plan, node_map, _, active_barriers = compute_routes(
            corridor=req.corridor,
            origin_id=req.origin_id,
            destination_id=req.destination_id,
            nodes=nodes,
            edges=edges,
            barriers=barriers,
            profile=req.profile,
            reference_profiles=ref_profiles,
            simulated_failures=req.simulated_failures,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    origin_node = node_map.get(req.origin_id or nodes[0]["id"], nodes[0])
    dest_node = node_map.get(req.destination_id or nodes[-1]["id"], nodes[-1])

    o_lat, o_lng = req.origin_coords if req.origin_coords else (origin_node["lat"], origin_node["lng"])
    d_lat, d_lng = req.destination_coords if req.destination_coords else (dest_node["lat"], dest_node["lng"])

    osrm_res = await fetch_osrm_foot_route(o_lat, o_lng, d_lat, d_lng)
    external_osrm_used = bool(osrm_res.get("external_used"))

    if external_osrm_used and osrm_res.get("geometry") and len(osrm_res["geometry"]) >= 2:
        osrm_dist = float(osrm_res.get("distance_m") or 0.0)
        osrm_mins = max(2, int(round(float(osrm_res.get("duration_s") or 120) / 60.0)))
        routes.append(
            RouteCandidate(
                id="route-osrm_baseline",
                strategy="osrm_baseline",
                title="OSRM Road-Network Route (Calculated · Unverified)",
                is_recommended=False,
                is_usable=False,
                is_verified_accessible=False,
                recommendation_reason=(
                    "Calculated via OpenStreetMap OSRM pedestrian graph. Kerb heights, step counts, "
                    "ramps, and elevator outages are unverified and marked UNKNOWN."
                ),
                warnings=[osrm_res.get("uncertainty_notice", "OSRM geometry is unverified for accessibility.")],
                total_distance_m=round(osrm_dist, 1),
                estimated_minutes=osrm_mins,
                metrics=RouteComparisonMetrics(
                    accessibility_compatibility_pct=0.0,
                    steps_count=0,
                    ramp_segments=0,
                    max_slope_pct=0.0,
                    elevator_dependencies=0,
                    walking_effort_score=round(min(100.0, osrm_dist / 22.0), 1),
                    rest_opportunities=0,
                    transport_accessibility="Unverified road-network path",
                    evidence_freshness_label="Calculated live via OSRM",
                    unknown_infrastructure_pct=100.0,
                    journey_completion_confidence_pct=18.0,
                ),
                geometry=osrm_res["geometry"],
                segments=[
                    RouteSegmentSummary(
                        edge_id="osrm-road-network",
                        from_node=origin_node["id"],
                        to_node=dest_node["id"],
                        name="OSRM Pedestrian Street Geometry",
                        length_m=osrm_dist,
                        slope_pct=None,
                        steps_count=None,
                        has_ramp=None,
                        surface=None,
                        noise_db=None,
                        crowd_level=None,
                        verification_state=VerificationState.UNKNOWN,
                        source=DataProvenance.OPENSTREETMAP,
                        confidence=0.2,
                        compatibility="unknown",
                        reasons=["Calculated from OSM street geometry; physical accessibility attributes unknown."],
                        coordinates=osrm_res["geometry"],
                        instruction=osrm_res.get("uncertainty_notice", "Check crossings and entrances ahead."),
                    )
                ],
                dependency_chain=[],
                provenance_summary={"openstreetmap": 1},
                cross_ability_notes=[],
            )
        )

    return RouteResponse(
        corridor=req.corridor,
        origin_label=req.origin_label or origin_node["name"],
        destination_label=req.destination_label or dest_node["name"],
        routes=routes,
        reverse_accessibility=reverse_plan,
        active_barriers_count=len(active_barriers),
        external_osrm_used=external_osrm_used,
        osrm_route=osrm_res if external_osrm_used else None,
        data_source_meta={
            "server_timestamp": datetime.now(timezone.utc).isoformat(),
            "recommended_poll_s": settings.barrier_poll_default_s,
            "osrm_cached": bool(osrm_res.get("cached", False)),
            "osrm_endpoint": settings.osrm_url,
            "overpass_endpoint": settings.overpass_url,
        },
        data_notice=(
            "Verified inspections, community reports, OSRM road-network baselines, and OpenStreetMap tags are explicitly distinguished. "
            "Missing infrastructure data is always flagged UNKNOWN, never assumed accessible."
        ),
    )


@app.post("/api/reverse/request-assistance")
def request_assistance(payload: AssistanceApprovalRequest) -> dict[str, Any]:
    if not payload.user_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Explicit user approval is required. WAYORA never contacts services automatically.",
        )
    entry = add_audit_log(
        actor_role="user_approved_assistance",
        action="assistance_dispatched",
        target_type="service_desk",
        target_id=payload.target_node_id,
        summary=f"User explicitly approved assistance request to {payload.service_name}.",
        payload={
            "corridor": payload.corridor,
            "profile_id": payload.profile_id,
            "message": payload.message,
        },
    )
    return {
        "status": "approved_and_logged",
        "audit_id": entry["id"],
        "message": f"Assistance coordination recorded for {payload.service_name} with your explicit approval.",
    }


@app.post("/api/twin/simulate")
def simulate_digital_twin(scenario: DigitalTwinScenario) -> dict[str, Any]:
    nodes = list_nodes(scenario.corridor)
    edges = list_edges(scenario.corridor)
    barriers = list_barriers(scenario.corridor, include_resolved=False)
    ref_profiles = [AccessibilityDNA(**p) for p in list_profiles()]

    if not nodes:
        raise HTTPException(status_code=404, detail=f"Corridor '{scenario.corridor}' not found")

    try:
        base_routes, base_reverse, _, _, _ = compute_routes(
            corridor=scenario.corridor,
            origin_id=scenario.origin_id,
            destination_id=scenario.destination_id,
            nodes=nodes,
            edges=edges,
            barriers=barriers,
            profile=scenario.profile,
            reference_profiles=ref_profiles,
            simulated_failures=[],
        )

        sim_routes, sim_reverse, sim_node_map, sim_edge_map, _ = compute_routes(
            corridor=scenario.corridor,
            origin_id=scenario.origin_id,
            destination_id=scenario.destination_id,
            nodes=nodes,
            edges=edges,
            barriers=barriers,
            profile=scenario.profile,
            reference_profiles=ref_profiles,
            simulated_failures=scenario.overrides,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    base_usable = [r for r in base_routes if r.is_usable]
    sim_usable = [r for r in sim_routes if r.is_usable]

    return {
        "is_simulated": True,
        "simulation_banner": "SIMULATED DIGITAL TWIN CONDITION — Not live field telemetry",
        "corridor": scenario.corridor,
        "overrides_applied": scenario.overrides,
        "baseline": {
            "usable_routes_count": len(base_usable),
            "best_confidence_pct": base_usable[0].metrics.journey_completion_confidence_pct if base_usable else 0,
            "routes": [r.model_dump() for r in base_routes],
        },
        "simulated": {
            "usable_routes_count": len(sim_usable),
            "best_confidence_pct": sim_usable[0].metrics.journey_completion_confidence_pct if sim_usable else 0,
            "routes": [r.model_dump() for r in sim_routes],
            "reverse_accessibility": sim_reverse.model_dump(),
        },
        "delta": {
            "usable_route_change": len(sim_usable) - len(base_usable),
            "impact_summary": (
                f"Simulated changes reduced usable paths by {len(base_usable) - len(sim_usable)}."
                if len(sim_usable) < len(base_usable)
                else (
                    f"Simulated repair restored {len(sim_usable) - len(base_usable)} accessible path(s)."
                    if len(sim_usable) > len(base_usable)
                    else "Primary accessibility outcome unchanged, check confidence delta."
                )
            ),
        },
        "simulated_nodes": [n for n in sim_node_map.values() if n["corridor"] == scenario.corridor],
        "simulated_edges": [e for e in sim_edge_map.values() if e["corridor"] == scenario.corridor],
    }


@app.get("/api/authority/summary")
def authority_summary(corridor: str = Query(default="bengaluru-central")) -> dict[str, Any]:
    nodes = list_nodes()
    edges = list_edges()
    barriers = list_barriers()
    if not any(n["corridor"] == corridor for n in nodes):
        raise HTTPException(status_code=404, detail=f"Corridor '{corridor}' not found")
    profiles = [AccessibilityDNA(**p) for p in list_profiles()]
    data = compute_authority_intelligence(corridor, nodes, edges, barriers, profiles)
    data["audit_logs"] = list_audit_logs(25)
    return data


@app.get("/api/authority/audit-logs")
def authority_audit_logs(limit: int = Query(default=40, ge=1, le=200)) -> list[dict[str, Any]]:
    return list_audit_logs(limit)


@app.get("/api/geo/search")
async def geo_search(q: str = Query(default=""), corridor: str = Query(default="bengaluru-central")) -> dict[str, Any]:
    return await search_places(q, corridor)


@app.get("/api/geo/overpass")
async def geo_overpass(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lng: float = Query(..., ge=-180.0, le=180.0),
    radius_m: int = Query(default=450, ge=50, le=1500),
) -> dict[str, Any]:
    return await fetch_overpass_accessibility(lat, lng, radius_m)


@app.get("/api/geo/osrm")
async def geo_osrm(
    orig_lat: float = Query(..., ge=-90.0, le=90.0),
    orig_lng: float = Query(..., ge=-180.0, le=180.0),
    dest_lat: float = Query(..., ge=-90.0, le=90.0),
    dest_lng: float = Query(..., ge=-180.0, le=180.0),
) -> dict[str, Any]:
    return await fetch_osrm_foot_route(orig_lat, orig_lng, dest_lat, dest_lng)


@app.post("/api/communication/pack")
def communication_pack(
    segments: list[dict[str, Any]] = Body(..., max_length=200),
    language: str = Body(default="en"),
    simplified: bool = Body(default=True),
) -> dict[str, Any]:
    return build_communication_pack(segments, language=language, simplified=simplified)


# ---------------------------------------------------------------------------
# Auth & Secure Session Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/auth/me")
def auth_me(request: Request) -> dict[str, Any]:
    token = request.headers.get("Authorization") or request.headers.get("X-Wayora-Session")
    sess = get_session_by_token(token)
    if not sess:
        return {
            "authenticated": False,
            "role": "traveler",
            "name": "Guest Navigator",
            "email": None,
        }
    return {
        "authenticated": True,
        "user_id": sess["user_id"],
        "role": sess["role"],
        "name": sess["name"],
        "email": sess["email"],
        "expires_at": sess["expires_at"],
    }


@app.post("/api/auth/login")
def auth_login(payload: AuthLoginRequest, request: Request) -> dict[str, Any]:
    rate_limiter.check(extract_client_key(request, "auth"), limit=settings.write_rate_limit_per_min)
    sess = authenticate_user(payload.email, payload.password)
    if not sess:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    add_audit_log(
        actor_role=sess["role"],
        action="session_login",
        target_type="user",
        target_id=sess["user_id"],
        summary=f"Authenticated session opened for {sess['name']} ({sess['role']}).",
        payload={"email": sess["email"]},
    )
    return sess


@app.post("/api/auth/register")
def auth_register(payload: AuthRegisterRequest, request: Request) -> dict[str, Any]:
    rate_limiter.check(extract_client_key(request, "auth"), limit=settings.write_rate_limit_per_min)
    try:
        sess = register_user(payload.name, payload.email, payload.password, payload.preferred_language)
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return sess


@app.post("/api/auth/logout")
def auth_logout(request: Request) -> dict[str, Any]:
    token = request.headers.get("Authorization") or request.headers.get("X-Wayora-Session")
    revoke_session(token)
    return {"status": "logged_out"}


# ---------------------------------------------------------------------------
# Dedicated Accessibility Center Preferences Persistence
# ---------------------------------------------------------------------------


@app.get("/api/accessibility/preferences")
def get_accessibility_prefs(pref_id: str = Query(default="default")) -> dict[str, Any]:
    saved = get_accessibility_preferences(pref_id)
    if saved:
        return saved
    return {
        "id": pref_id,
        "preferences": AccessibilityPreferencesModel().model_dump(),
        "updated_at": None,
    }


@app.put("/api/accessibility/preferences")
def update_accessibility_prefs(
    prefs: AccessibilityPreferencesModel,
    pref_id: str = Query(default="default"),
) -> dict[str, Any]:
    return save_accessibility_preferences(prefs.model_dump(), pref_id=pref_id)


# ---------------------------------------------------------------------------
# Full India Geographic Map & All 36 States / Union Territories Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/india/states")
def india_states_summary() -> dict[str, Any]:
    return list_all_india_states()


@app.get("/api/india/states/{state_key}")
async def india_state_detail(
    state_key: str,
    live_osm: bool = Query(default=False),
) -> dict[str, Any]:
    detail = await get_india_state_detail(state_key, fetch_live_osm=live_osm)
    if not detail:
        raise HTTPException(status_code=404, detail=f"Indian State or Union Territory '{state_key}' not found")
    return detail


@app.get("/api/india/search")
async def india_search(q: str = Query(default="")) -> dict[str, Any]:
    return await search_india_locations(q)


# ---------------------------------------------------------------------------
# ElevenLabs Multilingual Voice Assistant Endpoints (Rate-Limited, Consent-Gated)
# ---------------------------------------------------------------------------


@app.get("/api/voice/config")
async def voice_config() -> dict[str, Any]:
    voices_payload = await list_elevenlabs_voices()
    return {
        **voices_payload,
        "supported_languages": [
            {"code": k, **v} for k, v in SUPPORTED_LANGUAGES.items()
        ],
    }


@app.get("/api/voice/voices")
async def voice_list() -> dict[str, Any]:
    return await list_elevenlabs_voices()


@app.get("/api/voice/session/{session_id}")
def voice_get_session(session_id: str) -> dict[str, Any]:
    return get_voice_session(session_id)


@app.delete("/api/voice/session/{session_id}")
def voice_delete_session(session_id: str) -> dict[str, Any]:
    clear_voice_session(session_id)
    return {"status": "cleared", "session_id": session_id}


@app.post("/api/voice/chat")
async def voice_chat(payload: VoiceChatRequest, request: Request) -> dict[str, Any]:
    rate_limiter.check(extract_client_key(request, "voice"), limit=settings.voice_rate_limit_per_min)
    return await handle_voice_chat(
        session_id=payload.session_id,
        message=payload.message,
        preferred_language=payload.preferred_language,
        voice_id=payload.voice_id,
        speak_response=payload.speak_response,
        recording_consent=payload.recording_consent,
        store_history=payload.store_history,
        context=payload.context,
    )


@app.post("/api/voice/stt")
async def voice_stt(
    request: Request,
    file: UploadFile = File(...),
    language_hint: str = Form(default="auto"),
    recording_consent: bool = Form(default=False),
) -> dict[str, Any]:
    rate_limiter.check(extract_client_key(request, "voice"), limit=settings.voice_rate_limit_per_min)
    if not recording_consent:
        raise HTTPException(
            status_code=403,
            detail="Explicit recording consent is required before uploading microphone audio.",
        )
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio payload uploaded")
    if len(audio_bytes) > 12 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Audio exceeds 12MB safety limit")

    # Forward bytes in-memory to ElevenLabs Scribe STT without writing to disk
    try:
        return await transcribe_audio_elevenlabs(
            audio_bytes=audio_bytes,
            filename=file.filename or "audio.webm",
            content_type=file.content_type or "audio/webm",
            language_hint=language_hint,
        )
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"ElevenLabs Speech-to-Text returned HTTP {exc.response.status_code}",
        ) from exc


@app.post("/api/voice/tts")
async def voice_tts(payload: VoiceTTSRequest, request: Request) -> dict[str, Any]:
    rate_limiter.check(extract_client_key(request, "voice"), limit=settings.voice_rate_limit_per_min)
    return await synthesize_speech_elevenlabs(
        text=payload.text,
        voice_id=payload.voice_id,
        model_id=payload.model_id,
        language=payload.language,
    )


# ---------------------------------------------------------------------------
# WAYORA Navigation — Google Maps-class accessibility-first routing
# Real OpenStreetMap data; Google Maps Platform is optional and labelled.
# ---------------------------------------------------------------------------


@app.get("/api/navigate/config")
def navigate_config() -> dict[str, Any]:
    return {
        "google_maps_configured": bool(settings.google_maps_api_key.strip()),
        "map_tiles": [
            {"id": "standard", "label": "Standard", "provider": "OpenStreetMap"},
            {"id": "satellite", "label": "Satellite", "provider": "Esri World Imagery"},
            {"id": "terrain", "label": "Terrain", "provider": "OpenTopoMap"},
        ],
        "geocoding": "OpenStreetMap Nominatim",
        "places": "OpenStreetMap Overpass",
        "routing": "OSRM public demo server",
        "traffic": {
            "available": False,
            "reason": "Live traffic requires Google Routes API. No key is configured.",
        },
        "notice": (
            "Google Maps Platform is configured server-side."
            if settings.google_maps_api_key.strip()
            else "Development fallback active: OpenStreetMap tiles, Nominatim search, Overpass places and OSRM routes. Google Maps Platform key is not configured."
        ),
    }


@app.get("/api/navigate/search")
async def navigate_search(
    q: str = Query(default=""),
    lat: Optional[float] = Query(default=None, ge=-90, le=90),
    lng: Optional[float] = Query(default=None, ge=-180, le=180),
) -> dict[str, Any]:
    near = (lat, lng) if lat is not None and lng is not None else None
    return await search_places_nav(q, near=near)


@app.get("/api/navigate/reverse")
async def navigate_reverse(lat: float, lng: float) -> dict[str, Any]:
    return await reverse_geocode(lat, lng)


@app.get("/api/navigate/nearby")
async def navigate_nearby(
    lat: float,
    lng: float,
    category: str = Query(default="all"),
    radius_m: int = Query(default=1200, ge=200, le=5000),
) -> dict[str, Any]:
    return await nearby_places(lat, lng, category=category, radius_m=radius_m)


@app.get("/api/navigate/reports")
def navigate_reports(
    lat: float,
    lng: float,
    radius_m: float = Query(default=3000, ge=100, le=20000),
) -> dict[str, Any]:
    return nearby_reports(lat, lng, radius_m=radius_m)


@app.get("/api/navigate/imagery")
async def navigate_imagery(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius_m: int = Query(default=150, ge=20, le=1000),
) -> dict[str, Any]:
    return await nearby_street_imagery(lat, lng, radius_m=radius_m)


@app.get("/api/navigate/digital-twin")
async def navigate_digital_twin(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    mode: str = Query(default="wheelchair"),
    radius_m: int = Query(default=700, ge=150, le=1500),
) -> dict[str, Any]:
    if mode not in TWIN_MODES:
        raise HTTPException(
            status_code=422, detail=f"Invalid mode; expected one of {list(TWIN_MODES)}"
        )
    return await fetch_area_twin(lat, lng, radius_m, mode)


@app.post("/api/navigate/routes")
async def navigate_routes(req: NavRouteRequest) -> dict[str, Any]:
    return await compute_navigation_routes(
        origin=req.origin.model_dump(),
        destination=req.destination.model_dump(),
        mode=req.mode,
        alternatives=req.alternatives,
        profile=req.profile.model_dump(),
        strategy=req.strategy,
        waypoints=[point.model_dump() for point in req.waypoints],
    )


@app.post("/api/navigate/voice")
def navigate_voice(req: NavVoiceRequest) -> dict[str, Any]:
    return parse_navigation_voice(req.text, language=req.language)
