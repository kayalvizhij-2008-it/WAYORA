"""Comprehensive pytest verification for WAYORA backend intelligence, DB persistence & endpoints."""

from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi import HTTPException
from PIL import Image

from app import database, main
from app.config import settings
from app.models import (
    AccessibilityDNA,
    AssistanceApprovalRequest,
    BarrierReportCreate,
    BarrierStatusUpdate,
    DigitalTwinScenario,
    RouteRequest,
)
from app.services.image_inspector import save_and_inspect_barrier_image


@pytest.fixture(autouse=True)
def isolated_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_wayora.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(settings, "upload_dir", str(upload_dir))
    monkeypatch.setattr(settings, "enable_external_geo", False)
    database.init_db()
    yield


def test_health_and_corridors():
    body = main.health()
    assert body["status"] == "ok"
    assert body["service"] == "wayora-api"

    corridors = main.get_corridors()
    assert len(corridors) >= 2
    assert any(c["id"] == "bengaluru-central" for c in corridors)


def test_profiles_and_onboarding_persistence():
    profiles = main.get_profiles()
    assert len(profiles) >= 4

    new_profile = AccessibilityDNA(
        id="dna-test-runner",
        name="Test Manual Wheelchair",
        persona_label="Manual Wheelchair Test",
        mobility_mode="manual_wheelchair",
        requires_step_free=True,
        max_slope_pct=4.5,
        min_path_width_cm=100,
        max_continuous_walk_m=300,
        rest_stop_interval_m=250,
        preferred_surface="smooth_paved",
        crowd_sensitivity=4,
        noise_sensitivity=4,
        glare_sensitivity=2,
        needs_tactile_paving=False,
        needs_audio_guidance=False,
        needs_visual_alerts=True,
        simplified_language=True,
        preferred_language="en",
    )
    saved = main.upsert_profile(new_profile)
    assert saved["id"] == "dna-test-runner"
    assert any(p["id"] == "dna-test-runner" for p in main.get_profiles())


def test_route_computation_uncertainty_and_cross_ability():
    profiles = main.get_profiles()
    wheelchair = AccessibilityDNA(**next(p for p in profiles if p["id"] == "dna-wheelchair"))
    sensory = AccessibilityDNA(**next(p for p in profiles if p["id"] == "dna-sensory"))

    nodes = database.list_nodes("bengaluru-central")
    edges = database.list_edges("bengaluru-central")
    barriers = database.list_barriers("bengaluru-central", include_resolved=False)
    ref_profiles = [AccessibilityDNA(**p) for p in profiles]

    from app.services.graph_engine import compute_routes

    routes_wc, rev_wc, _, _, _ = compute_routes(
        corridor="bengaluru-central",
        origin_id="blr-cubbon-metro",
        destination_id="blr-atrium-service",
        nodes=nodes,
        edges=edges,
        barriers=barriers,
        profile=wheelchair,
        reference_profiles=ref_profiles,
    )
    assert len(routes_wc) >= 2

    rec = next(r for r in routes_wc if r.is_recommended)
    assert rec.is_usable is True
    assert rec.metrics.steps_count == 0

    baseline = next((r for r in routes_wc if r.strategy == "baseline_shortest"), None)
    assert baseline is not None
    assert (
        not baseline.is_usable
        or baseline.metrics.steps_count > 0
        or baseline.metrics.unknown_infrastructure_pct > 0
    )

    rec_types = {opt.recovery_type for opt in rev_wc.recovery_options}
    assert "alternative_entrance" in rec_types
    assert "ground_floor_service" in rec_types
    assert "user_approved_assistance" in rec_types

    # Sensory profile routes cleanly without loud crowd plaza conflict
    routes_sens, _, _, _, _ = compute_routes(
        corridor="bengaluru-central",
        origin_id="blr-cubbon-metro",
        destination_id="blr-atrium-service",
        nodes=nodes,
        edges=edges,
        barriers=barriers,
        profile=sensory,
        reference_profiles=ref_profiles,
    )
    rec_sens = next(r for r in routes_sens if r.is_recommended)
    assert rec_sens.is_usable is True


def test_unknown_infrastructure_never_marked_accessible():
    infra = main.get_infrastructure(
        corridor="bengaluru-central", node_type=None, verification_state="unknown", q=None
    )
    assert len(infra["nodes"]) >= 1 or len(infra["edges"]) >= 1
    for n in infra["nodes"]:
        assert n["verification_state"] == "unknown"


