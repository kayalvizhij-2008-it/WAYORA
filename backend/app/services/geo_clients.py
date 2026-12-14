"""Replaceable geospatial API adapters (Nominatim, Overpass API, OSRM) with rate limits, caching & offline fallback."""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from ..config import settings
from ..database import get_geo_cache, list_nodes, set_geo_cache

_last_nominatim_call = 0.0
_nominatim_lock = asyncio.Lock()
_last_overpass_call = 0.0
_overpass_lock = asyncio.Lock()


def _classify_osm_element(tags: dict[str, Any]) -> tuple[str, str]:
    """Return (category, fallback_name) from real OpenStreetMap tags."""
    if tags.get("highway") == "elevator":
        return "elevator", tags.get("name") or "OSM Elevator"
    if tags.get("ramp") or tags.get("ramp:wheelchair"):
        return "ramp", tags.get("name") or "OSM Ramp"
    if tags.get("railway") in ("station", "subway_entrance") or tags.get("public_transport") in (
        "station",
        "platform",
    ):
        return "transit_station", tags.get("name") or "OSM Transit Station"
    if tags.get("entrance") or tags.get("door"):
        return "entrance", tags.get("name") or "OSM Entrance"
    if tags.get("amenity") in ("toilets", "bench", "drinking_water", "hospital", "clinic", "pharmacy"):
        return "facility", tags.get("name") or f"OSM {tags['amenity'].replace('_', ' ').title()}"
    if tags.get("highway") == "crossing" or tags.get("kerb"):
        return "crossing", tags.get("name") or "OSM Road Crossing"
    if tags.get("highway") == "steps":
        return "steps", tags.get("name") or "OSM Steps"
    if tags.get("highway") in ("footway", "pedestrian", "path", "living_street"):
        return "pathway", tags.get("name") or f"OSM {tags['highway'].title()}"
    return "general", tags.get("name") or tags.get("amenity") or "OSM Infrastructure Element"


async def search_places(query: str, corridor: str = "bengaluru-central") -> dict[str, Any]:
    """Search places via Nominatim (rate-limited + cached) with fallback to local corridor gazetteer."""
    q = query.strip()
    local_nodes = list_nodes(corridor)
    local_matches = [
        {
            "id": n["id"],
            "display_name": f"{n['name']} ({corridor.replace('-', ' ').title()})",
            "lat": n["lat"],
            "lng": n["lng"],
            "node_id": n["id"],
            "source": n["source"],
            "verification_state": n["verification_state"],
        }
        for n in local_nodes
        if not q or q.lower() in n["name"].lower() or q.lower() in n["node_type"].lower()
    ]

    if not q or not settings.enable_external_geo:
        return {
            "query": q,
            "provider": "wayora_corridor_gazetteer",
            "results": local_matches,
            "external_used": False,
        }

    cache_key = f"nominatim:{q.lower()}"
    cached = get_geo_cache(cache_key, ttl_s=settings.nominatim_cache_ttl_s)
    if cached is not None:
        return {
            "query": q,
            "provider": "nominatim_cached",
            "results": local_matches + cached,
            "external_used": True,
        }

    global _last_nominatim_call
    async with _nominatim_lock:
        elapsed = time.monotonic() - _last_nominatim_call
        if elapsed < settings.nominatim_min_interval_s:
            await asyncio.sleep(settings.nominatim_min_interval_s - elapsed)
        _last_nominatim_call = time.monotonic()

        try:
            async with httpx.AsyncClient(timeout=settings.geo_request_timeout_s) as client:
                resp = await client.get(
                    f"{settings.nominatim_url.rstrip('/')}/search",
                    params={"q": q, "format": "jsonv2", "limit": 6, "addressdetails": 1},
                    headers={"User-Agent": settings.osm_user_agent},
                )
                resp.raise_for_status()
                raw = resp.json()
                external = [
                    {
                        "id": f"osm-nom-{item.get('place_id')}",
                        "display_name": item.get("display_name", q),
                        "lat": float(item["lat"]),
                        "lng": float(item["lon"]),
                        "node_id": None,
                        "source": "openstreetmap",
                        "verification_state": "unknown",
                    }
                    for item in raw
                ]
                set_geo_cache(cache_key, external)
                return {
                    "query": q,
                    "provider": "openstreetmap_nominatim",
                    "results": local_matches + external,
                    "external_used": True,
                }
        except Exception as exc:
            return {
                "query": q,
                "provider": "wayora_local_fallback",
                "results": local_matches,
                "external_used": False,
                "notice": f"External geocoder unavailable ({type(exc).__name__}); using local corridor index.",
            }


