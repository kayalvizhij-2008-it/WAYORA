"""WAYORA Digital Twin — area-level accessibility layers.

This module turns real OpenStreetMap tags and WAYORA community reports into
disability-specific map layers. Each feature gets one of four states:

    verified_accessible  a mapped tag positively confirms access
    partial              a tag suggests limited access or limited evidence
    barrier              a tag confirms a physical obstruction
    unknown              no accessibility tag exists (never treated as usable)

Nothing is inferred. A missing tag stays `unknown`, as the product rules require.
"""

from __future__ import annotations

import time
from typing import Any

from ..config import settings
from ..database import get_geo_cache, list_barriers, set_geo_cache
from .geo_clients import post_overpass

TWIN_MODES: tuple[str, ...] = ("wheelchair", "vision", "hearing", "mobility", "elderly")

MODE_META: dict[str, dict[str, Any]] = {
    "wheelchair": {
        "label": "Wheelchair",
        "description": "Kerb cuts, ramps, step-free entrances, stairs as barriers",
        "categories": (
            "footway",
            "crossing",
            "kerb",
            "ramp",
            "elevator",
            "entrance",
            "steps",
            "construction",
            "toilets",
            "parking",
        ),
    },
    "vision": {
        "label": "Visual impairment",
        "description": "Tactile paving, crossings, obstacles and hazards",
        "categories": (
            "crossing",
            "tactile",
            "footway",
            "steps",
            "obstacle",
            "construction",
            "entrance",
        ),
    },
    "hearing": {
        "label": "Hearing impairment",
        "description": "Signalised crossings, construction and visual landmarks",
        "categories": ("crossing", "construction", "footway", "entrance", "landmark"),
    },
    "mobility": {
        "label": "Mobility",
        "description": "Path condition, steps, rest points and crossing complexity",
        "categories": ("footway", "steps", "bench", "crossing", "elevator", "construction"),
    },
    "elderly": {
        "label": "Elderly friendly",
        "description": "Safer paths, resting points and simpler crossings",
        "categories": (
            "footway",
            "bench",
            "crossing",
            "steps",
            "toilets",
            "elevator",
            "construction",
        ),
    },
}

STATUS_COLORS: dict[str, str] = {
    "verified_accessible": "#74C69D",
    "partial": "#C5A46D",
    "barrier": "#E07A5F",
    "unknown": "#7E8B83",
}

STATUS_LABELS: dict[str, str] = {
    "verified_accessible": "Verified accessible",
    "partial": "Partially accessible or limited evidence",
    "barrier": "Verified accessibility barrier",
    "unknown": "Unknown or insufficient evidence",
}

# One Overpass query feeds every mode. Keeping a single request avoids hitting
# the public endpoint five times when the user switches mode.
_AREA_QUERY = """
[out:json][timeout:20];
(
  way(around:{r},{lat},{lng})["highway"~"footway|pedestrian|path|steps|living_street"];
  node(around:{r},{lat},{lng})["highway"="crossing"];
  node(around:{r},{lat},{lng})["crossing"];
  node(around:{r},{lat},{lng})["kerb"];
  node(around:{r},{lat},{lng})["tactile_paving"];
  node(around:{r},{lat},{lng})["highway"="elevator"];
  way(around:{r},{lat},{lng})["highway"="elevator"];
  node(around:{r},{lat},{lng})["wheelchair"];
  node(around:{r},{lat},{lng})["entrance"];
  node(around:{r},{lat},{lng})["barrier"];
  way(around:{r},{lat},{lng})["ramp"];
  node(around:{r},{lat},{lng})["ramp"];
  way(around:{r},{lat},{lng})["bridge"];
  way(around:{r},{lat},{lng})["tunnel"];
  node(around:{r},{lat},{lng})["amenity"~"bench|shelter|toilets|drinking_water"];
  way(around:{r},{lat},{lng})["construction"];
);
out geom 500;
"""


def _first_geometry(el: dict[str, Any]) -> list[list[float]] | None:
    geometry = el.get("geometry") or []
    coords = [
        [float(p["lon"]), float(p["lat"])]
        for p in geometry
        if p.get("lat") is not None and p.get("lon") is not None
    ]
    return coords if len(coords) >= 2 else None


def _center(el: dict[str, Any]) -> tuple[float, float] | None:
    if el.get("lat") is not None and el.get("lon") is not None:
        return float(el["lat"]), float(el["lon"])
    geom = el.get("geometry") or []
    if geom:
        lats = [p["lat"] for p in geom if p.get("lat") is not None]
        lons = [p["lon"] for p in geom if p.get("lon") is not None]
        if lats and lons:
            return sum(lats) / len(lats), sum(lons) / len(lons)
    center = el.get("center") or {}
    if center.get("lat") is not None and center.get("lon") is not None:
        return float(center["lat"]), float(center["lon"])
    return None


