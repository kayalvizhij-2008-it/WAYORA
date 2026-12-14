"""SQLite persistence layer for WAYORA with spatial bounding queries and PostGIS-compatible schema."""

from __future__ import annotations

import json
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from .config import BASE_DIR, settings
from .seed_data import (
    SEED_PROFILES,
    build_pan_india_corridors_seed,
    build_seed_audit_logs,
    build_seed_barriers,
    build_seed_edges,
    build_seed_nodes,
)
from .services.security import hash_password, verify_password


def _resolve_sqlite_path() -> Path:
    url = settings.database_url
    if url.startswith("sqlite:///"):
        raw = url[len("sqlite:///"):]
        p = Path(raw)
        if not p.is_absolute():
            p = BASE_DIR / p
        return p
    return BASE_DIR / "wayora.db"


DB_PATH = _resolve_sqlite_path()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False, timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        # Robustness pragmas: survive concurrent writes and reader/writer races.
        conn.execute("PRAGMA busy_timeout = 5000")
        conn.execute("PRAGMA journal_mode = WAL")
        conn.execute("PRAGMA foreign_keys = ON")
        yield conn
        conn.commit()
    finally:
        conn.close()


def _json_loads_safe(raw: Any, fallback: Any) -> Any:
    """Parse a stored JSON cell without letting one corrupt row 500 the whole endpoint."""
    if raw is None:
        return fallback
    if isinstance(raw, (dict, list)):
        return raw
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return fallback


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)

    with get_conn() as conn:
        cur = conn.cursor()
        cur.executescript(
            """
            CREATE TABLE IF NOT EXISTS accessibility_profiles (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                persona_label TEXT NOT NULL,
                mobility_mode TEXT NOT NULL,
                requires_step_free INTEGER NOT NULL,
                max_slope_pct REAL NOT NULL,
                min_path_width_cm INTEGER NOT NULL,
                max_continuous_walk_m INTEGER NOT NULL,
                rest_stop_interval_m INTEGER NOT NULL,
                preferred_surface TEXT NOT NULL,
                crowd_sensitivity INTEGER NOT NULL,
                noise_sensitivity INTEGER NOT NULL,
                glare_sensitivity INTEGER NOT NULL,
                needs_tactile_paving INTEGER NOT NULL,
                needs_audio_guidance INTEGER NOT NULL,
                needs_visual_alerts INTEGER NOT NULL,
                simplified_language INTEGER NOT NULL,
                preferred_language TEXT NOT NULL,
                communication_passport TEXT NOT NULL,
                caregiver_permissions TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS infrastructure_nodes (
                id TEXT PRIMARY KEY,
                corridor TEXT NOT NULL,
                name TEXT NOT NULL,
                node_type TEXT NOT NULL,
                stage_type TEXT NOT NULL,
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                status TEXT NOT NULL,
                verification_state TEXT NOT NULL,
                source TEXT NOT NULL,
                confidence REAL NOT NULL,
                last_verified TEXT,
                attributes TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_nodes_corridor_geo
            ON infrastructure_nodes (corridor, lat, lng);

            CREATE TABLE IF NOT EXISTS infrastructure_edges (
                id TEXT PRIMARY KEY,
                corridor TEXT NOT NULL,
                from_node TEXT NOT NULL,
                to_node TEXT NOT NULL,
                name TEXT NOT NULL,
                length_m REAL NOT NULL,
                slope_pct REAL,
                width_cm INTEGER,
                surface TEXT,
                steps_count INTEGER,
                has_ramp INTEGER,
                has_tactile INTEGER,
                noise_db REAL,
                crowd_level INTEGER,
                lighting_score INTEGER,
                verification_state TEXT NOT NULL,
                source TEXT NOT NULL,
                confidence REAL NOT NULL,
                last_verified TEXT,
                attributes TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_edges_corridor
            ON infrastructure_edges (corridor, from_node, to_node);

            CREATE TABLE IF NOT EXISTS barrier_reports (
                id TEXT PRIMARY KEY,
                corridor TEXT NOT NULL,
                node_id TEXT,
                edge_id TEXT,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                is_temporary INTEGER NOT NULL,
                severity TEXT NOT NULL,
                resolution_status TEXT NOT NULL,
                evidence_status TEXT NOT NULL,
                verification_count INTEGER NOT NULL,
                anonymous INTEGER NOT NULL,
                image_path TEXT,
                image_analysis TEXT,
                reported_at TEXT NOT NULL,
                expires_at TEXT,
                resolved_at TEXT
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                actor_role TEXT NOT NULL,
                action TEXT NOT NULL,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                summary TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS geo_cache (
                cache_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                cached_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                role TEXT NOT NULL DEFAULT 'traveler',
                password_hash TEXT NOT NULL,
                preferred_language TEXT NOT NULL DEFAULT 'en',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS auth_sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                role TEXT NOT NULL,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS accessibility_preferences (
                id TEXT PRIMARY KEY,
                preferences_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS voice_sessions (
                session_id TEXT PRIMARY KEY,
                preferred_language TEXT NOT NULL DEFAULT 'auto',
                detected_language TEXT NOT NULL DEFAULT 'en',
                recording_consent INTEGER NOT NULL DEFAULT 0,
                store_history INTEGER NOT NULL DEFAULT 1,
                turns_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_barriers_corridor_reported
            ON barrier_reports (corridor, reported_at);

            CREATE INDEX IF NOT EXISTS idx_barriers_expiry
            ON barrier_reports (expires_at);

            CREATE INDEX IF NOT EXISTS idx_audit_created
            ON audit_logs (created_at);
            """
        )

        # Seed only if empty
        profile_count = cur.execute("SELECT COUNT(*) FROM accessibility_profiles").fetchone()[0]
        if profile_count == 0:
            now_iso = datetime.now(timezone.utc).isoformat()
            for p in SEED_PROFILES:
                cur.execute(
                    """
                    INSERT INTO accessibility_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    """,
                    (
                        p["id"],
                        p["name"],
                        p["persona_label"],
                        p["mobility_mode"],
                        int(p["requires_step_free"]),
                        p["max_slope_pct"],
                        p["min_path_width_cm"],
                        p["max_continuous_walk_m"],
                        p["rest_stop_interval_m"],
                        p["preferred_surface"],
                        p["crowd_sensitivity"],
                        p["noise_sensitivity"],
                        p["glare_sensitivity"],
                        int(p["needs_tactile_paving"]),
                        int(p["needs_audio_guidance"]),
                        int(p["needs_visual_alerts"]),
                        int(p["simplified_language"]),
                        p["preferred_language"],
                        json.dumps(p["communication_passport"]),
                        json.dumps(p["caregiver_permissions"]),
                        now_iso,
                    ),
                )

        node_count = cur.execute("SELECT COUNT(*) FROM infrastructure_nodes").fetchone()[0]
        if node_count == 0:
            for n in build_seed_nodes():
                cur.execute(
                    "INSERT INTO infrastructure_nodes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        n["id"],
                        n["corridor"],
                        n["name"],
                        n["node_type"],
                        n["stage_type"],
                        n["lat"],
                        n["lng"],
                        n["status"],
                        n["verification_state"],
                        n["source"],
                        n["confidence"],
                        n["last_verified"],
                        json.dumps(n["attributes"]),
                    ),
                )

        edge_count = cur.execute("SELECT COUNT(*) FROM infrastructure_edges").fetchone()[0]
        if edge_count == 0:
            for e in build_seed_edges():
                cur.execute(
                    "INSERT INTO infrastructure_edges VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        e["id"],
                        e["corridor"],
                        e["from_node"],
                        e["to_node"],
                        e["name"],
                        e["length_m"],
                        e["slope_pct"],
                        e["width_cm"],
                        e["surface"],
                        e["steps_count"],
                        None if e["has_ramp"] is None else int(e["has_ramp"]),
                        None if e["has_tactile"] is None else int(e["has_tactile"]),
                        e["noise_db"],
                        e["crowd_level"],
                        e["lighting_score"],
                        e["verification_state"],
                        e["source"],
                        e["confidence"],
                        e["last_verified"],
                        json.dumps(e["attributes"]),
                    ),
                )

        barrier_count = cur.execute("SELECT COUNT(*) FROM barrier_reports").fetchone()[0]
        if barrier_count == 0:
            for b in build_seed_barriers():
                cur.execute(
                    "INSERT INTO barrier_reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        b["id"],
                        b["corridor"],
                        b["node_id"],
                        b["edge_id"],
                        b["title"],
                        b["category"],
                        b["description"],
                        b["lat"],
                        b["lng"],
                        int(b["is_temporary"]),
                        b["severity"],
                        b["resolution_status"],
                        b["evidence_status"],
                        b["verification_count"],
                        int(b["anonymous"]),
                        b["image_path"],
                        json.dumps(b["image_analysis"]) if b["image_analysis"] else None,
                        b["reported_at"],
                        b["expires_at"],
                        b["resolved_at"],
                    ),
                )

        audit_count = cur.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        if audit_count == 0:
            for a in build_seed_audit_logs():
                cur.execute(
                    "INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)",
                    (
                        a["id"],
                        a["actor_role"],
                        a["action"],
                        a["target_type"],
                        a["target_id"],
                        a["summary"],
                        json.dumps(a["payload"]),
                        a["created_at"],
                    ),
                )

        # Non-destructive pan-India corridors upgrade (Chennai, New Delhi, Mumbai)
        has_pan_india = cur.execute(
            "SELECT 1 FROM infrastructure_nodes WHERE corridor = 'chennai-central' LIMIT 1"
        ).fetchone()
        if not has_pan_india:
            pan_nodes, pan_edges, pan_barriers = build_pan_india_corridors_seed()
            for n in pan_nodes:
                cur.execute(
                    "INSERT OR IGNORE INTO infrastructure_nodes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        n["id"],
                        n["corridor"],
                        n["name"],
                        n["node_type"],
                        n["stage_type"],
                        n["lat"],
                        n["lng"],
                        n["status"],
                        n["verification_state"],
                        n["source"],
                        n["confidence"],
                        n["last_verified"],
                        json.dumps(n["attributes"]),
                    ),
                )
            for e in pan_edges:
                cur.execute(
                    "INSERT OR IGNORE INTO infrastructure_edges VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        e["id"],
                        e["corridor"],
                        e["from_node"],
                        e["to_node"],
                        e["name"],
                        e["length_m"],
                        e["slope_pct"],
                        e["width_cm"],
                        e["surface"],
                        e["steps_count"],
                        None if e["has_ramp"] is None else int(e["has_ramp"]),
                        None if e["has_tactile"] is None else int(e["has_tactile"]),
                        e["noise_db"],
                        e["crowd_level"],
                        e["lighting_score"],
                        e["verification_state"],
                        e["source"],
                        e["confidence"],
                        e["last_verified"],
                        json.dumps(e["attributes"]),
                    ),
                )
            for b in pan_barriers:
                cur.execute(
                    "INSERT OR IGNORE INTO barrier_reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        b["id"],
                        b["corridor"],
                        b["node_id"],
                        b["edge_id"],
                        b["title"],
                        b["category"],
                        b["description"],
                        b["lat"],
                        b["lng"],
                        int(b["is_temporary"]),
                        b["severity"],
                        b["resolution_status"],
                        b["evidence_status"],
                        b["verification_count"],
                        int(b["anonymous"]),
                        b["image_path"],
                        json.dumps(b["image_analysis"]) if b["image_analysis"] else None,
                        b["reported_at"],
                        b["expires_at"],
                        b["resolved_at"],
                    ),
                )

        # Seed default role accounts if none exist
        user_count = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if user_count == 0:
            now_iso = datetime.now(timezone.utc).isoformat()
            seed_users = [
                ("usr-traveler", "Asha Traveler", "traveler@wayora.in", "traveler", "wayora-traveler", "en"),
                ("usr-caregiver", "Arjun Caregiver", "caregiver@wayora.in", "caregiver", "wayora-caregiver", "ta"),
                ("usr-authority", "Priya Civic Engineer", "authority@wayora.in", "authority_engineer", "wayora-authority", "en"),
            ]
            for uid, uname, uemail, urole, upass, ulang in seed_users:
                cur.execute(
                    "INSERT INTO users VALUES (?,?,?,?,?,?,?)",
                    (uid, uname, uemail, urole, hash_password(upass), ulang, now_iso),
                )