# Public Overpass endpoints, raced in parallel. The main instance regularly
# queues requests for tens of seconds, so a healthy mirror answers first.
# Checked on 2026-12-13: private.coffee answers in under 1 s; mail.ru often
# returns 504; overpass.osm.ch only holds a Switzerland extract, so it is not
# used here (it would answer "no features" for India and look like real data).
OVERPASS_ENDPOINTS: tuple[str, ...] = (
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
)


async def _post_overpass_one(client: httpx.AsyncClient, url: str, query: str) -> dict[str, Any]:
    resp = await client.post(
        url, data={"data": query}, headers={"User-Agent": settings.osm_user_agent}
    )
    resp.raise_for_status()
    payload = resp.json()
    if not isinstance(payload, dict) or "elements" not in payload:
        raise ValueError("Unexpected Overpass response")
    return payload


async def post_overpass(query: str, timeout_s: float | None = None) -> dict[str, Any]:
    """POST an Overpass QL query to every mirror at once and use the first real answer.

    Racing the mirrors (hedged requests) keeps a slow or broken mirror from
    delaying a route by its full timeout. When every mirror refuses (the public
    instances queue and rate-limit hard), one short retry is made, then the
    caller gets an explicit "unavailable" answer instead of invented data.
    """
    endpoints = tuple(dict.fromkeys(OVERPASS_ENDPOINTS + (settings.overpass_url,)))
    timeout = timeout_s or min(max(settings.geo_request_timeout_s, 6.0), settings.overpass_timeout_s)
    empty: dict[str, Any] | None = None
    empty_at = 0.0
    last_exc: Exception | None = None
    async with httpx.AsyncClient(timeout=timeout) as client:
        pending = {asyncio.create_task(_post_overpass_one(client, url, query)) for url in endpoints}
        try:
            while pending:
                # An empty answer may be real. Wait a short grace period for a
                # mirror with data, then stop holding the request open.
                wait_timeout = None
                if empty is not None:
                    wait_timeout = max(0.0, empty_at + settings.overpass_empty_grace_s - time.monotonic())
                done, pending = await asyncio.wait(
                    pending, timeout=wait_timeout, return_when=asyncio.FIRST_COMPLETED
                )
                if not done and empty is not None:
                    break
                for task in done:
                    try:
                        payload = task.result()
                    except Exception as exc:
                        last_exc = exc
                        continue
                    if payload.get("elements"):
                        return payload
                    # A mirror can serve a partial database. Keep the empty
                    # answer as a fallback and wait briefly for real data.
                    if empty is None:
                        empty = payload
                        empty_at = time.monotonic()
        finally:
            for task in pending:
                task.cancel()
            if pending:
                await asyncio.gather(*pending, return_exceptions=True)
    if empty is not None:
        return empty
    # Every mirror refused. Public instances throttle by IP; wait once and retry.
    await asyncio.sleep(1.5)
    async with httpx.AsyncClient(timeout=timeout) as client:
        for url in endpoints:
            try:
                payload = await _post_overpass_one(client, url, query)
                if payload.get("elements"):
                    return payload
            except Exception as exc:
                last_exc = exc
    raise last_exc or RuntimeError("All Overpass endpoints failed")