def test_assistance_requires_explicit_user_approval():
    with pytest.raises(HTTPException) as exc:
        main.request_assistance(
            AssistanceApprovalRequest(
                corridor="bengaluru-central",
                target_node_id="blr-atrium-service",
                service_name="Civic Atrium Concierge",
                user_confirmed=False,
                message="Please assist",
                profile_id="dna-wheelchair",
            )
        )
    assert exc.value.status_code == 400

    ok = main.request_assistance(
        AssistanceApprovalRequest(
            corridor="bengaluru-central",
            target_node_id="blr-atrium-service",
            service_name="Civic Atrium Concierge",
            user_confirmed=True,
            message="Arriving at West Garden Ramp.",
            profile_id="dna-wheelchair",
        )
    )
    assert ok["status"] == "approved_and_logged"


def test_barrier_upload_creation_and_temporary_memory_resolution():
    img = Image.new("RGB", (240, 180), color=(45, 106, 79))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)

    up_data = save_and_inspect_barrier_image("ramp_test.png", buf.read(), "blocked_footpath")
    assert up_data["image_path"].startswith("/uploads/")
    assert up_data["image_analysis"]["dimensions"] == "240x180"

    created = main.post_barrier(
        BarrierReportCreate(
            corridor="bengaluru-central",
            node_id="blr-kasturba-rest",
            edge_id="edge-blr-6",
            title="Temporary scaffolding test barrier",
            category="blocked_footpath",
            description="Sidewalk narrowed to 60cm during scaffolding work.",
            lat=12.9765,
            lng=77.5955,
            is_temporary=True,
            severity="high",
            anonymous=True,
            image_path=up_data["image_path"],
            image_analysis=up_data["image_analysis"],
        )
    )
    bid = created["id"]

    conf = main.verify_barrier_action(bid, action="confirm")
    assert conf["verification_count"] == 2

    res = main.update_barrier_status(
        bid,
        BarrierStatusUpdate(
            resolution_status="resolved",
            actor_role="authority_engineer",
            note="Cleared scaffolding",
        ),
    )
    assert res["resolution_status"] == "resolved"
    # Active barriers query should exclude resolved reports (Temporary Accessibility Memory)
    active = database.list_barriers("bengaluru-central", include_resolved=False)
    assert all(b["id"] != bid for b in active)


def test_digital_twin_simulation_and_authority_summary():
    sim = main.simulate_digital_twin(
        DigitalTwinScenario(
            corridor="bengaluru-central",
            origin_id="blr-cubbon-metro",
            destination_id="blr-atrium-service",
            overrides=[{"type": "closed_entrance", "target_id": "blr-atrium-garden-entrance"}],
        )
    )
    assert sim["is_simulated"] is True
    assert "SIMULATED" in sim["simulation_banner"]
    assert sim["delta"]["usable_route_change"] <= 0

    auth = main.authority_summary(corridor="bengaluru-central")
    assert auth["summary"]["open_barriers"] >= 1
    assert len(auth["priority_queue"]) >= 1
    assert len(auth["audit_logs"]) >= 1


def test_communication_pack_multilingual():
    pack = main.communication_pack(
        segments=[
            {
                "name": "Kasturba Canopy Sidewalk",
                "length_m": 280,
                "compatibility": "compatible",
                "instruction": "Walk straight",
            }
        ],
        language="kn",
        simplified=True,
    )
    assert pack["language"] == "kn"
    assert len(pack["steps"]) == 2


def test_barriers_feed_counts_and_timestamps():
    feed = main.get_barriers_feed(corridor="bengaluru-central")
    assert feed["corridor"] == "bengaluru-central"
    assert feed["active_count"] >= 1
    assert feed["resolved_count"] >= 1
    assert feed["recommended_poll_s"] == settings.barrier_poll_default_s
    assert "server_timestamp" in feed
    assert len(feed["barriers"]) >= feed["active_count"]


def test_overpass_classification_covers_all_accessibility_types():
    from app.services.geo_clients import _classify_osm_element

    assert _classify_osm_element({"highway": "elevator"})[0] == "elevator"
    assert _classify_osm_element({"ramp": "yes"})[0] == "ramp"
    assert _classify_osm_element({"railway": "subway_entrance"})[0] == "transit_station"
    assert _classify_osm_element({"entrance": "main"})[0] == "entrance"
    assert _classify_osm_element({"amenity": "toilets"})[0] == "facility"
    assert _classify_osm_element({"highway": "crossing", "kerb": "flush"})[0] == "crossing"
    assert _classify_osm_element({"highway": "footway"})[0] == "pathway"


