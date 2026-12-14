-- WAYORA Spatial Accessibility Schema (PostgreSQL + PostGIS Target DDL)
-- SQLite runtime mirrors this relational/spatial contract locally when DATABASE_URL is sqlite.
--
-- Contract notes:
--   * Column order matches backend/app/database.py exactly so portable positional
--     INSERT statements behave identically on both engines.
--   * `geom` is never written by application code — triggers below derive it from
--     (lng, lat) on INSERT/UPDATE, keeping lat/lng as the single source of truth.
--   * JSONB columns store the same payloads that SQLite stores as TEXT JSON.

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS accessibility_profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    persona_label TEXT NOT NULL,
    mobility_mode TEXT NOT NULL,
    requires_step_free BOOLEAN NOT NULL DEFAULT TRUE,
    max_slope_pct DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    min_path_width_cm INTEGER NOT NULL DEFAULT 100,
    max_continuous_walk_m INTEGER NOT NULL DEFAULT 250,
    rest_stop_interval_m INTEGER NOT NULL DEFAULT 200,
    preferred_surface TEXT NOT NULL DEFAULT 'smooth_paved',
    crowd_sensitivity INTEGER NOT NULL DEFAULT 3,
    noise_sensitivity INTEGER NOT NULL DEFAULT 3,
    glare_sensitivity INTEGER NOT NULL DEFAULT 2,
    needs_tactile_paving BOOLEAN NOT NULL DEFAULT FALSE,
    needs_audio_guidance BOOLEAN NOT NULL DEFAULT FALSE,
    needs_visual_alerts BOOLEAN NOT NULL DEFAULT FALSE,
    simplified_language BOOLEAN NOT NULL DEFAULT FALSE,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    communication_passport JSONB NOT NULL DEFAULT '{}'::jsonb,
    caregiver_permissions JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS infrastructure_nodes (
    id TEXT PRIMARY KEY,
    corridor TEXT NOT NULL,
    name TEXT NOT NULL,
    node_type TEXT NOT NULL,
    stage_type TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    status TEXT NOT NULL DEFAULT 'operational',
    verification_state TEXT NOT NULL DEFAULT 'unknown',
    source TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    last_verified TIMESTAMPTZ,
    attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
    geom GEOGRAPHY(POINT, 4326)
);

CREATE INDEX IF NOT EXISTS idx_infra_nodes_geom ON infrastructure_nodes USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_nodes_corridor_geo ON infrastructure_nodes (corridor, lat, lng);

CREATE TABLE IF NOT EXISTS infrastructure_edges (
    id TEXT PRIMARY KEY,
    corridor TEXT NOT NULL,
    from_node TEXT NOT NULL REFERENCES infrastructure_nodes(id),
    to_node TEXT NOT NULL REFERENCES infrastructure_nodes(id),
    name TEXT NOT NULL,
    length_m DOUBLE PRECISION NOT NULL,
    slope_pct DOUBLE PRECISION,
    width_cm INTEGER,
    surface TEXT,
    steps_count INTEGER,
    has_ramp BOOLEAN,
    has_tactile BOOLEAN,
    noise_db DOUBLE PRECISION,
    crowd_level INTEGER,
    lighting_score INTEGER,
    verification_state TEXT NOT NULL DEFAULT 'unknown',
    source TEXT NOT NULL,
    confidence DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    last_verified TIMESTAMPTZ,
    attributes JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_edges_corridor ON infrastructure_edges (corridor, from_node, to_node);

-- Column order intentionally matches backend/app/database.py INSERT order:
-- (id, corridor, node_id, edge_id, title, category, description, lat, lng,
--  is_temporary, severity, resolution_status, evidence_status, verification_count,
--  anonymous, image_path, image_analysis, reported_at, expires_at, resolved_at)
CREATE TABLE IF NOT EXISTS barrier_reports (
    id TEXT PRIMARY KEY,
    corridor TEXT NOT NULL,
    node_id TEXT,
    edge_id TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,
    is_temporary BOOLEAN NOT NULL DEFAULT TRUE,
    severity TEXT NOT NULL DEFAULT 'high',
    resolution_status TEXT NOT NULL DEFAULT 'reported',
    evidence_status TEXT NOT NULL DEFAULT 'community_submitted',
    verification_count INTEGER NOT NULL DEFAULT 1,
    anonymous BOOLEAN NOT NULL DEFAULT FALSE,
    image_path TEXT,
    image_analysis JSONB,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    geom GEOGRAPHY(POINT, 4326)
);

CREATE INDEX IF NOT EXISTS idx_barriers_geom ON barrier_reports USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_barriers_corridor_reported ON barrier_reports (corridor, reported_at);
CREATE INDEX IF NOT EXISTS idx_barriers_expiry ON barrier_reports (expires_at);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at);

-- Geospatial cache used by the replaceable Nominatim / Overpass / OSRM adapters.
CREATE TABLE IF NOT EXISTS geo_cache (
    cache_key TEXT PRIMARY KEY,
    payload JSONB NOT NULL,
    cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL DEFAULT 'traveler',
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS accessibility_preferences (
    id TEXT PRIMARY KEY,
    preferences_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS voice_sessions (
    session_id TEXT PRIMARY KEY,
    preferred_language TEXT NOT NULL DEFAULT 'auto',
    detected_language TEXT NOT NULL DEFAULT 'en',
    recording_consent BOOLEAN NOT NULL DEFAULT FALSE,
    store_history BOOLEAN NOT NULL DEFAULT TRUE,
    turns_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- geom maintenance: derive GEOGRAPHY points from (lng, lat) automatically.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION wayora_sync_geom() RETURNS trigger AS $$
BEGIN
    NEW.geom := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_nodes_geom ON infrastructure_nodes;
CREATE TRIGGER trg_nodes_geom
    BEFORE INSERT OR UPDATE OF lat, lng ON infrastructure_nodes
    FOR EACH ROW EXECUTE FUNCTION wayora_sync_geom();

DROP TRIGGER IF EXISTS trg_barriers_geom ON barrier_reports;
CREATE TRIGGER trg_barriers_geom
    BEFORE INSERT OR UPDATE OF lat, lng ON barrier_reports
    FOR EACH ROW EXECUTE FUNCTION wayora_sync_geom();
