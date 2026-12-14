"""WAYORA Navigation Engine — Google Maps-class, accessibility-first routing.

Data sources (all replaceable and clearly labelled):
- Map tiles: OpenStreetMap / Esri / OpenTopoMap (frontend)
- Place search & reverse geocoding: Nominatim (OpenStreetMap)
- Nearby accessibility facilities: Overpass API (OpenStreetMap)
- Route geometry & steps: OSRM public demo server

No live traffic is available from these providers. Traffic is therefore reported
as unavailable instead of being fabricated. Google Maps Platform credentials are
not configured; when they are, `google_configured` flips and the notice changes.

Accessibility classification never claims a route is fully accessible: slope,
surface and footpath width are usually absent from OpenStreetMap, so they stay
explicitly unknown.
"""

from __future__ import annotations

import asyncio
import math
import re
import time
from typing import Any, Optional

import httpx

from ..config import settings
from ..database import get_geo_cache, list_barriers, set_geo_cache
from .geo_clients import fetch_overpass_accessibility, post_overpass
from .voice_assistant import SUPPORTED_LANGUAGES, detect_language

_nominatim_lock = asyncio.Lock()
_last_nominatim_call = 0.0

_EARTH_M = 6371000.0


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * _EARTH_M * math.asin(math.sqrt(max(0.0, min(1.0, a))))


def point_to_segment_m(
    lat: float, lng: float, a: tuple[float, float], b: tuple[float, float]
) -> float:
    """Approximate metres from a point to a segment using a local equirectangular projection."""
    lat0 = math.radians((a[1] + b[1]) / 2)
    mx = math.cos(lat0) * _EARTH_M * math.pi / 180
    my = _EARTH_M * math.pi / 180
    px, py = math.radians(lng) * mx, math.radians(lat) * my
    ax, ay = math.radians(a[0]) * mx, math.radians(a[1]) * my
    bx, by = math.radians(b[0]) * mx, math.radians(b[1]) * my
    vx, vy = bx - ax, by - ay
    wx, wy = px - ax, py - ay
    seg_len2 = vx * vx + vy * vy
    t = 0.0 if seg_len2 == 0 else max(0.0, min(1.0, (wx * vx + wy * vy) / seg_len2))
    dx, dy = px - (ax + t * vx), py - (ay + t * vy)
    return math.hypot(dx, dy)


def distance_to_polyline_m(lat: float, lng: float, coords: list[list[float]]) -> float:
    best = float("inf")
    for i in range(len(coords) - 1):
        a = (float(coords[i][0]), float(coords[i][1]))
        b = (float(coords[i + 1][0]), float(coords[i + 1][1]))
        best = min(best, point_to_segment_m(lat, lng, a, b))
    if best == float("inf") and coords:
        c = coords[0]
        best = haversine_m(lat, lng, float(c[1]), float(c[0]))
    return best


def _clean_name(display_name: str, fallback: str = "Place") -> str:
    parts = [p.strip() for p in display_name.split(",") if p.strip()]
    return parts[0] if parts else fallback


def _cached(key: str, ttl: int) -> Any:
    try:
        return get_geo_cache(key, ttl_s=ttl)
    except Exception:
        return None


def _store(key: str, value: Any) -> None:
    try:
        set_geo_cache(key, value)
    except Exception:
        pass


async def _nominatim_get(path: str, params: dict[str, Any]) -> Any:
    global _last_nominatim_call
    async with _nominatim_lock:
        elapsed = time.monotonic() - _last_nominatim_call
        if elapsed < settings.nominatim_min_interval_s:
            await asyncio.sleep(settings.nominatim_min_interval_s - elapsed)
        _last_nominatim_call = time.monotonic()
        async with httpx.AsyncClient(timeout=settings.geo_request_timeout_s) as client:
            resp = await client.get(
                f"{settings.nominatim_url.rstrip('/')}{path}",
                params=params,
                headers={"User-Agent": settings.osm_user_agent},
            )
            resp.raise_for_status()
            return resp.json()


async def search_places_nav(
    query: str, near: Optional[tuple[float, float]] = None, limit: int = 8
) -> dict[str, Any]:
    """Search real places with Nominatim, biased to India and the current map view."""
    q = query.strip()
    if not q:
        return {"query": q, "provider": "empty", "results": [], "notice": "Type a place to search."}

    cache_key = f"nav_geocode:{q.lower()}:{round(near[0], 2) if near else ''}:{round(near[1], 2) if near else ''}"
    cached = _cached(cache_key, 86400)
    if isinstance(cached, dict):
        return cached

    results: list[dict[str, Any]] = []
    # WAYORA's own India index (states, districts, curated accessibility hubs) first.
    try:
        from .india_geo import search_india_locations

        local = await search_india_locations(q)
        for item in (local.get("results") or [])[:4]:
            results.append(
                {
                    "id": item.get("id") or f"wayora-{len(results)}",
                    "name": _clean_name(item.get("display_name") or q),
                    "display_name": item.get("display_name") or q,
                    "lat": float(item["lat"]),
                    "lng": float(item["lng"]),
                    "category": item.get("kind") or "place",
                    "source": "wayora_india_index",
                    "verification_state": item.get("verification_state") or "unknown",
                }
            )
    except Exception:
        pass

    if not settings.enable_external_geo:
        payload = {
            "query": q,
            "provider": "wayora_local_only",
            "results": results,
            "external_used": False,
            "notice": "External geocoder disabled in settings.",
        }
        return payload

    params: dict[str, Any] = {
        "q": q,
        "format": "jsonv2",
        "limit": limit,
        "addressdetails": 1,
        "countrycodes": "in",
    }
    if near:
        # 0.6 degree (~65 km) viewbox bias, without excluding matches outside it.
        d = 0.6
        params["viewbox"] = f"{near[1] - d},{near[0] + d},{near[1] + d},{near[0] - d}"

    try:
        raw = await _nominatim_get("/search", params)
        seen = {r["display_name"] for r in results}
        for item in raw:
            display = item.get("display_name", q)
            if display in seen:
                continue
            seen.add(display)
            results.append(
                {
                    "id": f"osm-{item.get('place_id')}",
                    "name": item.get("name") or _clean_name(display),
                    "display_name": display,
                    "lat": float(item["lat"]),
                    "lng": float(item["lon"]),
                    "category": item.get("type") or item.get("class") or "place",
                    "source": "openstreetmap_nominatim",
                    "verification_state": "unknown",
                }
            )
    except Exception as exc:
        payload = {
            "query": q,
            "provider": "wayora_local_fallback",
            "results": results,
            "external_used": False,
            "notice": f"Live place search unavailable ({type(exc).__name__}). Showing WAYORA's India index.",
        }
        if results:
            return payload
        return payload

    payload = {
        "query": q,
        "provider": "openstreetmap_nominatim",
        "results": results[: limit + 4],
        "external_used": True,
        "attribution": "Search data © OpenStreetMap contributors (Nominatim)",
    }
    _store(cache_key, payload)
    return payload