def test_route_osrm_baseline_never_marked_verified(monkeypatch: pytest.MonkeyPatch):
    import asyncio
    from app import main as app_main

    async def fake_osrm(orig_lat: float, orig_lng: float, dest_lat: float, dest_lng: float):
        return {
            "external_used": True,
            "cached": False,
            "distance_m": 1080.0,
            "duration_s": 780.0,
            "geometry": [[orig_lng, orig_lat], [dest_lng, dest_lat]],
            "steps": [{"instruction": "Walk along road", "distance_m": 1080.0}],
            "uncertainty_notice": "OSRM unverified notice",
        }

    monkeypatch.setattr(app_main, "fetch_osrm_foot_route", fake_osrm)
    profiles = main.get_profiles()
    wheelchair = AccessibilityDNA(**next(p for p in profiles if p["id"] == "dna-wheelchair"))

    res = asyncio.new_event_loop().run_until_complete(
        main.compute_routes_endpoint(
            RouteRequest(
                corridor="bengaluru-central",
                origin_id="blr-cubbon-metro",
                destination_id="blr-atrium-service",
                profile=wheelchair,
            )
        )
    )
    assert res.external_osrm_used is True
    osrm_cand = next((r for r in res.routes if r.strategy == "osrm_baseline"), None)
    assert osrm_cand is not None
    assert osrm_cand.is_verified_accessible is False
    assert osrm_cand.is_usable is False
    assert osrm_cand.metrics.unknown_infrastructure_pct == 100.0


def test_full_india_36_states_and_uts_metadata():
    from app.services.india_geo import list_all_india_states

    india = list_all_india_states()
    assert india["states_count"] == 28
    assert india["ut_count"] == 8
    assert india["total_units"] == 36
    assert india["total_districts"] >= 700
    isos = {s["iso_code"] for s in india["states"]}
    assert {"IN-TN", "IN-KA", "IN-DL", "IN-MH", "IN-LA", "IN-JK", "IN-TG", "IN-AN", "IN-LD"}.issubset(isos)


def test_pan_india_curated_corridor_routing():
    from app.services.graph_engine import compute_routes

    profiles = main.get_profiles()
    wheelchair = AccessibilityDNA(**next(p for p in profiles if p["id"] == "dna-wheelchair"))
    for corr_id in ("chennai-central", "delhi-rajiv-chowk", "mumbai-csmt"):
        nodes = database.list_nodes(corr_id)
        edges = database.list_edges(corr_id)
        barriers = database.list_barriers(corr_id, include_resolved=False)
        routes, _, _, _, _ = compute_routes(
            corridor=corr_id,
            origin_id=None,
            destination_id=None,
            nodes=nodes,
            edges=edges,
            barriers=barriers,
            profile=wheelchair,
            reference_profiles=[AccessibilityDNA(**p) for p in profiles],
        )
        assert any(r.is_usable for r in routes)


def test_multilingual_detection_tamil_hindi_kannada_english():
    from app.services.voice_assistant import detect_language, _build_deterministic_multilingual_reply

    assert detect_language("வணக்கம், சென்னை பாதை காட்டுங்கள்") == "ta"
    assert detect_language("नमस्ते, सुलभ मार्ग दिखाइए") == "hi"
    assert detect_language("ನಮಸ್ಕಾರ, ದಾರಿ ತೋರಿಸಿ") == "kn"
    assert detect_language("Show me the step-free route") == "en"

    ctx = {
        "page": "/workspace",
        "corridor": "chennai-central",
        "profile_name": "Power Wheelchair Navigator",
        "route": {"title": "Ripon Step-Free", "distance_m": 960, "minutes": 12, "confidence_pct": 94, "steps": 0, "unknown_pct": 0},
        "reverse": None,
        "barriers": [],
        "state": None,
    }
    ta_reply, _ = _build_deterministic_multilingual_reply("ta", "வணக்கம் பாதை", ctx)
    assert "வணக்கம்" in ta_reply
    assert any("\u0B80" <= ch <= "\u0BFF" for ch in ta_reply)

    hi_reply, _ = _build_deterministic_multilingual_reply("hi", "नमस्ते मार्ग", ctx)
    assert "नमस्ते" in hi_reply
    assert any("\u0900" <= ch <= "\u097F" for ch in hi_reply)