def _row_to_profile(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "persona_label": row["persona_label"],
        "mobility_mode": row["mobility_mode"],
        "requires_step_free": bool(row["requires_step_free"]),
        "max_slope_pct": row["max_slope_pct"],
        "min_path_width_cm": row["min_path_width_cm"],
        "max_continuous_walk_m": row["max_continuous_walk_m"],
        "rest_stop_interval_m": row["rest_stop_interval_m"],
        "preferred_surface": row["preferred_surface"],
        "crowd_sensitivity": row["crowd_sensitivity"],
        "noise_sensitivity": row["noise_sensitivity"],
        "glare_sensitivity": row["glare_sensitivity"],
        "needs_tactile_paving": bool(row["needs_tactile_paving"]),
        "needs_audio_guidance": bool(row["needs_audio_guidance"]),
        "needs_visual_alerts": bool(row["needs_visual_alerts"]),
        "simplified_language": bool(row["simplified_language"]),
        "preferred_language": row["preferred_language"],
        "communication_passport": _json_loads_safe(row["communication_passport"], {}),
        "caregiver_permissions": _json_loads_safe(row["caregiver_permissions"], {}),
    }


def list_profiles() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM accessibility_profiles ORDER BY id").fetchall()
        return [_row_to_profile(r) for r in rows]


