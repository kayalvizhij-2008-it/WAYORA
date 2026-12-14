"""Configuration settings for WAYORA backend with environment loading & replaceable endpoints."""

from __future__ import annotations

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT_DIR / ".env", BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "WAYORA Spatial Journey Intelligence API"
    app_version: str = "2.0.0"
    database_url: str = f"sqlite:///{(BASE_DIR / 'wayora.db').as_posix()}"
    upload_dir: str = str(BASE_DIR / "uploads")

    # Replaceable geospatial endpoints (never hardcode a non-replaceable public server)
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    overpass_url: str = "https://overpass-api.de/api/interpreter"
    osrm_url: str = "https://router.project-osrm.org"
    osm_user_agent: str = "WAYORA-Accessibility-Intelligence/2.0 (local-dev)"

    # Google Maps Platform (server-side only). Optional: without it, WAYORA
    # uses the documented OpenStreetMap / Nominatim / Overpass / OSRM fallback.
    google_maps_api_key: str = ""
    mapillary_access_token: str = ""
    kartaview_api_base_url: str = "https://openstreetcam.org"

    # ElevenLabs & Optional LLM Configuration (server-side secrets only)
    elevenlabs_api_key: str = ""
    elevenlabs_base_url: str = "https://api.elevenlabs.io/v1"
    elevenlabs_default_voice_id: str = "JBFqnCBsd6RMkjVDRZzb"
    elevenlabs_tts_model: str = "eleven_multilingual_v2"
    elevenlabs_stt_model: str = "scribe_v1"
    openai_api_key: str = ""
    gemini_api_key: str = ""

    # Supabase (optional). The service-role key stays on the server only and
    # is never sent to the browser.
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Session & Rate Limits
    wayora_session_secret: str = "wayora-local-dev-session-secret"
    voice_rate_limit_per_min: int = 30
    write_rate_limit_per_min: int = 60

    # Geo rate limits and caching
    geo_request_timeout_s: float = 8.0
    nominatim_min_interval_s: float = 1.05
    overpass_min_interval_s: float = 1.2
    overpass_timeout_s: float = 15.0
    # How long to keep waiting for another mirror after an empty answer.
    overpass_empty_grace_s: float = 2.0
    # Hard budget for accessibility evidence on one route request. When it runs
    # out, the route is returned and the missing evidence is stated plainly.
    route_evidence_budget_s: float = 8.0
    nominatim_cache_ttl_s: int = 86400
    overpass_cache_ttl_s: int = 900
    osrm_cache_ttl_s: int = 600
    barrier_poll_default_s: int = 30
    enable_external_geo: bool = True

    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "https://wayora-opal.vercel.app",
    ]


settings = Settings()