async def fetch_overpass_accessibility(lat: float, lng: float, radius_m: int = 550) -> dict[str, Any]:
    """Query OpenStreetMap Overpass API for pathways, ramps, elevators, transit stations, entrances,
    public facilities, road crossings, and wheelchair attributes.

    Missing OSM attributes remain explicitly 'unknown' — never assumed accessible.
    """
    cache_key = f"overpass_v2:{round(lat, 3)}:{round(lng, 3)}:{radius_m}"
    cached = get_geo_cache(cache_key, ttl_s=settings.overpass_cache_ttl_s)
    if cached is not None:
        return {
            "provider": "overpass_cached",
            "elements": cached,
            "external_used": True,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
            "attribution": "© OpenStreetMap contributors",
        }

    if not settings.enable_external_geo:
        return {"provider": "disabled", "elements": [], "external_used": False}

    query = f"""
    [out:json][timeout:10];
    (
      node(around:{radius_m},{lat},{lng})["wheelchair"];
      node(around:{radius_m},{lat},{lng})["highway"="elevator"];
      node(around:{radius_m},{lat},{lng})["highway"="crossing"];
      node(around:{radius_m},{lat},{lng})["kerb"];
      node(around:{radius_m},{lat},{lng})["entrance"];
      node(around:{radius_m},{lat},{lng})["railway"~"station|subway_entrance"];
      node(around:{radius_m},{lat},{lng})["public_transport"~"station|platform"];
      node(around:{radius_m},{lat},{lng})["amenity"~"toilets|bench|drinking_water|hospital|clinic|pharmacy"];
      way(around:{radius_m},{lat},{lng})["highway"="steps"];
      way(around:{radius_m},{lat},{lng})["ramp"];
    );
    out center 60;
    """
    global _last_overpass_call
    try:
        # Serialize Overpass traffic with a minimum interval and one retry on transient errors.
        async with _overpass_lock:
            elapsed = time.monotonic() - _last_overpass_call
            if elapsed < settings.overpass_min_interval_s:
                await asyncio.sleep(settings.overpass_min_interval_s - elapsed)
            _last_overpass_call = time.monotonic()

            data = await post_overpass(query)
            normalized = []
            seen_ids: set[str] = set()
            for el in data.get("elements", [])[:60]:
                tags = el.get("tags", {})
                center_obj = el.get("center") or {}
                el_lat = el.get("lat") if el.get("lat") is not None else center_obj.get("lat")
                el_lng = el.get("lon") if el.get("lon") is not None else center_obj.get("lon")
                if el_lat is None or el_lng is None:
                    continue
                eid = f"osm-{el['type']}-{el['id']}"
                if eid in seen_ids:
                    continue
                seen_ids.add(eid)
                category, fallback_name = _classify_osm_element(tags)
                wc = tags.get("wheelchair")
                has_explicit_a11y = any(
                    tags.get(k) for k in ("wheelchair", "kerb", "ramp", "ramp:wheelchair", "tactile_paving")
                ) or tags.get("highway") == "elevator"
                vstate = "community_reported" if has_explicit_a11y else "unknown"
                normalized.append(
                    {
                        "id": eid,
                        "osm_type": el["type"],
                        "category": category,
                        "name": fallback_name,
                        "lat": float(el_lat),
                        "lng": float(el_lng),
                        "wheelchair": wc or "unknown",
                        "ramp": tags.get("ramp") or tags.get("ramp:wheelchair") or "unknown",
                        "kerb": tags.get("kerb") or "unknown",
                        "surface": tags.get("surface") or "unknown",
                        "incline": tags.get("incline") or "unknown",
                        "highway": tags.get("highway") or "unknown",
                        "tactile_paving": tags.get("tactile_paving") or "unknown",
                        "source": "openstreetmap",
                        "verification_state": vstate,
                        "confidence": 0.65 if vstate != "unknown" else 0.25,
                    }
                )
            set_geo_cache(cache_key, normalized)
            return {
                "provider": "openstreetmap_overpass",
                "elements": normalized,
                "external_used": True,
                "fetched_at": datetime.now(timezone.utc).isoformat(),
                "attribution": "© OpenStreetMap contributors",
            }
    except Exception as exc:
        return {
            "provider": "overpass_unavailable",
            "elements": [],
            "external_used": False,
            "notice": f"Overpass API unreachable ({type(exc).__name__}); showing verified local infrastructure only.",
        }


async def fetch_osrm_foot_route(
    orig_lat: float, orig_lng: float, dest_lat: float, dest_lng: float
) -> dict[str, Any]:
    """Fetch baseline road-network pedestrian geometry from configurable OSRM endpoint with caching."""
    if not settings.enable_external_geo:
        return {"external_used": False, "geometry": None}

    cache_key = f"osrm_foot:{round(orig_lat, 4)},{round(orig_lng, 4)}->{round(dest_lat, 4)},{round(dest_lng, 4)}"
    cached = get_geo_cache(cache_key, ttl_s=settings.osrm_cache_ttl_s)
    if cached is not None:
        return {**cached, "cached": True}

    url = (
        f"{settings.osrm_url.rstrip('/')}/route/v1/foot/"
        f"{orig_lng},{orig_lat};{dest_lng},{dest_lat}"
        f"?overview=full&geometries=geojson&steps=true"
    )
    try:
        async with httpx.AsyncClient(timeout=settings.geo_request_timeout_s) as client:
            resp = await client.get(url, headers={"User-Agent": settings.osm_user_agent})
            resp.raise_for_status()
            payload = resp.json()
            routes = payload.get("routes") or []
            if not routes:
                return {"external_used": False, "geometry": None}
            route = routes[0]
            result = {
                "external_used": True,
                "cached": False,
                "distance_m": round(float(route.get("distance", 0)), 1),
                "duration_s": round(float(route.get("duration", 0)), 1),
                "geometry": route["geometry"]["coordinates"],
                "steps": [
                    {
                        "instruction": s.get("name") or s.get("maneuver", {}).get("type", "Walk"),
                        "distance_m": round(float(s.get("distance", 0)), 1),
                    }
                    for leg in route.get("legs", [])
                    for s in leg.get("steps", [])
                ],
                "uncertainty_notice": (
                    "Calculated via OSRM road-network baseline. Kerbs, slopes, stairs, and elevator "
                    "status are NOT verified by OSRM and are treated as UNKNOWN."
                ),
            }
            set_geo_cache(cache_key, result)
            return result
    except Exception:
        return {"external_used": False, "geometry": None}