async def reverse_geocode(lat: float, lng: float) -> dict[str, Any]:
    key = f"nav_reverse:{round(lat, 5)}:{round(lng, 5)}"
    cached = _cached(key, 86400)
    if isinstance(cached, dict):
        return cached
    payload: dict[str, Any] = {
        "lat": lat,
        "lng": lng,
        "display_name": None,
        "provider": "unavailable",
        "notice": "Reverse geocoding unavailable.",
    }
    if settings.enable_external_geo:
        try:
            raw = await _nominatim_get(
                "/reverse", {"format": "jsonv2", "lat": lat, "lon": lng, "zoom": 18, "addressdetails": 1}
            )
            payload = {
                "lat": lat,
                "lng": lng,
                "display_name": raw.get("display_name"),
                "name": raw.get("name") or _clean_name(raw.get("display_name") or "Dropped pin"),
                "provider": "openstreetmap_nominatim",
                "address": raw.get("address") or {},
            }
            _store(key, payload)
        except Exception as exc:
            payload["notice"] = f"Reverse geocoding failed ({type(exc).__name__})."
    return payload


_CATEGORY_SELECTORS: dict[str, list[str]] = {
    "hospital": ['node["amenity"~"hospital|clinic"]'],
    "pharmacy": ['node["amenity"="pharmacy"]'],
    "toilets": ['node["amenity"="toilets"]'],
    "transit": [
        'node["railway"~"station|halt|subway_entrance"]',
        'node["public_transport"~"station|platform"]',
    ],
    "ramp": ['node["ramp"]', 'way["ramp"]'],
    "elevator": ['node["highway"="elevator"]', 'way["highway"="elevator"]'],
    "rest": ['node["amenity"~"bench|shelter"]'],
    "atm": ['node["amenity"~"atm|bank"]'],
    "park": ['way["leisure"="park"]', 'node["leisure"="park"]'],
    "school": ['node["amenity"~"school|college|university"]'],
    "restaurant": ['node["amenity"~"restaurant|cafe|fast_food"]'],
    "hotel": ['node["tourism"~"hotel|guest_house|hostel"]'],
    "government": ['node["office"="government"]', 'way["office"="government"]'],
    "crossing": ['node["highway"="crossing"]', 'node["kerb"]'],
    "parking": ['node["amenity"="parking"]["wheelchair"]', 'way["amenity"="parking"]["wheelchair"]'],
    "all": [
        'node["amenity"~"hospital|clinic|pharmacy|toilets|bench|shelter|atm|bank"]',
        'node["highway"~"elevator|crossing"]',
        'node["railway"~"station|subway_entrance"]',
        'node["wheelchair"]',
        'node["kerb"]',
        'node["ramp"]',
    ],
}


async def nearby_places(
    lat: float, lng: float, category: str = "all", radius_m: int = 1200
) -> dict[str, Any]:
    category = category if category in _CATEGORY_SELECTORS else "all"
    radius_m = max(200, min(5000, int(radius_m)))
    key = f"nav_nearby:{category}:{round(lat, 3)}:{round(lng, 3)}:{radius_m}"
    cached = _cached(key, 900)
    if isinstance(cached, dict):
        return cached

    if not settings.enable_external_geo:
        return {
            "provider": "disabled",
            "category": category,
            "places": [],
            "external_used": False,
            "notice": "External places disabled in settings.",
        }

    selectors = "".join(f"{s}(around:{radius_m},{lat},{lng});" for s in _CATEGORY_SELECTORS[category])
    query = f"[out:json][timeout:15];({selectors});out center 80;"
    try:
        data = await post_overpass(query)
        places: list[dict[str, Any]] = []
        for el in data.get("elements", []):
            tags = el.get("tags") or {}
            center = el.get("center") or {}
            plat = el.get("lat", center.get("lat"))
            plng = el.get("lon", center.get("lon"))
            if plat is None or plng is None:
                continue
            amenity = tags.get("amenity") or tags.get("railway") or tags.get("highway") or tags.get("tourism")
            places.append(
                {
                    "id": f"osm-{el.get('type')}-{el.get('id')}",
                    "name": tags.get("name") or (amenity or "OpenStreetMap place").replace("_", " ").title(),
                    "category": amenity or "place",
                    "lat": float(plat),
                    "lng": float(plng),
                    "wheelchair": tags.get("wheelchair") or "unknown",
                    "ramp": tags.get("ramp") or tags.get("ramp:wheelchair") or "unknown",
                    "kerb": tags.get("kerb") or "unknown",
                    "surface": tags.get("surface") or "unknown",
                    "incline": tags.get("incline") or "unknown",
                    "tactile_paving": tags.get("tactile_paving") or "unknown",
                    "source": "openstreetmap_overpass",
                    "verification_state": "community_reported"
                    if any(tags.get(k) for k in ("wheelchair", "ramp", "kerb", "highway"))
                    else "unknown",
                }
            )
        payload = {
            "provider": "openstreetmap_overpass",
            "category": category,
            "places": places,
            "external_used": True,
            "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "attribution": "© OpenStreetMap contributors",
        }
        if places:
            # Do not cache empty answers: a mirror may have answered from a
            # partial database, and a later retry should get real results.
            _store(key, payload)
        return payload
    except Exception as exc:
        return {
            "provider": "overpass_unavailable",
            "category": category,
            "places": [],
            "external_used": False,
            "notice": f"Nearby places unavailable ({type(exc).__name__}).",
        }