def _category_and_name(tags: dict[str, Any], el_type: str) -> tuple[str, str]:
    name = tags.get("name") or ""
    if tags.get("highway") == "steps":
        return "steps", name or "Steps"
    if tags.get("highway") == "elevator":
        return "elevator", name or "Elevator"
    if tags.get("highway") == "crossing" or tags.get("crossing"):
        return "crossing", name or "Pedestrian crossing"
    if tags.get("kerb"):
        return "kerb", name or "Kerb"
    if tags.get("tactile_paving"):
        return "tactile", name or "Tactile paving"
    if tags.get("ramp") or tags.get("ramp:wheelchair"):
        return "ramp", name or "Ramp"
    if tags.get("entrance") or tags.get("door"):
        return "entrance", name or "Entrance"
    if tags.get("barrier"):
        return "obstacle", name or f"Obstacle ({str(tags.get('barrier')).replace('_', ' ')})"
    if tags.get("amenity") == "bench" or tags.get("amenity") == "shelter":
        return "bench", name or "Rest point"
    if tags.get("amenity") == "toilets":
        return "toilets", name or "Toilets"
    if tags.get("amenity") == "parking" or tags.get("amenity") == "parking_space":
        return "parking", name or "Parking"
    if tags.get("construction"):
        return "construction", name or "Construction"
    if tags.get("bridge") and tags.get("bridge") != "no":
        return "bridge", name or "Footbridge"
    if tags.get("tunnel") and tags.get("tunnel") != "no":
        return "underpass", name or "Underpass"
    if tags.get("highway") in ("footway", "pedestrian", "path", "living_street"):
        label = {
            "footway": "Footpath",
            "pedestrian": "Pedestrian street",
            "path": "Path",
            "living_street": "Living street",
        }.get(str(tags.get("highway")), "Footpath")
        return "footway", name or label
    if el_type == "node" and tags.get("wheelchair"):
        return "landmark", name or "Wheelchair-tagged place"
    return "landmark", name or "Map feature"


def _classify(tags: dict[str, Any], category: str) -> tuple[str, list[str]]:
    """Return (status, evidence lines). Only explicit tags decide the status."""
    evidence: list[str] = []
    wheelchair = str(tags.get("wheelchair") or "").lower()
    kerb = str(tags.get("kerb") or "").lower()
    tactile = str(tags.get("tactile_paving") or "").lower()
    crossing = str(tags.get("crossing") or "").lower()
    signals = str(tags.get("crossing:signals") or tags.get("traffic_signals:sound") or "").lower()
    incline = str(tags.get("incline") or "").lower()
    surface = str(tags.get("surface") or "").lower()
    steps = str(tags.get("step_count") or "")

    if wheelchair:
        evidence.append(f"wheelchair={wheelchair}")
    if kerb:
        evidence.append(f"kerb={kerb}")
    if tactile:
        evidence.append(f"tactile_paving={tactile}")
    if crossing:
        evidence.append(f"crossing={crossing}")
    if signals:
        evidence.append(f"signals={signals}")
    if incline:
        evidence.append(f"incline={incline}")
    if surface:
        evidence.append(f"surface={surface}")
    if steps:
        evidence.append(f"step_count={steps}")
    if tags.get("lit"):
        evidence.append(f"lit={tags.get('lit')}")

    if category == "steps":
        return "barrier", evidence + ["Stairs are a barrier for step-free travel"]

    if category == "construction":
        return "barrier", evidence + ["Mapped construction site"]

    if category == "obstacle" and tags.get("barrier") not in (None, "no", "gate", "bollard", "kerb"):
        return "barrier", evidence + [f"Mapped obstacle: {tags.get('barrier')}"]

    if wheelchair in ("no",):
        return "barrier", evidence + ["wheelchair=no"]

    if category == "kerb":
        if kerb in ("lowered", "flush", "no"):
            return "verified_accessible", evidence + ["Lowered or flush kerb"]
        if kerb in ("raised", "high"):
            return "barrier", evidence + ["Raised kerb blocks wheelchair users"]
        return "unknown", evidence or ["No kerb height mapped"]

    if category == "tactile":
        if tactile in ("yes", "contrasted", "incorrect"):
            return (
                "verified_accessible" if tactile != "incorrect" else "barrier",
                evidence,
            )
        return "unknown", evidence or ["No tactile paving tag"]

    if category == "ramp":
        if tags.get("ramp") in ("yes", "wheelchair") or tags.get("ramp:wheelchair") == "yes":
            if incline and incline.startswith(("up", "down")) and any(
                token.isdigit() and int(token) > 8 for token in incline.replace("%", " ").split()
            ):
                return "partial", evidence + ["Ramp is mapped but the incline looks steep"]
            return "verified_accessible", evidence + ["Mapped ramp"]
        return "partial", evidence or ["Ramp location mapped without ramp type"]

    if category == "elevator":
        return (
            "verified_accessible" if wheelchair in ("yes", "designated") else "partial",
            evidence + ["Mapped elevator; working state is not verified"],
        )

    if category == "entrance":
        if wheelchair in ("yes", "designated"):
            return "verified_accessible", evidence + ["Step-free entrance"]
        if wheelchair == "no":
            return "barrier", evidence + ["Entrance not wheelchair accessible"]
        return "unknown", evidence or ["Entrance accessibility not mapped"]

    if category == "crossing":
        if crossing in ("no", "unmarked") and not signals:
            return "partial", evidence + ["Unmarked crossing"]
        if signals in ("yes", "sound", "tactile"):
            return "verified_accessible", evidence + ["Signalised crossing mapped"]
        if tactile in ("yes", "contrasted") or kerb in ("lowered", "flush"):
            return "verified_accessible", evidence + ["Tactile or kerb-cut crossing"]
        if crossing in ("marked", "traffic_signals", "zebra"):
            return "partial", evidence + ["Marked crossing; kerb and signals unverified"]
        return "unknown", evidence or ["Crossing mapped without accessibility tags"]

    if category in ("bench", "toilets", "parking"):
        if wheelchair in ("yes", "designated"):
            return "verified_accessible", evidence
        if wheelchair == "limited":
            return "partial", evidence
        return "unknown", evidence or ["No wheelchair tag"]

    if category == "footway":
        if wheelchair in ("no",):
            return "barrier", evidence
        if wheelchair in ("yes", "limited", "designated"):
            status = "verified_accessible" if wheelchair != "limited" else "partial"
            return status, evidence
        if surface or tactile:
            return "partial", evidence + ["Surface or tactile tag only; width and slope unknown"]
        return "unknown", evidence or ["Footpath mapped without accessibility tags"]

    return "unknown", evidence or ["No accessibility tags mapped"]