def save_profile(profile: dict[str, Any]) -> dict[str, Any]:
    pid = profile.get("id") or f"dna-{uuid.uuid4().hex[:8]}"
    profile["id"] = pid
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO accessibility_profiles VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET
                name=excluded.name,
                persona_label=excluded.persona_label,
                mobility_mode=excluded.mobility_mode,
                requires_step_free=excluded.requires_step_free,
                max_slope_pct=excluded.max_slope_pct,
                min_path_width_cm=excluded.min_path_width_cm,
                max_continuous_walk_m=excluded.max_continuous_walk_m,
                rest_stop_interval_m=excluded.rest_stop_interval_m,
                preferred_surface=excluded.preferred_surface,
                crowd_sensitivity=excluded.crowd_sensitivity,
                noise_sensitivity=excluded.noise_sensitivity,
                glare_sensitivity=excluded.glare_sensitivity,
                needs_tactile_paving=excluded.needs_tactile_paving,
                needs_audio_guidance=excluded.needs_audio_guidance,
                needs_visual_alerts=excluded.needs_visual_alerts,
                simplified_language=excluded.simplified_language,
                preferred_language=excluded.preferred_language,
                communication_passport=excluded.communication_passport,
                caregiver_permissions=excluded.caregiver_permissions,
                updated_at=excluded.updated_at
            """,
            (
                pid,
                profile["name"],
                profile["persona_label"],
                profile["mobility_mode"],
                int(profile["requires_step_free"]),
                profile["max_slope_pct"],
                profile["min_path_width_cm"],
                profile["max_continuous_walk_m"],
                profile["rest_stop_interval_m"],
                profile["preferred_surface"],
                profile["crowd_sensitivity"],
                profile["noise_sensitivity"],
                profile["glare_sensitivity"],
                int(profile["needs_tactile_paving"]),
                int(profile["needs_audio_guidance"]),
                int(profile["needs_visual_alerts"]),
                int(profile["simplified_language"]),
                profile["preferred_language"],
                json.dumps(profile["communication_passport"]),
                json.dumps(profile["caregiver_permissions"]),
                now_iso,
            ),
        )
    return profile


def list_nodes(corridor: Optional[str] = None) -> list[dict[str, Any]]:
    with get_conn() as conn:
        if corridor:
            rows = conn.execute(
                "SELECT * FROM infrastructure_nodes WHERE corridor = ? ORDER BY id",
                (corridor,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM infrastructure_nodes ORDER BY corridor, id").fetchall()
        return [
            {
                "id": r["id"],
                "corridor": r["corridor"],
                "name": r["name"],
                "node_type": r["node_type"],
                "stage_type": r["stage_type"],
                "lat": r["lat"],
                "lng": r["lng"],
                "status": r["status"],
                "verification_state": r["verification_state"],
                "source": r["source"],
                "confidence": r["confidence"],
                "last_verified": r["last_verified"],
                "attributes": _json_loads_safe(r["attributes"], {}),
            }
            for r in rows
        ]


def list_edges(corridor: Optional[str] = None) -> list[dict[str, Any]]:
    with get_conn() as conn:
        if corridor:
            rows = conn.execute(
                "SELECT * FROM infrastructure_edges WHERE corridor = ? ORDER BY id",
                (corridor,),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM infrastructure_edges ORDER BY corridor, id").fetchall()
        return [
            {
                "id": r["id"],
                "corridor": r["corridor"],
                "from_node": r["from_node"],
                "to_node": r["to_node"],
                "name": r["name"],
                "length_m": r["length_m"],
                "slope_pct": r["slope_pct"],
                "width_cm": r["width_cm"],
                "surface": r["surface"],
                "steps_count": r["steps_count"],
                "has_ramp": None if r["has_ramp"] is None else bool(r["has_ramp"]),
                "has_tactile": None if r["has_tactile"] is None else bool(r["has_tactile"]),
                "noise_db": r["noise_db"],
                "crowd_level": r["crowd_level"],
                "lighting_score": r["lighting_score"],
                "verification_state": r["verification_state"],
                "source": r["source"],
                "confidence": r["confidence"],
                "last_verified": r["last_verified"],
                "attributes": _json_loads_safe(r["attributes"], {}),
            }
            for r in rows
        ]


def _effective_barrier_status(status: str, is_temporary: bool, expires_at: Optional[str]) -> str:
    """Resolve the live status of a barrier: time-expired temporary reports read as 'expired'.

    Keeps API feed counts consistent with the routing engine, which already treats
    past-`expires_at` barriers as inactive.
    """
    if status in ("resolved", "expired"):
        return status
    if is_temporary and expires_at:
        try:
            exp_dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
            if exp_dt < datetime.now(timezone.utc):
                return "expired"
        except ValueError:
            pass
    return status


def _row_to_barrier(r: sqlite3.Row) -> dict[str, Any]:
    is_temporary = bool(r["is_temporary"])
    return {
        "id": r["id"],
        "corridor": r["corridor"],
        "node_id": r["node_id"],
        "edge_id": r["edge_id"],
        "title": r["title"],
        "category": r["category"],
        "description": r["description"],
        "lat": r["lat"],
        "lng": r["lng"],
        "is_temporary": is_temporary,
        "severity": r["severity"],
        "resolution_status": _effective_barrier_status(r["resolution_status"], is_temporary, r["expires_at"]),
        "evidence_status": r["evidence_status"],
        "verification_count": r["verification_count"],
        "anonymous": bool(r["anonymous"]),
        "image_path": r["image_path"],
        "image_analysis": _json_loads_safe(r["image_analysis"], None),
        "reported_at": r["reported_at"],
        "expires_at": r["expires_at"],
        "resolved_at": r["resolved_at"],
    }


def list_barriers(corridor: Optional[str] = None, include_resolved: bool = True) -> list[dict[str, Any]]:
    with get_conn() as conn:
        query = "SELECT * FROM barrier_reports WHERE 1=1"
        params: list[Any] = []
        if corridor:
            query += " AND corridor = ?"
            params.append(corridor)
        if not include_resolved:
            query += " AND resolution_status NOT IN ('resolved', 'expired')"
        query += " ORDER BY reported_at DESC"
        rows = conn.execute(query, params).fetchall()
        barriers = [_row_to_barrier(r) for r in rows]
        if not include_resolved:
            # Re-filter in Python so temporary barriers past their expiry are excluded too.
            barriers = [b for b in barriers if b["resolution_status"] not in ("resolved", "expired")]
        return barriers


def create_barrier(payload: dict[str, Any]) -> dict[str, Any]:
    bid = f"bar-{uuid.uuid4().hex[:8]}"
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    expires_at = (now + timedelta(hours=72)).isoformat() if payload.get("is_temporary", True) else None

    # Only claim photo evidence when the referenced upload actually exists on disk.
    image_path = payload.get("image_path")
    if image_path:
        uploaded = Path(settings.upload_dir) / Path(str(image_path)).name
        if not uploaded.exists():
            image_path = None
    evidence_status = "photo_attached" if image_path else "community_submitted"

    with get_conn() as conn:
        conn.execute(
            "INSERT INTO barrier_reports VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                bid,
                payload["corridor"],
                payload.get("node_id"),
                payload.get("edge_id"),
                payload["title"],
                payload["category"],
                payload["description"],
                payload["lat"],
                payload["lng"],
                int(payload.get("is_temporary", True)),
                payload.get("severity", "high"),
                "reported",
                evidence_status,
                1,
                int(payload.get("anonymous", True)),
                image_path,
                json.dumps(payload["image_analysis"]) if payload.get("image_analysis") else None,
                now_iso,
                expires_at,
                None,
            ),
        )
        # Log audit trail
        conn.execute(
            "INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)",
            (
                f"aud-{uuid.uuid4().hex[:8]}",
                "anonymous_reporter" if payload.get("anonymous", True) else "community_member",
                "barrier_reported",
                "barrier",
                bid,
                f"New barrier reported: {payload['title']} ({payload['category']}).",
                json.dumps({"corridor": payload["corridor"], "severity": payload.get("severity", "high")}),
                now_iso,
            ),
        )
        row = conn.execute("SELECT * FROM barrier_reports WHERE id = ?", (bid,)).fetchone()
        return _row_to_barrier(row)


def verify_or_update_barrier(
    barrier_id: str,
    action: str,
    resolution_status: Optional[str] = None,
    actor_role: str = "community_verifier",
    note: str = "",
) -> Optional[dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM barrier_reports WHERE id = ?", (barrier_id,)).fetchone()
        if not row:
            return None

        new_count = row["verification_count"]
        new_status = row["resolution_status"]
        new_evidence = row["evidence_status"]
        resolved_at = row["resolved_at"]

        if action == "confirm":
            new_count += 1
            if new_status == "reported" and new_count >= 2:
                new_status = "verified"
            if new_evidence == "community_submitted" and new_count >= 3:
                new_evidence = "authority_verified"
        elif action == "resolve":
            new_status = "resolved"
            resolved_at = now_iso
        elif action == "dispute":
            new_evidence = "disputed"
        elif action == "status_change" and resolution_status:
            new_status = resolution_status
            if resolution_status == "resolved":
                resolved_at = now_iso
            elif resolution_status in ("reported", "verified", "scheduled", "in_repair"):
                resolved_at = None

        conn.execute(
            """
            UPDATE barrier_reports
            SET verification_count = ?, resolution_status = ?, evidence_status = ?, resolved_at = ?
            WHERE id = ?
            """,
            (new_count, new_status, new_evidence, resolved_at, barrier_id),
        )

        # Synchronize node operational status for authority/verified updates
        if row["node_id"]:
            if new_status == "resolved":
                conn.execute(
                    "UPDATE infrastructure_nodes SET status = 'operational', last_verified = ? WHERE id = ?",
                    (now_iso, row["node_id"]),
                )
            elif new_status in ("verified", "in_repair") and row["category"] in ("broken_elevator", "closed_entrance"):
                conn.execute(
                    "UPDATE infrastructure_nodes SET status = 'out_of_service', last_verified = ? WHERE id = ?",
                    (now_iso, row["node_id"]),
                )

        summary_note = note or f"Barrier {barrier_id} action={action}, status={new_status}"
        conn.execute(
            "INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)",
            (
                f"aud-{uuid.uuid4().hex[:8]}",
                actor_role,
                f"barrier_{action}",
                "barrier",
                barrier_id,
                summary_note,
                json.dumps({"resolution_status": new_status, "verification_count": new_count}),
                now_iso,
            ),
        )
        updated = conn.execute("SELECT * FROM barrier_reports WHERE id = ?", (barrier_id,)).fetchone()
        return _row_to_barrier(updated)


def verify_infrastructure_node(node_id: str, status: str, verification_state: str, actor_role: str = "field_inspector") -> Optional[dict[str, Any]]:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM infrastructure_nodes WHERE id = ?", (node_id,)).fetchone()
        if not row:
            return None
        confidence = 0.95 if verification_state == "verified" else (0.72 if verification_state == "community_reported" else 0.45)
        conn.execute(
            """
            UPDATE infrastructure_nodes
            SET status = ?, verification_state = ?, confidence = ?, last_verified = ?
            WHERE id = ?
            """,
            (status, verification_state, confidence, now_iso, node_id),
        )
        conn.execute(
            "INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)",
            (
                f"aud-{uuid.uuid4().hex[:8]}",
                actor_role,
                "node_verified",
                "infrastructure_node",
                node_id,
                f"Node {row['name']} updated to status={status}, verification={verification_state}.",
                json.dumps({"status": status, "verification_state": verification_state}),
                now_iso,
            ),
        )
        updated = conn.execute("SELECT * FROM infrastructure_nodes WHERE id = ?", (node_id,)).fetchone()
        return {
            "id": updated["id"],
            "corridor": updated["corridor"],
            "name": updated["name"],
            "node_type": updated["node_type"],
            "stage_type": updated["stage_type"],
            "lat": updated["lat"],
            "lng": updated["lng"],
            "status": updated["status"],
            "verification_state": updated["verification_state"],
            "source": updated["source"],
            "confidence": updated["confidence"],
            "last_verified": updated["last_verified"],
            "attributes": _json_loads_safe(updated["attributes"], {}),
        }


def add_audit_log(actor_role: str, action: str, target_type: str, target_id: str, summary: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    aid = f"aud-{uuid.uuid4().hex[:8]}"
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO audit_logs VALUES (?,?,?,?,?,?,?,?)",
            (aid, actor_role, action, target_type, target_id, summary, json.dumps(payload or {}), now_iso),
        )
    return {
        "id": aid,
        "actor_role": actor_role,
        "action": action,
        "target_type": target_type,
        "target_id": target_id,
        "summary": summary,
        "payload": payload or {},
        "created_at": now_iso,
    }


def list_audit_logs(limit: int = 40) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
        return [
            {
                "id": r["id"],
                "actor_role": r["actor_role"],
                "action": r["action"],
                "target_type": r["target_type"],
                "target_id": r["target_id"],
                "summary": r["summary"],
                "payload": _json_loads_safe(r["payload"], {}),
                "created_at": r["created_at"],
            }
            for r in rows
        ]


def get_geo_cache(cache_key: str, ttl_s: Optional[int] = None) -> Optional[Any]:
    """Read a cached geospatial payload; expired entries are treated as a miss."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload, cached_at FROM geo_cache WHERE cache_key = ?", (cache_key,)
        ).fetchone()
        if not row:
            return None
        if ttl_s is not None:
            try:
                cached_at = datetime.fromisoformat(row["cached_at"].replace("Z", "+00:00"))
                age = (datetime.now(timezone.utc) - cached_at).total_seconds()
                if age > ttl_s:
                    conn.execute("DELETE FROM geo_cache WHERE cache_key = ?", (cache_key,))
                    return None
            except ValueError:
                return None
        return _json_loads_safe(row["payload"], None)