def _osrm_instruction(maneuver: dict[str, Any], name: str) -> str:
    kind = maneuver.get("type", "")
    mod = maneuver.get("modifier", "")
    road = f" onto {name}" if name else ""
    if kind == "depart":
        return f"Head out{' on ' + name if name else ''}"
    if kind == "arrive":
        return "Arrive at your destination"
    if kind == "turn":
        return f"Turn {mod}{road}"
    if kind == "new name":
        return f"Continue{' on ' + name if name else ''}"
    if kind == "continue":
        return f"Continue {mod}{road}".replace("  ", " ")
    if kind == "merge":
        return f"Merge {mod}{road}"
    if kind == "fork":
        return f"Keep {mod}{road}"
    if kind == "end of road":
        return f"Turn {mod}{road}"
    if kind == "roundabout" or kind == "rotary":
        exit_no = maneuver.get("exit")
        return f"Enter the roundabout{', take exit ' + str(exit_no) if exit_no else ''}{road}"
    if kind == "on ramp":
        return f"Take the ramp{road}"
    if kind == "off ramp":
        return f"Take the exit{road}"
    if kind == "notification":
        return f"Continue{road}"
    return f"Continue {mod}{road}".strip()


def localized_navigation_instruction(
    instruction: str,
    maneuver: str | None,
    modifier: str | None,
    name: str,
    language: str,
    distance_m: float = 0,
) -> str:
    """Translate OSRM manoeuvres using a controlled template, never free-form AI."""
    road = f" {name}" if name else ""
    modifier = (modifier or "").lower()
    distance = round(distance_m)
    if language == "ta":
        if maneuver == "arrive":
            return "நீங்கள் உங்கள் சேரிடத்தை அடைந்துவிட்டீர்கள்."
        if maneuver == "depart":
            return f"வெளியே தொடங்குங்கள்{road}"
        if maneuver == "turn" or maneuver == "end of road":
            return f"{'இடது' if modifier == 'left' else 'வலது' if modifier == 'right' else 'அடுத்து'} திரும்புங்கள்{road}"
        if maneuver == "roundabout" or maneuver == "rotary":
            return f"வட்டச்சந்தில் நுழைந்து, அங்கிருந்து தொடருங்கள்{road}"
        if maneuver == "fork":
            return f"{'இடது' if modifier == 'left' else 'வலது' if modifier == 'right' else 'நேர்'} பக்கத்தில் தொடருங்கள்{road}"
        if distance >= 100:
            return f"{distance} மீட்டருக்கு தொடர்ந்து செல்லுங்கள்{road}"
        return f"நேராக தொடர்ந்து செல்லுங்கள்{road}"
    if language == "hi":
        if maneuver == "arrive":
            return "आप अपने गंतव्य पर पहुँच गए हैं।"
        if maneuver == "depart":
            return f"यात्रा शुरू करें{road}"
        if maneuver == "turn" or maneuver == "end of road":
            side = "बाएँ" if modifier == "left" else "दाएँ" if modifier == "right" else "आगे"
            return f"{side} मुड़ें{road}"
        if maneuver == "roundabout" or maneuver == "rotary":
            return f"गोलचक्कर में प्रवेश करें और आगे बढ़ें{road}"
        if maneuver == "fork":
            side = "बाएँ" if modifier == "left" else "दाएँ" if modifier == "right" else "सीधे"
            return f"{side} तरफ जारी रखें{road}"
        if distance >= 100:
            return f"{distance} मीटर तक सीधे जाएँ{road}"
        return f"सीधे जारी रखें{road}"
    if distance >= 100:
        return f"In {distance} metres, {instruction}"
    return instruction