def _modes_for(category: str, tags: dict[str, Any]) -> list[str]:
    modes: set[str] = set()
    if category in (
        "kerb",
        "ramp",
        "elevator",
        "steps",
        "entrance",
        "footway",
        "parking",
        "bridge",
        "underpass",
    ):
        modes.add("wheelchair")
    if category in ("tactile", "crossing", "obstacle", "steps", "footway", "entrance"):
        modes.add("vision")
    if category in ("crossing", "construction", "entrance", "landmark", "footway"):
        modes.add("hearing")
    if category in ("footway", "steps", "bench", "crossing", "elevator", "construction"):
        modes.add("mobility")
    if category in ("footway", "bench", "crossing", "steps", "toilets", "elevator"):
        modes.add("elderly")
    if tags.get("tactile_paving"):
        modes.add("vision")
    if tags.get("crossing:signals") or tags.get("traffic_signals"):
        modes.add("hearing")
    return sorted(modes)


def _normalize_element(el: dict[str, Any]) -> dict[str, Any] | None:
    tags = el.get("tags") or {}
    if not tags:
        return None
    center = _center(el)
    if center is None:
        return None
    category, name = _category_and_name(tags, str(el.get("type")))
    status, evidence = _classify(tags, category)
    coords = _first_geometry(el)
    feature: dict[str, Any] = {
        "id": f"osm-{el.get('type')}-{el.get('id')}",
        "name": name,
        "category": category,
        "kind": "line" if coords else "point",
        "lat": round(center[0], 6),
        "lng": round(center[1], 6),
        "coordinates": coords,
        "status": status,
        "evidence": evidence,
        "source": "openstreetmap",
        "verification_state": "community_reported" if evidence else "unknown",
        "community": False,
        "modes": _modes_for(category, tags),
        "tags": {
            key: tags[key]
            for key in (
                "wheelchair",
                "kerb",
                "ramp",
                "tactile_paving",
                "crossing",
                "crossing:signals",
                "surface",
                "incline",
                "highway",
                "step_count",
                "lit",
                "barrier",
            )
            if key in tags
        },
    }
    return feature


