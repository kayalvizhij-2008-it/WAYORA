"""HTTP-level tests for the WAYORA ASGI app: status codes, validation, CORS, uploads.

Unlike test_wayora_api.py (which calls endpoint functions directly), these tests
travel through FastAPI's routing, Pydantic request validation, and middleware.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import database, main
from app.config import settings


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "http_test.db"
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(database, "DB_PATH", db_file)
    monkeypatch.setattr(settings, "upload_dir", str(upload_dir))
    monkeypatch.setattr(settings, "enable_external_geo", False)
    database.init_db()
    with TestClient(main.app) as test_client:
        yield test_client


def test_health_endpoint(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_cors_allowlist_does_not_widen_to_wildcard(client: TestClient):
    allowed = client.get("/api/health", headers={"Origin": "http://127.0.0.1:5173"})
    assert allowed.headers.get("access-control-allow-origin") == "http://127.0.0.1:5173"

    rejected = client.get("/api/health", headers={"Origin": "https://evil.example"})
    assert rejected.headers.get("access-control-allow-origin") is None


def test_route_compute_unknown_corridor_is_404(client: TestClient):
    res = client.post("/api/routes/compute", json={"corridor": "does-not-exist"})
    assert res.status_code == 404


def test_route_compute_valid_request_returns_routes(client: TestClient):
    res = client.post(
        "/api/routes/compute",
        json={"corridor": "bengaluru-central"},
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["routes"]) >= 4
    assert body["data_notice"]


def test_verify_node_rejects_invalid_verification_state(client: TestClient):
    res = client.post(
        "/api/infrastructure/some-node/verify",
        json={"status": "operational", "verification_state": "banana"},
    )
    assert res.status_code == 422
    assert "verification_state" in res.json()["detail"]


def test_verify_node_rejects_invalid_actor_role(client: TestClient):
    res = client.post(
        "/api/infrastructure/some-node/verify",
        json={"status": "operational", "verification_state": "verified", "actor_role": "mall-ninja"},
    )
    assert res.status_code == 422


def test_verify_node_unknown_id_is_404(client: TestClient):
    res = client.post(
        "/api/infrastructure/no-such-node/verify",
        json={"status": "operational", "verification_state": "verified"},
    )
    assert res.status_code == 404


def test_barrier_verify_rejects_unknown_action(client: TestClient):
    res = client.post("/api/barriers/bar-x/verify", json={"action": "explode"})
    assert res.status_code == 400


def test_barrier_status_rejects_invalid_status(client: TestClient):
    res = client.patch("/api/barriers/bar-x/status", json={"resolution_status": "on_fire"})
    assert res.status_code == 400


def test_barrier_create_rejects_unknown_category(client: TestClient):
    payload = {
        "title": "Test barrier report",
        "category": "not_a_real_category",
        "description": "A test barrier description",
        "lat": 12.97,
        "lng": 77.59,
    }
    res = client.post("/api/barriers", json=payload)
    assert res.status_code == 422


def test_barrier_create_rejects_out_of_range_coordinates(client: TestClient):
    payload = {
        "title": "Test barrier report",
        "category": "blocked_footpath",
        "description": "A test barrier description",
        "lat": 999.0,
        "lng": 77.59,
    }
    res = client.post("/api/barriers", json=payload)
    assert res.status_code == 422


def test_upload_rejects_non_image_bytes(client: TestClient):
    res = client.post(
        "/api/barriers/upload-image",
        files={"file": ("note.txt", b"definitely not an image", "text/plain")},
        data={"category": "blocked_footpath"},
    )
    assert res.status_code == 400
    assert "valid image" in res.json()["detail"]


def test_upload_accepts_real_png(client: TestClient):
    buf = __import__("io").BytesIO()
    Image.new("RGB", (160, 120), color=(30, 90, 60)).save(buf, format="PNG")
    res = client.post(
        "/api/barriers/upload-image",
        files={"file": ("evidence.png", buf.getvalue(), "image/png")},
        data={"category": "blocked_footpath"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["image_path"].startswith("/uploads/")
    assert body["image_analysis"]["clarity_grade"] in ("usable", "low_detail", "unreadable")


def test_authority_summary_unknown_corridor_is_404(client: TestClient):
    res = client.get("/api/authority/summary?corridor=nope")
    assert res.status_code == 404


def test_geo_overpass_rejects_invalid_latitude(client: TestClient):
    res = client.get("/api/geo/overpass?lat=999&lng=77.5")
    assert res.status_code == 422


def test_assistance_requires_explicit_confirmation_over_http(client: TestClient):
    res = client.post(
        "/api/reverse/request-assistance",
        json={
            "corridor": "bengaluru-central",
            "target_node_id": "blr-atrium-service",
            "service_name": "Civic Health Atrium Desk",
            "user_confirmed": False,
            "message": "Please help",
            "profile_id": "dna-wheelchair",
        },
    )
    assert res.status_code == 400
    assert "approval" in res.json()["detail"].lower()


def test_feed_counts_time_expired_barriers_as_expired(client: TestClient):
    created = database.create_barrier(
        {
            "corridor": "bengaluru-central",
            "node_id": None,
            "edge_id": None,
            "title": "Temporary hoarding expiry test",
            "category": "construction",
            "description": "Should be treated as expired once expires_at passes.",
            "lat": 12.97,
            "lng": 77.59,
            "is_temporary": True,
            "severity": "medium",
            "anonymous": True,
        }
    )
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    with database.get_conn() as conn:
        conn.execute(
            "UPDATE barrier_reports SET expires_at = ? WHERE id = ?",
            (past, created["id"]),
        )

    feed = client.get("/api/barriers/feed?corridor=bengaluru-central").json()
    assert feed["expired_count"] >= 1
    assert created["id"] not in [b["id"] for b in feed["barriers"] if b["resolution_status"] not in ("resolved", "expired")]

    active = client.get("/api/barriers?corridor=bengaluru-central&include_resolved=false").json()
    assert created["id"] not in [b["id"] for b in active]


def test_infrastructure_filters_search_and_type(client: TestClient):
    res = client.get("/api/infrastructure?corridor=bengaluru-central&q=metro&node_type=all")
    assert res.status_code == 200
    body = res.json()
    assert all("metro" in n["name"].lower() or "metro" in n["node_type"].lower() for n in body["nodes"])


def test_communication_pack_rejects_oversized_segment_list(client: TestClient):
    segments = [{"name": f"seg {i}", "length_m": 10} for i in range(300)]
    res = client.post("/api/communication/pack", json={"segments": segments, "language": "en"})
    assert res.status_code == 422


def test_india_states_detail_and_search_endpoints(client: TestClient):
    res = client.get("/api/india/states")
    assert res.status_code == 200
    body = res.json()
    assert body["total_units"] == 36
    assert body["states_count"] == 28
    assert body["ut_count"] == 8

    tn = client.get("/api/india/states/IN-TN")
    assert tn.status_code == 200
    tn_body = tn.json()
    assert tn_body["name"] == "Tamil Nadu"
    assert "Chennai" in tn_body["districts"]

    search = client.get("/api/india/search?q=Ladakh")
    assert search.status_code == 200
    assert any("Ladakh" in r["display_name"] for r in search.json()["results"])


def test_accessibility_preferences_roundtrip(client: TestClient):
    put_res = client.put(
        "/api/accessibility/preferences?pref_id=default",
        json={
            "high_contrast": True,
            "font_scale": 1.25,
            "text_spacing": "wide",
            "enhanced_focus": True,
            "reduced_motion": True,
            "screen_reader_announcements": True,
            "live_captions": True,
            "caption_size": "lg",
            "visual_notifications": True,
            "tts_enabled": True,
            "text_only_mode": True,
            "large_targets": True,
            "simplified_interactions": True,
            "keyboard_hints": True,
            "simple_language_mode": True,
            "distraction_reduced": True,
            "guided_workflows": True,
            "preferred_language": "ta",
        },
    )
    assert put_res.status_code == 200
    get_res = client.get("/api/accessibility/preferences?pref_id=default").json()
    assert get_res["preferences"]["preferred_language"] == "ta"
    assert get_res["preferences"]["high_contrast"] is True


def test_voice_assistant_language_parity_consent_and_auth(client: TestClient):
    # Tamil chat -> Tamil response
    ta = client.post(
        "/api/voice/chat",
        json={
            "session_id": "test-voice-1",
            "message": "வணக்கம், தடைகள் மற்றும் பாதை சொல்லுங்கள்",
            "preferred_language": "auto",
            "context": {"corridor": "chennai-central", "page": "/workspace"},
        },
    )
    assert ta.status_code == 200
    ta_body = ta.json()
    assert ta_body["language"] == "ta"
    assert any("\u0B80" <= ch <= "\u0BFF" for ch in ta_body["reply"])

    # STT requires explicit recording_consent
    stt_denied = client.post(
        "/api/voice/stt",
        files={"file": ("clip.webm", b"dummy-audio", "audio/webm")},
        data={"language_hint": "auto", "recording_consent": "false"},
    )
    assert stt_denied.status_code == 403

    # Clear voice session
    cleared = client.delete("/api/voice/session/test-voice-1")
    assert cleared.status_code == 200

    # Auth login & session validation
    bad = client.post("/api/auth/login", json={"email": "authority@wayora.in", "password": "wrong"})
    assert bad.status_code == 401
    good = client.post("/api/auth/login", json={"email": "authority@wayora.in", "password": "wayora-authority"})
    assert good.status_code == 200
    tok = good.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tok}"}).json()
    assert me["authenticated"] is True
    assert me["role"] == "authority_engineer"