async def _request_osrm(
    origin: tuple[float, float],
    destination: tuple[float, float],
    mode: str,
    alternatives: int,
    waypoints: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    profile = {"walking": "foot", "cycling": "bike", "driving": "driving", "transit": "foot"}.get(mode, "foot")
    waypoint_pairs = [(float(p["lat"]), float(p["lng"])) for p in (waypoints or [])]
    route_points = [origin, *waypoint_pairs, destination]
    route_key = ";".join(
        f"{round(lat, 4)},{round(lng, 4)}" for lat, lng in route_points
    )
    cache_key = f"nav_route:{profile}:{route_key}:{alternatives}"
    cached = _cached(cache_key, settings.osrm_cache_ttl_s)
    if isinstance(cached, dict):
        cached = {**cached, "cached": True}
        return cached

    if not settings.enable_external_geo:
        return {
            "provider": "disabled",
            "routes": [],
            "external_used": False,
            "notice": "External routing is disabled in server settings.",
        }

    osrm_coords = ";".join(f"{lng},{lat}" for lat, lng in route_points)
    url = (
        f"{settings.osrm_url.rstrip('/')}/route/v1/{profile}/{osrm_coords}"
        f"?overview=full&geometries=geojson&steps=true&alternatives={max(1, min(3, alternatives))}"
    )
    try:
        async with httpx.AsyncClient(timeout=max(settings.geo_request_timeout_s, 12.0)) as client:
            resp = await client.get(url, headers={"User-Agent": settings.osm_user_agent})
            resp.raise_for_status()
            payload = resp.json()
        raw_routes = payload.get("routes") or []
        if not raw_routes:
            return {
                "provider": "osrm",
                "routes": [],
                "external_used": True,
                "notice": "No route found between these points. Try another travel mode.",
            }
        routes: list[dict[str, Any]] = []
        for idx, raw in enumerate(raw_routes):
            steps: list[dict[str, Any]] = []
            for leg in raw.get("legs", []):
                for step in leg.get("steps", []):
                    maneuver = step.get("maneuver") or {}
                    name = step.get("name") or step.get("ref") or ""
                    english = _osrm_instruction(maneuver, name)
                    distance_m = round(float(step.get("distance") or 0), 1)
                    steps.append(
                        {
                            "instruction": english,
                            "instruction_tamil": localized_navigation_instruction(
                                english, maneuver.get("type"), maneuver.get("modifier"), name, "ta", distance_m
                            ),
                            "instruction_hindi": localized_navigation_instruction(
                                english, maneuver.get("type"), maneuver.get("modifier"), name, "hi", distance_m
                            ),
                            "maneuver": maneuver.get("type"),
                            "modifier": maneuver.get("modifier"),
                            "name": name,
                            "distance_m": round(float(step.get("distance") or 0), 1),
                            "duration_s": round(float(step.get("duration") or 0), 1),
                            "location": maneuver.get("location"),
                            "geometry": (step.get("geometry") or {}).get("coordinates") or [],
                        }
                    )
            routes.append(
                {
                    "id": f"route-{idx}",
                    "distance_m": round(float(raw.get("distance") or 0), 1),
                    "duration_s": round(float(raw.get("duration") or 0), 1),
                    "geometry": (raw.get("geometry") or {}).get("coordinates") or [],
                    "steps": steps,
                    "mode": mode,
                }
            )
        result = {
            "provider": "osrm_public_demo",
            "profile": profile,
            "routes": routes[:3],
            "external_used": True,
            "cached": False,
            "attribution": "Routing © OSRM / OpenStreetMap contributors",
            "notice": "Route geometry and turn steps are calculated by OSRM. Public OSRM does not supply live traffic.",
        }
        _store(cache_key, result)
        return result
    except Exception as exc:
        return {
            "provider": "osrm_unavailable",
            "routes": [],
            "external_used": False,
            "notice": f"Routing service unavailable ({type(exc).__name__}). Check the network or OSRM_URL.",
        }


def _sample_points(coords: list[list[float]], count: int) -> list[tuple[float, float]]:
    if not coords:
        return []
    points: list[tuple[float, float]] = []
    for i in range(count):
        fraction = i / max(1, count - 1)
        idx = min(len(coords) - 1, int(round(fraction * (len(coords) - 1))))
        c = coords[idx]
        points.append((float(c[1]), float(c[0])))
    return points


def _nearby_barriers(coords: list[list[float]], max_m: float = 40.0) -> list[dict[str, Any]]:
    if not coords:
        return []
    try:
        active = list_barriers(None, include_resolved=False)
    except Exception:
        return []
    hits: list[dict[str, Any]] = []
    for b in active:
        try:
            d = distance_to_polyline_m(float(b["lat"]), float(b["lng"]), coords)
        except Exception:
            continue
        if d <= max_m:
            hits.append(
                {
                    "id": b.get("id"),
                    "title": b.get("title"),
                    "category": b.get("category"),
                    "severity": b.get("severity"),
                    "lat": b.get("lat"),
                    "lng": b.get("lng"),
                    "distance_m": round(d, 1),
                    "verification": b.get("evidence_status"),
                    "reported_at": b.get("reported_at"),
                }
            )
    hits.sort(key=lambda x: (x["severity"] != "critical", x.get("distance_m") or 0))
    return hits


def _accessibility_evaluation(
    route: dict[str, Any],
    profile: dict[str, Any],
    near_barriers: list[dict[str, Any]],
    evidence: list[dict[str, Any]],
) -> dict[str, Any]:
    reasons: list[str] = []
    missing: list[str] = []
    sources: list[dict[str, Any]] = []

    barrier_hits = [b for b in near_barriers if b.get("severity") in ("critical", "high")]
    if barrier_hits:
        reasons.append(
            f"{len(barrier_hits)} active community barrier report(s) on or within 40 m of this route."
        )
    elif near_barriers:
        reasons.append(f"{len(near_barriers)} lower-severity community report(s) near this route.")

    ramps = [e for e in evidence if e.get("category") == "ramp"]
    elevators = [e for e in evidence if e.get("category") == "elevator"]
    entrances = [e for e in evidence if e.get("category") == "entrance"]
    toilets = [e for e in evidence if e.get("category") == "facility" and "toilet" in str(e.get("name", "")).lower()]
    crossings = [e for e in evidence if e.get("category") == "crossing"]
    steps = [e for e in evidence if e.get("category") == "steps" or "steps" in str(e.get("name", "")).lower()]

    if ramps:
        sources.append(
            {"source": "OpenStreetMap tags", "detail": f"{len(ramps)} ramp(s) mapped near the route", "count": len(ramps)}
        )
    if elevators:
        sources.append(
            {
                "source": "OpenStreetMap tags",
                "detail": f"{len(elevators)} elevator(s) mapped near the route",
                "count": len(elevators),
            }
        )
    if crossings:
        sources.append(
            {
                "source": "OpenStreetMap tags",
                "detail": f"{len(crossings)} road crossing(s) mapped near the route",
                "count": len(crossings),
            }
        )
    if toilets:
        sources.append({"source": "OpenStreetMap tags", "detail": "Accessible toilet mapped nearby", "count": len(toilets)})
    if barrier_hits:
        sources.append(
            {"source": "WAYORA community reports", "detail": f"{len(barrier_hits)} active barrier report(s)", "count": len(barrier_hits)}
        )

    # Critical information that these providers do not supply.
    missing.extend(
        [
            "Continuous footpath width",
            "Surface condition along the whole route",
            "Gradient / slope profile",
            "Verified step-free continuity at every crossing",
            "Live traffic conditions",
        ]
    )
    if not crossings:
        missing.append("Signalised crossing locations")

    require_step_free = bool(profile.get("requires_step_free") or profile.get("avoid_stairs"))
    if require_step_free:
        if steps:
            reasons.append(f"{len(steps)} step/stairs feature(s) mapped near this route. Step-free continuity is not verified.")
        else:
            reasons.append("No stairs are mapped near this route, but step-free continuity is not fully verified.")
        if not (ramps or elevators):
            reasons.append("No ramp or elevator is mapped near this route.")

    if profile.get("needs_rest_stops"):
        reasons.append("Rest-stop spacing is checked only from mapped benches and shelters; coverage is incomplete.")

    if barrier_hits:
        classification = "known_barrier"
        label = "Known accessibility barrier"
        score = max(0, 25 - len(barrier_hits) * 5)
    elif (ramps or elevators) and not (require_step_free and steps):
        classification = "partially_accessible"
        label = "Partially accessible — mapped evidence found"
        score = min(78, 52 + len(ramps) * 4 + len(elevators) * 4)
    elif evidence:
        classification = "partially_accessible"
        label = "Partially accessible — limited evidence"
        score = 48
    else:
        classification = "incomplete"
        label = "Accessibility information incomplete"
        score = 30
        reasons.append("No accessibility tags were found near this route.")

    if not reasons:
        reasons.append("Accessibility evidence is limited to OpenStreetMap tags and WAYORA community reports.")
    reasons.append("Slope, surface and footpath width are unknown unless separately verified, so this route is never marked fully accessible.")

    return {
        "classification": classification,
        "label": label,
        "score": score,
        "reasons": reasons[:6],
        "evidence_sources": sources,
        "missing_information": missing,
        "reports_nearby": near_barriers[:6],
        "community_verified": False,
        "official_dataset": False,
    }


ROUTE_STRATEGIES = ("shortest", "most_accessible", "safest", "balanced")


def _route_strategy_scores(route: dict[str, Any]) -> dict[str, float]:
    """Transparent scores used to rank routes for each strategy."""
    accessibility = route.get("accessibility") or {}
    base = float(accessibility.get("score") or 0)
    reports = accessibility.get("reports_nearby") or []
    serious = [r for r in reports if r.get("severity") in ("critical", "high")]
    distance = float(route.get("distance_m") or 0)
    duration = float(route.get("duration_s") or 0)
    return {
        # Shortest: pure distance order.
        "shortest": distance,
        # Accessible: mapped evidence first, then fewer known barriers.
        "accessibility": base - 8 * len(serious),
        # Safest: barriers weigh most, then evidence, then shorter walks.
        "safety": base - 20 * len(serious) - 4 * len(reports) - distance / 5000.0,
        "duration": duration,
    }


def _apply_strategy(enriched: list[dict[str, Any]], strategy: str) -> list[dict[str, Any]]:
    """Order routes for the requested strategy and explain the choice."""
    if not enriched:
        return enriched
    for route in enriched:
        route["strategy_scores"] = {
            key: round(value, 1) for key, value in _route_strategy_scores(route).items()
        }

    if strategy == "shortest":
        ordered = sorted(enriched, key=lambda r: (r["distance_m"], r["duration_s"]))
        reason = "Shortest walking distance. Accessibility evidence is shown but it did not affect the order."
    elif strategy == "most_accessible":
        ordered = sorted(
            enriched,
            key=lambda r: (-r["strategy_scores"]["accessibility"], r["duration_s"]),
        )
        reason = (
            "Ordered by mapped accessibility evidence: ramps, elevators, kerb cuts and crossings "
            "minus known barriers. Missing data lowers the score; it never counts as accessible."
        )
    elif strategy == "safest":
        ordered = sorted(
            enriched,
            key=lambda r: (-r["strategy_scores"]["safety"], r["strategy_scores"]["accessibility"]),
        )
        reason = (
            "Ordered by active community barrier reports first, then mapped accessibility evidence, "
            "then distance. Traffic is not available, so safety is not a live-traffic claim."
        )
    else:
        ordered = sorted(enriched, key=lambda r: (-r["accessibility_rank"], r["duration_s"]))
        reason = "Balanced order: accessibility class first, then travel time."

    for index, route in enumerate(ordered):
        route["title"] = "Recommended route" if index == 0 else f"Alternative {index}"
        route["is_recommended"] = index == 0
        route["choice_reason"] = reason if index == 0 else "Alternative route for comparison."
    return ordered


async def compute_navigation_routes(
    origin: dict[str, Any],
    destination: dict[str, Any],
    mode: str = "walking",
    alternatives: int = 3,
    profile: Optional[dict[str, Any]] = None,
    strategy: str = "balanced",
    waypoints: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    profile = profile or {}
    strategy = strategy if strategy in ROUTE_STRATEGIES else "balanced"
    o = (float(origin["lat"]), float(origin["lng"]))
    d = (float(destination["lat"]), float(destination["lng"]))
    result = await _request_osrm(o, d, mode, alternatives, waypoints=waypoints)

    routes = result.get("routes") or []
    if not routes:
        return {
            **result,
            "origin": origin,
            "destination": destination,
            "mode": mode,
            "routes": [],
            "traffic": _traffic_status(mode),
            "providers": _provider_status(),
        }

    # Gather real accessibility evidence around the start, middle and end of the route.
    main = routes[0]
    # One sample covers a short route inside the 450 m evidence radius; longer
    # routes need evidence at more points along the way.
    distance = main["distance_m"]
    sample_count = 3 if distance > 1800 else 2 if distance > 900 else 1
    samples = _sample_points(main["geometry"], sample_count)
    samples = list(dict.fromkeys((round(lat, 4), round(lng, 4)) for lat, lng in samples))
    evidence_timed_out = False
    try:
        evidence_lists = await asyncio.wait_for(
            asyncio.gather(
                *[fetch_overpass_accessibility(lat, lng, radius_m=450) for lat, lng in samples],
                return_exceptions=True,
            ),
            timeout=settings.route_evidence_budget_s,
        )
    except asyncio.TimeoutError:
        # Never hold a finished route hostage to a slow public API.
        evidence_lists = []
        evidence_timed_out = True
    evidence: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for item in evidence_lists:
        if isinstance(item, Exception):
            continue
        for el in item.get("elements", []) or []:
            eid = str(el.get("id"))
            if eid in seen_ids:
                continue
            seen_ids.add(eid)
            evidence.append(el)

    enriched: list[dict[str, Any]] = []
    for idx, route in enumerate(routes):
        near_barriers = _nearby_barriers(route["geometry"])
        accessibility = _accessibility_evaluation(route, profile, near_barriers, evidence)
        accessible_rank = {"known_barrier": 0, "incomplete": 1, "partially_accessible": 2}.get(
            accessibility["classification"], 0
        )
        # Rank by safety first, then duration: accessibility is the central intelligence.
        enriched.append(
            {
                **route,
                "title": "Recommended route" if idx == 0 else f"Alternative {idx}",
                "summary": "Calculated road-network route with OSM accessibility evidence.",
                "accessibility": accessibility,
                "accessibility_rank": accessible_rank,
                "traffic": _traffic_status(mode),
            }
        )

    enriched = _apply_strategy(enriched, strategy)

    return {
        **result,
        "strategy": strategy,
        "strategy_reason": enriched[0].get("choice_reason") if enriched else None,
        "strategies": [
            {"id": "balanced", "label": "Balanced"},
            {"id": "most_accessible", "label": "Most accessible"},
            {"id": "safest", "label": "Safest available"},
            {"id": "shortest", "label": "Shortest"},
        ],
        "origin": {**origin, "lat": o[0], "lng": o[1]},
        "destination": {**destination, "lat": d[0], "lng": d[1]},
        "mode": mode,
        "routes": enriched,
        "traffic": _traffic_status(mode),
        "providers": _provider_status(),
        "evidence_elements_considered": len(evidence),
        "evidence_timed_out": evidence_timed_out,
        "notice": (
            "Accessibility evidence timed out; the route is shown with incomplete accessibility data."
            if evidence_timed_out
            else (result.get("notice") or "")
        )
        + (
            " Transit mode on the OSRM fallback uses pedestrian segments only — no timetable, fare, or live departure data is available."
            if mode == "transit"
            else ""
        ),
    }


def _traffic_status(mode: str) -> dict[str, Any]:
    return {
        "available": False,
        "mode": mode,
        "reason": "Live traffic needs Google Routes API (or another traffic provider). No key is configured, and public OSRM does not provide live traffic.",
        "duration_in_traffic_s": None,
    }


def _provider_status() -> dict[str, Any]:
    google = bool(getattr(settings, "google_maps_api_key", "").strip())
    return {
        "google_maps_configured": google,
        "map_tiles": "openstreetmap_esri_opentopomap",
        "geocoding": "nominatim_openstreetmap",
        "places": "overpass_openstreetmap",
        "routing": "osrm_public_demo",
        "traffic": "unavailable",
        "notice": (
            "Google Maps Platform is configured server-side."
            if google
            else "Development fallback active: OpenStreetMap tiles, Nominatim search, Overpass places and OSRM routes. Google Maps Platform key is not configured."
        ),
    }


async def nearby_street_imagery(
    lat: float,
    lng: float,
    radius_m: int = 150,
) -> dict[str, Any]:
    """Return licensed community street imagery metadata when a provider is configured."""
    radius_m = max(20, min(1000, int(radius_m)))
    if not settings.enable_external_geo:
        return {
            "provider": "disabled",
            "images": [],
            "external_used": False,
            "notice": "External street imagery is disabled in server settings.",
        }
    token = settings.mapillary_access_token.strip()
    if not token:
        return {
            "provider": "mapillary",
            "images": [],
            "external_used": False,
            "notice": "Street imagery is unavailable. Set MAPILLARY_ACCESS_TOKEN to enable Mapillary coverage.",
        }

    radius = radius_m / 111_320.0
    bbox = f"{lng - radius},{lat - radius},{lng + radius},{lat + radius}"
    params = {
        "access_token": token,
        "bbox": bbox,
        "fields": "id,thumb_1024_url,captured_at,geometry,compass_angle,is_pano",
        "limit": 12,
    }
    try:
        async with httpx.AsyncClient(timeout=settings.geo_request_timeout_s) as client:
            response = await client.get("https://graph.mapillary.com/images", params=params)
            response.raise_for_status()
            raw = response.json().get("data") or []
        images = []
        for item in raw:
            geometry = item.get("geometry") or {}
            coordinates = geometry.get("coordinates") or []
            if len(coordinates) < 2:
                continue
            captured = item.get("captured_at")
            captured_at = None
            if isinstance(captured, int):
                try:
                    captured_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(captured / 1000))
                except Exception:
                    captured_at = None
            images.append(
                {
                    "id": str(item.get("id")),
                    "image_url": item.get("thumb_1024_url"),
                    "lat": float(coordinates[1]),
                    "lng": float(coordinates[0]),
                    "captured_at": captured_at,
                    "is_pano": bool(item.get("is_pano")),
                    "source": "mapillary",
                    "attribution": "© Mapillary contributors",
                    "license_notice": "Use subject to Mapillary terms and attribution requirements.",
                    "analysis_status": "not_performed",
                    "detections": [],
                }
            )
        return {
            "provider": "mapillary",
            "images": images,
            "external_used": True,
            "attribution": "© Mapillary contributors",
            "notice": None if images else "No Mapillary street imagery was returned near this location.",
        }
    except Exception as exc:
        return {
            "provider": "mapillary",
            "images": [],
            "external_used": False,
            "notice": f"Street imagery unavailable ({type(exc).__name__}).",
        }


def nearby_reports(lat: float, lng: float, radius_m: float = 3000) -> dict[str, Any]:
    try:
        active = list_barriers(None, include_resolved=False)
    except Exception:
        active = []
    reports = []
    for b in active:
        dist = haversine_m(lat, lng, float(b["lat"]), float(b["lng"]))
        if dist <= radius_m:
            reports.append({**b, "distance_m": round(dist, 1)})
    reports.sort(key=lambda r: r["distance_m"])
    return {
        "provider": "wayora_community",
        "count": len(reports),
        "barriers": reports,
        "attribution": "WAYORA community + authority verification records",
    }


# ---------------------------------------------------------------------------
# Multilingual navigation voice command parser
# ---------------------------------------------------------------------------

_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "hospital": ("hospital", "clinic", "மருத்துவமனை", "अस्पताल", "ಕ್ಲಿನಿಕ್", "ಆಸ್ಪತ್ರೆ", "ఆసుపత్రి", "ആശുപത്രി", "रुग्णालय", "হাসপাতাল", "હોસ્પિટલ", "hospital"),
    "pharmacy": ("pharmacy", "chemist", "மருந்தகம்", "दवा", "औषध", "ಔಷಧ", "మందుల", "മരുന്ന", "औषध", "ওষুধ", "દવા", "farmacia"),
    "toilets": ("toilet", "restroom", "washroom", "கழிப்பறை", "शौचालय", "ಶೌಚಾಲಯ", "మరుగు", "ടോയ്ലറ്റ്", "शौचालय", "শৌচালয়", "શૌચાલય", "baño"),
    "ramp": ("ramp", "சாய்வு", "ரேம்ப்", "रैंप", "र\u0948\u0902प", "ರ್ಯಾಂಪ್", "ర్యాంప్", "റാംപ്", "रॅम्प", "র\u09cd\u09af\u09beম্প", "રેમ્પ", "rampa"),
    "elevator": ("lift", "elevator", "லிப்ட்", "लिफ्ट", "ಲಿಫ್ಟ್", "లిఫ్ట్", "ലിഫ്റ്റ്", "लिफ्ट", "লিফট", "લિફ્ટ", "ascensor"),
    "transit": ("station", "metro", "bus", "railway", "நிலையம்", "स्टेशन", "నిలయం", "నిలయ", "സ്റ്റേഷൻ", "स्टेशन", "স্টেশন", "સ્ટેશન", "estación"),
    "rest": ("bench", "rest", "seat", "இருக்கை", "बैठक", "ಬೆಂಚ್", "బెంచ్", "ബെഞ്ച്", "बाक", "বেঞ্চ", "બેન્ચ", "asiento"),
}