def set_geo_cache(cache_key: str, payload: Any) -> None:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO geo_cache (cache_key, payload, cached_at)
            VALUES (?, ?, ?)
            ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, cached_at = excluded.cached_at
            """,
            (cache_key, json.dumps(payload), now_iso),
        )


def authenticate_user(email: str, password: str) -> Optional[dict[str, Any]]:
    norm_email = email.strip().lower()
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    exp_iso = (now + timedelta(days=7)).isoformat()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (norm_email,)).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return None
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO auth_sessions VALUES (?,?,?,?,?,?,?)",
            (token, row["id"], row["role"], row["name"], row["email"], now_iso, exp_iso),
        )
        return {
            "token": token,
            "user_id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "role": row["role"],
            "preferred_language": row["preferred_language"],
            "expires_at": exp_iso,
        }


def register_user(name: str, email: str, password: str, preferred_language: str = "en") -> dict[str, Any]:
    norm_email = email.strip().lower()
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat()
    exp_iso = (now + timedelta(days=7)).isoformat()
    uid = f"usr-{uuid.uuid4().hex[:8]}"
    token = secrets.token_urlsafe(32)
    with get_conn() as conn:
        existing = conn.execute("SELECT 1 FROM users WHERE lower(email) = ?", (norm_email,)).fetchone()
        if existing:
            raise ValueError("An account with this email already exists.")
        conn.execute(
            "INSERT INTO users VALUES (?,?,?,?,?,?,?)",
            (uid, name.strip(), norm_email, "traveler", hash_password(password), preferred_language, now_iso),
        )
        conn.execute(
            "INSERT INTO auth_sessions VALUES (?,?,?,?,?,?,?)",
            (token, uid, "traveler", name.strip(), norm_email, now_iso, exp_iso),
        )
        return {
            "token": token,
            "user_id": uid,
            "name": name.strip(),
            "email": norm_email,
            "role": "traveler",
            "preferred_language": preferred_language,
            "expires_at": exp_iso,
        }


def get_session_by_token(token: Optional[str]) -> Optional[dict[str, Any]]:
    if not token:
        return None
    clean = token.replace("Bearer ", "").strip()
    if not clean:
        return None
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM auth_sessions WHERE token = ?", (clean,)).fetchone()
        if not row:
            return None
        try:
            exp = datetime.fromisoformat(row["expires_at"].replace("Z", "+00:00"))
            if exp < datetime.now(timezone.utc):
                conn.execute("DELETE FROM auth_sessions WHERE token = ?", (clean,))
                return None
        except ValueError:
            return None
        return {
            "token": row["token"],
            "user_id": row["user_id"],
            "name": row["name"],
            "email": row["email"],
            "role": row["role"],
            "expires_at": row["expires_at"],
        }


def revoke_session(token: Optional[str]) -> None:
    if not token:
        return
    clean = token.replace("Bearer ", "").strip()
    with get_conn() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE token = ?", (clean,))


def get_accessibility_preferences(pref_id: str = "default") -> Optional[dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM accessibility_preferences WHERE id = ?", (pref_id,)).fetchone()
        if not row:
            return None
        return {
            "id": row["id"],
            "preferences": _json_loads_safe(row["preferences_json"], {}),
            "updated_at": row["updated_at"],
        }


def save_accessibility_preferences(preferences: dict[str, Any], pref_id: str = "default") -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO accessibility_preferences (id, preferences_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET preferences_json = excluded.preferences_json, updated_at = excluded.updated_at
            """,
            (pref_id, json.dumps(preferences), now_iso),
        )
    return {"id": pref_id, "preferences": preferences, "updated_at": now_iso}


