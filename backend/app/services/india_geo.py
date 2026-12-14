"""Full-India Geographic Intelligence service covering all 28 States & 8 Union Territories."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from ..data.india_hubs import INDIA_STATE_META
from ..database import list_barriers, list_nodes
from .geo_clients import fetch_overpass_accessibility, search_places

INDEX_PATH = Path(__file__).resolve().parent.parent / "data" / "india_states_geo_index.json"

_GEO_INDEX_CACHE: dict[str, dict[str, Any]] | None = None


def load_india_geo_index() -> dict[str, dict[str, Any]]:
    global _GEO_INDEX_CACHE
    if _GEO_INDEX_CACHE is None:
        if INDEX_PATH.exists():
            _GEO_INDEX_CACHE = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
        else:
            _GEO_INDEX_CACHE = {}
    return _GEO_INDEX_CACHE


def _point_in_bbox(lat: float, lng: float, bbox: list[float]) -> bool:
    if len(bbox) != 4:
        return False
    min_lng, min_lat, max_lng, max_lat = bbox
    return min_lng <= lng <= max_lng and min_lat <= lat <= max_lat


def list_all_india_states() -> dict[str, Any]:
    """Return all 36 States & Union Territories joined with live WAYORA barriers, hubs, and corridors."""
    index = load_india_geo_index()
    all_nodes = list_nodes()
    all_barriers = list_barriers(include_resolved=False)

    states: list[dict[str, Any]] = []
    total_hubs = 0
    for iso_code, geo in sorted(index.items(), key=lambda kv: kv[1]["name"]):
        meta = INDIA_STATE_META.get(iso_code, {})
        bbox = geo["bbox"]
        state_nodes = [n for n in all_nodes if _point_in_bbox(n["lat"], n["lng"], bbox)]
        state_barriers = [b for b in all_barriers if _point_in_bbox(b["lat"], b["lng"], bbox)]
        hubs = [
            {
                **h,
                "iso_code": iso_code,
                "state_name": geo["name"],
                "provenance": "verified_inspection" if h.get("corridor_id") else "curated_civic_reference",
            }
            for h in meta.get("hubs", [])
        ]
        total_hubs += len(hubs)
        states.append(
            {
                "iso_code": iso_code,
                "st_code": geo["st_code"],
                "name": geo["name"],
                "is_ut": geo["is_ut"],
                "admin_type": "Union Territory" if geo["is_ut"] else "State",
                "capital": meta.get("capital", geo["name"]),
                "region": meta.get("region", "India"),
                "languages": meta.get("languages", ["en", "hi"]),
                "bbox": bbox,
                "centroid": geo["centroid"],
                "district_count": geo["district_count"],
                "corridor_id": meta.get("corridor_id"),
                "verified_nodes_count": len([n for n in state_nodes if n["verification_state"] == "verified"]),
                "active_barriers_count": len(state_barriers),
                "hub_count": len(hubs),
                "hubs": hubs,
                "boundary_source": "udit-001/india-maps-data (Census/Survey aligned GeoJSON)",
            }
        )

    return {
        "country": "India",
        "center": [78.9629, 22.5937],
        "zoom": 4.1,
        "states_count": sum(1 for s in states if not s["is_ut"]),
        "ut_count": sum(1 for s in states if s["is_ut"]),
        "total_units": len(states),
        "total_districts": sum(s["district_count"] for s in states),
        "total_hubs": total_hubs,
        "last_updated": datetime.now(timezone.utc).isoformat(),
        "states": states,
    }


async def get_india_state_detail(state_key: str, fetch_live_osm: bool = False) -> dict[str, Any] | None:
    """Resolve state by ISO code (`IN-TN`), census code (`33`), or name/slug, returning districts + live barriers."""
    index = load_india_geo_index()
    key_norm = state_key.strip().lower()

    matched_geo = None
    for iso_code, geo in index.items():
        slug = geo["name"].lower().replace(" ", "-")
        if (
            iso_code.lower() == key_norm
            or geo["st_code"].lower() == key_norm
            or geo["name"].lower() == key_norm
            or slug == key_norm
        ):
            matched_geo = geo
            break

    if not matched_geo:
        return None

    iso_code = matched_geo["iso_code"]
    meta = INDIA_STATE_META.get(iso_code, {})
    bbox = matched_geo["bbox"]
    all_nodes = list_nodes()
    all_barriers = list_barriers(include_resolved=True)
    state_nodes = [n for n in all_nodes if _point_in_bbox(n["lat"], n["lng"], bbox)]
    state_barriers = [b for b in all_barriers if _point_in_bbox(b["lat"], b["lng"], bbox)]

    hubs = [
        {
            **h,
            "iso_code": iso_code,
            "state_name": matched_geo["name"],
            "provenance": "verified_inspection" if h.get("corridor_id") else "curated_civic_reference",
        }
        for h in meta.get("hubs", [])
    ]

    osm_live = None
    if fetch_live_osm:
        anchor_lng, anchor_lat = (
            (hubs[0]["lng"], hubs[0]["lat"]) if hubs else tuple(matched_geo["centroid"])
        )
        osm_live = await fetch_overpass_accessibility(anchor_lat, anchor_lng, radius_m=550)

    return {
        "iso_code": iso_code,
        "st_code": matched_geo["st_code"],
        "name": matched_geo["name"],
        "is_ut": matched_geo["is_ut"],
        "admin_type": "Union Territory" if matched_geo["is_ut"] else "State",
        "capital": meta.get("capital", matched_geo["name"]),
        "region": meta.get("region", "India"),
        "languages": meta.get("languages", ["en", "hi"]),
        "bbox": bbox,
        "centroid": matched_geo["centroid"],
        "district_count": matched_geo["district_count"],
        "districts": matched_geo["districts"],
        "corridor_id": meta.get("corridor_id"),
        "hubs": hubs,
        "nodes": state_nodes,
        "barriers": state_barriers,
        "osm_live": osm_live,
        "last_updated": datetime.now(timezone.utc).isoformat(),
        "data_notice": (
            "State & district boundaries sourced from verified Census/Survey-aligned GeoJSON. "
            "Where physical accessibility tags are unavailable, status stays marked UNKNOWN."
        ),
    }


async def search_india_locations(query: str) -> dict[str, Any]:
    """Search across Indian States/UTs, Districts, WAYORA Hubs, and Nominatim India."""
    q = query.strip()
    ql = q.lower()
    index = load_india_geo_index()
    results: list[dict[str, Any]] = []

    if ql:
        for iso_code, geo in index.items():
            meta = INDIA_STATE_META.get(iso_code, {})
            if ql in geo["name"].lower() or ql in meta.get("capital", "").lower() or ql == iso_code.lower():
                results.append(
                    {
                        "id": f"state-{iso_code}",
                        "kind": "state",
                        "iso_code": iso_code,
                        "display_name": f"{geo['name']} ({'Union Territory' if geo['is_ut'] else 'State'})",
                        "lat": geo["centroid"][1],
                        "lng": geo["centroid"][0],
                        "bbox": geo["bbox"],
                        "corridor_id": meta.get("corridor_id"),
                        "source": "wayora_india_atlas",
                        "verification_state": "verified",
                    }
                )
            for hub in meta.get("hubs", []):
                if ql in hub["name"].lower() or ql in geo["name"].lower():
                    results.append(
                        {
                            "id": hub["id"],
                            "kind": "hub",
                            "iso_code": iso_code,
                            "display_name": f"{hub['name']} · {geo['name']}",
                            "lat": hub["lat"],
                            "lng": hub["lng"],
                            "corridor_id": hub.get("corridor_id"),
                            "source": "curated_civic_reference",
                            "verification_state": hub.get("verification_state", "unknown"),
                        }
                    )
            for dist in geo["districts"]:
                if ql in dist.lower():
                    results.append(
                        {
                            "id": f"dist-{iso_code}-{dist}",
                            "kind": "district",
                            "iso_code": iso_code,
                            "display_name": f"{dist} District · {geo['name']}",
                            "lat": geo["centroid"][1],
                            "lng": geo["centroid"][0],
                            "bbox": geo["bbox"],
                            "source": "wayora_india_atlas",
                            "verification_state": "unknown",
                        }
                    )
                    if len(results) >= 18:
                        break
            if len(results) >= 18:
                break

    nominatim_res = await search_places(f"{q}, India" if q else "", "bengaluru-central")
    ext_places = [
        {
            **r,
            "kind": "place",
        }
        for r in (nominatim_res.get("results") or [])
        if r.get("source") == "openstreetmap"
    ]

    return {
        "query": q,
        "provider": "wayora_india_atlas+nominatim",
        "results": (results[:12] + ext_places[:6]),
        "external_used": bool(ext_places),
        "last_updated": datetime.now(timezone.utc).isoformat(),
    }