_STOP_WORDS = (
    "stop navigation",
    "end navigation",
    "cancel",
    "வழிசெலுத்தலை நிறுத்து",
    "நிறுத்து",
    "नेविगेशन बंद",
    "रोको",
    "बंद करो",
    "ನಿಲ್ಲಿಸಿ",
    "ఆపు",
    "നിർത്തുക",
    "थांबा",
    "বন্ধ",
    "બંધ",
    "detener",
)

_DEST_PATTERNS = (
    r"(?:take me to|navigate to|go to|drive to|walk to|directions to|route to)\s+(.+)",
    r"(?:வரை|க்கு)\s*(.+)",
    r"(?:तक)\s*(.+)",
    r"(?:ಗೆ)\s*(.+)",
    r"(?:కి)\s*(.+)",
    r"(?:ലേക്ക്)\s*(.+)",
    r"(?:पर्यंत)\s*(.+)",
    r"(?:পর্যন্ত)\s*(.+)",
    r"(?:સુધી)\s*(.+)",
    r"(?:hasta|lleva a)\s*(.+)",
)

# Spoken category names, so a Tamil or Hindi sentence does not contain an
# English word. English uses the plain category id.
_CATEGORY_LABELS: dict[str, dict[str, str]] = {
    "en": {},
    "ta": {
        "hospital": "மருத்துவமனை",
        "pharmacy": "மருந்தகம்",
        "toilets": "கழிப்பறை",
        "ramp": "சாய்வு பாதை",
        "elevator": "லிப்ட்",
        "transit": "போக்குவரத்து நிலையம்",
        "rest": "இருக்கை",
    },
    "hi": {
        "hospital": "अस्पताल",
        "pharmacy": "दवा की दुकान",
        "toilets": "शौचालय",
        "ramp": "रैंप",
        "elevator": "लिफ्ट",
        "transit": "स्टेशन",
        "rest": "बैठक",
    },
}