def get_voice_session(session_id: str) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM voice_sessions WHERE session_id = ?", (session_id,)).fetchone()
        if not row:
            return {
                "session_id": session_id,
                "preferred_language": "auto",
                "detected_language": "en",
                "recording_consent": False,
                "store_history": True,
                "turns": [],
                "updated_at": None,
            }
        return {
            "session_id": row["session_id"],
            "preferred_language": row["preferred_language"],
            "detected_language": row["detected_language"],
            "recording_consent": bool(row["recording_consent"]),
            "store_history": bool(row["store_history"]),
            "turns": _json_loads_safe(row["turns_json"], []),
            "updated_at": row["updated_at"],
        }


def save_voice_session(
    session_id: str,
    preferred_language: str,
    detected_language: str,
    recording_consent: bool,
    store_history: bool,
    turns: list[dict[str, Any]],
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    stored_turns = turns[-30:] if store_history else []
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO voice_sessions (session_id, preferred_language, detected_language, recording_consent, store_history, turns_json, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                preferred_language = excluded.preferred_language,
                detected_language = excluded.detected_language,
                recording_consent = excluded.recording_consent,
                store_history = excluded.store_history,
                turns_json = excluded.turns_json,
                updated_at = excluded.updated_at
            """,
            (
                session_id,
                preferred_language,
                detected_language,
                int(recording_consent),
                int(store_history),
                json.dumps(stored_turns),
                now_iso,
            ),
        )
    return {
        "session_id": session_id,
        "preferred_language": preferred_language,
        "detected_language": detected_language,
        "recording_consent": recording_consent,
        "store_history": store_history,
        "turns": stored_turns,
        "updated_at": now_iso,
    }


def clear_voice_session(session_id: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM voice_sessions WHERE session_id = ?", (session_id,))