def _report_features(lat: float, lng: float, radius_m: float) -> list[dict[str, Any]]:
    from .navigation import haversine_m

    try:
        active = list_barriers(None, include_resolved=False)
    except Exception:
        active = []
    out: list[dict[str, Any]] = []
    for report in active:
        try:
            distance = haversine_m(lat, lng, float(report["lat"]), float(report["lng"]))
        except Exception:
            continue
        if distance > radius_m:
            continue
        verified = report.get("evidence_status") == "authority_verified" or (
            report.get("resolution_status") == "verified"
        )
        category = str(report.get("category") or "barrier")
        modes: list[str] = ["wheelchair", "mobility", "vision"]
        if category in ("loud_crowd_hazard", "construction"):
            modes.append("hearing")
        if category in ("construction", "poor_lighting", "missing_curb_cut"):
            modes.append("elderly")
        out.append(
            {
                "id": str(report.get("id")),
                "name": str(report.get("title") or "Community barrier"),
                "category": category,
                "kind": "point",
                "lat": float(report["lat"]),
                "lng": float(report["lng"]),
                "coordinates": None,
                "status": "barrier",
                "evidence": [
                    f"Community report ({report.get('severity', 'unknown')} severity)",
                    "Verified by an authority" if verified else "Awaiting independent verification",
                ],
                "source": "wayora_community",
                "verification_state": "verified" if verified else "community_reported",
                "community": True,
                "modes": sorted(set(modes)),
                "tags": {"category": category, "severity": report.get("severity")},
                "reported_at": report.get("reported_at"),
            }
        )
    return out


async def fetch_area_twin(lat: float, lng: float, radius_m: int, mode: str) -> dict[str, Any]:
    """Return every accessibility feature in the area plus the legend for a mode."""
    mode = mode if mode in TWIN_MODES else "wheelchair"
    radius_m = max(150, min(1500, int(radius_m)))
    key = f"twin_v1:{round(lat, 3)}:{round(lng, 3)}:{radius_m}"
    cached = None
    try:
        cached = get_geo_cache(key, ttl_s=settings.overpass_cache_ttl_s)
    except Exception:
        cached = None

    if isinstance(cached, list):
        all_features = cached
        provider = "overpass_cached"
        external_used = True
        notice = None
    elif not settings.enable_external_geo:
        all_features = []
        provider = "disabled"
        external_used = False
        notice = "External map data is disabled in server settings."
    else:
        query = _AREA_QUERY.format(r=radius_m, lat=lat, lng=lng)
        try:
            # Area geometry needs longer than a route probe: public Overpass
            # instances queue way/geometry queries under load.
            payload = await post_overpass(query, timeout_s=max(settings.overpass_timeout_s, 25.0))
            all_features = []
            for el in (payload.get("elements") or [])[:500]:
                feature = _normalize_element(el)
                if feature:
                    all_features.append(feature)
            provider = "openstreetmap_overpass"
            external_used = True
            notice = None
            if all_features:
                try:
                    set_geo_cache(key, all_features)
                except Exception:
                    pass
        except Exception as exc:
            all_features = []
            provider = "overpass_unavailable"
            external_used = False
            notice = (
                f"OpenStreetMap area data is unavailable right now ({type(exc).__name__}); "
                "the public Overpass API is rate-limited. Only WAYORA community reports are shown. "
                "Pan or switch mode to retry."
            )

    community = _report_features(lat, lng, radius_m)
    combined = community + [f for f in all_features if mode in f.get("modes", [])]

    counts = {
        "verified_accessible": 0,
        "partial": 0,
        "barrier": 0,
        "unknown": 0,
    }
    for feature in combined:
        counts[feature["status"]] = counts.get(feature["status"], 0) + 1

    mapped = counts["verified_accessible"] + counts["partial"] + counts["barrier"]
    coverage_pct = round(100 * mapped / len(combined), 1) if combined else 0.0

    return {
        "mode": mode,
        "mode_label": MODE_META[mode]["label"],
        "mode_description": MODE_META[mode]["description"],
        "center": {"lat": lat, "lng": lng},
        "radius_m": radius_m,
        "provider": provider,
        "external_used": external_used,
        "notice": notice,
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "attribution": "© OpenStreetMap contributors · WAYORA community reports",
        "features": combined,
        "counts": {**counts, "total": len(combined), "community": len(community)},
        "evidence_coverage_pct": coverage_pct,
        "legend": [
            {"status": status, "label": STATUS_LABELS[status], "color": color}
            for status, color in STATUS_COLORS.items()
        ],
        "modes": [
            {"id": mode_id, "label": meta["label"], "description": meta["description"]}
            for mode_id, meta in MODE_META.items()
        ],
        "data_notice": (
            "Colours come from mapped OpenStreetMap tags and WAYORA community reports only. "
            "A grey feature has no accessibility tag; it is not evidence that the place is unusable."
        ),
    }