_VOICE_REPLIES: dict[str, dict[str, str]] = {
    "en": {
        "stop": "Navigation ended. You can keep exploring the map.",
        "nearest": "Searching for the nearest {category}.",
        "destination": "Finding an accessible route to {destination}.",
        "wheelchair": "Showing routes that avoid stairs and use step-free evidence where it exists.",
        "help": "Say: take me to the nearest accessible hospital, find a wheelchair-friendly route, where is the nearest ramp, or stop navigation.",
        "not_found": "I did not catch a destination. Say: take me to ...",
    },
    "ta": {
        "stop": "வழிசெலுத்தல் நிறுத்தப்பட்டது. வரைபடத்தில் தொடரலாம்.",
        "nearest": "அருகிலுள்ள {category} தேடுகிறேன்.",
        "destination": "{destination} செல்ல அணுகல் வழி தேடுகிறேன்.",
        "wheelchair": "படிக்கட்டுகள் இல்லாத சாய்வு பாதைகளைக் காட்டுகிறேன்.",
        "help": "சொல்லுங்கள்: அருகிலுள்ள அணுகல் மருத்துவமனைக்கு அழைத்துச் செல்லுங்கள், சக்கர நாற்காலி வழி, அருகிலுள்ள சாய்வு எங்கே, நிறுத்து.",
        "not_found": "இலக்கைப் புரிந்துகொள்ள முடியவில்லை. 'அழைத்துச் செல்லுங்கள்' என்று சொல்லுங்கள்.",
    },
    "hi": {
        "stop": "नेविगेशन बंद हो गया। आप मैप देख सकते हैं।",
        "nearest": "नज़दीकी {category} खोज रहा हूँ।",
        "destination": "{destination} के लिए सुगम मार्ग खोज रहा हूँ।",
        "wheelchair": "सीढ़ी-रहित रैंप मार्ग दिखा रहा हूँ।",
        "help": "कहें: नज़दीकी सुगम अस्पताल ले चलो, व्हीलचेयर मार्ग, नज़दीकी रैंप कहाँ है, नेविगेशन बंद करो।",
        "not_found": "गंतव्य समझ नहीं आया। कहें: मुझे ... ले चलो।",
    },
    "kn": {
        "stop": "ನ್ಯಾವಿಗೇಶನ್ ನಿಲ್ಲಿಸಲಾಗಿದೆ.",
        "nearest": "ಹತ್ತಿರದ {category} ಹುಡುಕುತ್ತಿದ್ದೇನೆ.",
        "destination": "{destination} ಗೆ ಪ್ರವೇಶ ಮಾರ್ಗ ಹುಡುಕುತ್ತಿದ್ದೇನೆ.",
        "wheelchair": "ಮೆಟ್ಟಿಲಿಲ್ಲದ ಮಾರ್ಗ ತೋರಿಸುತ್ತಿದ್ದೇನೆ.",
        "help": "ಹೇಳಿ: ಹತ್ತಿರದ ಆಸ್ಪತ್ರೆಗೆ ಕರೆದೊಯ್ಯಿ, ವೀಲ್‌ಚೇರ್ ಮಾರ್ಗ, ಹತ್ತಿರದ ರ್ಯಾಂಪ್ ಎಲ್ಲಿದೆ, ನಿಲ್ಲಿಸಿ.",
        "not_found": "ಗಮ್ಯಸ್ಥಾನ ತಿಳಿಯಲಿಲ್ಲ.",
    },
    "te": {
        "stop": "నావిగేషన్ ఆపబడింది.",
        "nearest": "సమీప {category} వెతుకుతున్నాను.",
        "destination": "{destination} కు ప్రవేశ మార్గం వెతుకుతున్నాను.",
        "wheelchair": "మెట్లు లేని మార్గం చూపిస్తున్నాను.",
        "help": "చెప్పండి: సమీప ఆసుపత్రికి తీసుకెళ్లు, వీల్‌చైర్ మార్గం, సమీప ర్యాంప్ ఎక్కడ, ఆపు.",
        "not_found": "గమ్యం అర్థం కాలేదు.",
    },
    "ml": {
        "stop": "നാവിഗേഷൻ നിർത്തി.",
        "nearest": "അടുത്തുള്ള {category} തിരയുന്നു.",
        "destination": "{destination} ലേക്ക് പ്രവേശന മാർഗം തിരയുന്നു.",
        "wheelchair": "കോണികൾ ഒഴിവാക്കിയ മാർഗം കാണിക്കുന്നു.",
        "help": "പറയൂ: അടുത്തുള്ള ആശുപത്രിയിലേക്ക്, വീൽചെയർ മാർഗം, അടുത്തുള്ള റാംപ് എവിടെ, നിർത്തുക.",
        "not_found": "ലക്ഷ്യം മനസ്സിലായില്ല.",
    },
    "mr": {
        "stop": "नेव्हिगेशन थांबले.",
        "nearest": "जवळचे {category} शोधत आहे.",
        "destination": "{destination} साठी सुलभ मार्ग शोधत आहे.",
        "wheelchair": "जिने नसलेला मार्ग दाखवत आहे.",
        "help": "म्हणा: जवळच्या रुग्णालयात न्या, व्हीलचेअर मार्ग, जवळचा रॅम्प कुठे, थांबा.",
        "not_found": "गंतव्य समजले नाही.",
    },
    "bn": {
        "stop": "নেভিগেশন বন্ধ হয়েছে।",
        "nearest": "নিকটতম {category} খুঁজছি।",
        "destination": "{destination} এর জন্য সুগম পথ খুঁজছি।",
        "wheelchair": "সিঁড়ি ছাড়া পথ দেখাচ্ছি।",
        "help": "বলুন: নিকটতম হাসপাতালে নিয়ে চলুন, হুইলচেয়ার পথ, নিকটতম র\u09cdয\u09beম্প কোথায়, বন্ধ করুন।",
        "not_found": "গন্তব্য বোঝা যায়নি।",
    },
    "gu": {
        "stop": "નેવિગેશન બંધ થયું.",
        "nearest": "નજીકનું {category} શોધી રહ્યો છું.",
        "destination": "{destination} માટે સુગમ માર્ગ શોધી રહ્યો છું.",
        "wheelchair": "સીડી વગરનો માર્ગ બતાવી રહ્યો છું.",
        "help": "કહો: નજીકની હોસ્પિટલ લઈ જાઓ, વ્હીલચેર માર્ગ, નજીકનો રેમ્પ ક્યાં છે, બંધ કરો.",
        "not_found": "ગંતવ્ય સમજાયું નહીં.",
    },
    "es": {
        "stop": "Navegación finalizada.",
        "nearest": "Buscando el {category} más cercano.",
        "destination": "Buscando una ruta accesible a {destination}.",
        "wheelchair": "Mostrando rutas sin escaleras.",
        "help": "Di: llévame al hospital accesible más cercano, ruta para silla de ruedas, dónde está la rampa más cercana, detener.",
        "not_found": "No entendí el destino. Di: llévame a ...",
    },
}


def parse_navigation_voice(text: str, language: str = "auto") -> dict[str, Any]:
    raw = (text or "").strip()
    lang = detect_language(raw, language if language not in ("", "auto") else None)
    if lang not in _VOICE_REPLIES:
        lang = "en"
    replies = _VOICE_REPLIES[lang]
    lowered = raw.lower()

    if any(word.lower() in lowered for word in _STOP_WORDS):
        return {
            "intent": "stop_navigation",
            "language": lang,
            "bcp47": SUPPORTED_LANGUAGES[lang]["bcp47"],
            "reply": replies["stop"],
            "text": raw,
        }

    if any(k in lowered for k in ("wheelchair", "step-free", "step free", "accessible route", "சக்கர", "வீல்", "व्हीलचेयर", "ಸ್ಟೀಲ್", "వీల్", "വീൽ", "व्हीलचेअर", "হুইল", "વ્હીલ", "silla de ruedas")):
        return {
            "intent": "accessible_route",
            "language": lang,
            "bcp47": SUPPORTED_LANGUAGES[lang]["bcp47"],
            "reply": replies["wheelchair"],
            "text": raw,
        }

    for category, words in _CATEGORY_KEYWORDS.items():
        for word in words:
            if word.lower() in lowered:
                spoken = _CATEGORY_LABELS.get(lang, {}).get(category, category.replace("_", " "))
                return {
                    "intent": "nearest_place",
                    "category": category,
                    "language": lang,
                    "bcp47": SUPPORTED_LANGUAGES[lang]["bcp47"],
                    "reply": replies["nearest"].format(category=spoken),
                    "text": raw,
                }

    destination: Optional[str] = None
    for pattern in _DEST_PATTERNS:
        match = re.search(pattern, raw, flags=re.IGNORECASE)
        if match and match.group(1).strip():
            destination = match.group(1).strip(" .?!,")
            break
    if not destination and len(raw.split()) >= 2 and not any(
        q in lowered for q in ("where", "what", "how", "help", "எங்கே", "कहाँ", "कुठे")
    ):
        destination = raw

    if destination:
        return {
            "intent": "navigate_to",
            "destination_query": destination,
            "language": lang,
            "bcp47": SUPPORTED_LANGUAGES[lang]["bcp47"],
            "reply": replies["destination"].format(destination=destination),
            "text": raw,
        }

    return {
        "intent": "help",
        "language": lang,
        "bcp47": SUPPORTED_LANGUAGES[lang]["bcp47"],
        "reply": replies["help"],
        "text": raw,
    }
