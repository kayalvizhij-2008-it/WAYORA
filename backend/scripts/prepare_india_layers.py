"""Split verified full-India GeoJSON into clean 36-unit State/UT outline & deduplicated District layers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent.parent
RAW_GEO = ROOT / "backend" / "app" / "data" / "india_states.geojson"
OUT_STATES_FRONT = ROOT / "frontend" / "public" / "data" / "india-states.geojson"
OUT_DISTRICTS_FRONT = ROOT / "frontend" / "public" / "data" / "india-districts.geojson"
OUT_STATES_BACK = ROOT / "backend" / "app" / "data" / "india_states_clean.geojson"
OUT_INDEX_BACK = ROOT / "backend" / "app" / "data" / "india_states_geo_index.json"

UNION_TERRITORIES = {
    "01",  # Jammu and Kashmir
    "04",  # Chandigarh
    "07",  # Delhi
    "26",  # Dadra and Nagar Haveli and Daman and Diu
    "31",  # Lakshadweep
    "34",  # Puducherry
    "35",  # Andaman and Nicobar Islands
    "38",  # Ladakh
}

ST_CODE_TO_ISO = {
    "01": "IN-JK", "02": "IN-HP", "03": "IN-PB", "04": "IN-CH", "05": "IN-UT",
    "06": "IN-HR", "07": "IN-DL", "08": "IN-RJ", "09": "IN-UP", "10": "IN-BR",
    "11": "IN-SK", "12": "IN-AR", "13": "IN-NL", "14": "IN-MN", "15": "IN-MZ",
    "16": "IN-TR", "17": "IN-ML", "18": "IN-AS", "19": "IN-WB", "20": "IN-JH",
    "21": "IN-OR", "22": "IN-CT", "23": "IN-MP", "24": "IN-GJ", "26": "IN-DH",
    "27": "IN-MH", "29": "IN-KA", "30": "IN-GA", "31": "IN-LD", "32": "IN-KL",
    "33": "IN-TN", "34": "IN-PY", "35": "IN-AN", "36": "IN-TG", "37": "IN-AP",
    "38": "IN-LA",
}


def _iter_coords(geom: dict[str, Any]):
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    if gtype == "Polygon":
        for ring in coords:
            for pt in ring:
                yield pt[0], pt[1]
    elif gtype == "MultiPolygon":
        for poly in coords:
            for ring in poly:
                for pt in ring:
                    yield pt[0], pt[1]


def _compute_bbox_centroid(geom: dict[str, Any]) -> tuple[list[float], list[float]]:
    xs, ys = [], []
    for x, y in _iter_coords(geom):
        xs.append(x)
        ys.append(y)
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)
    return [round(min_x, 4), round(min_y, 4), round(max_x, 4), round(max_y, 4)], [
        round((min_x + max_x) / 2, 4),
        round((min_y + max_y) / 2, 4),
    ]


def main() -> None:
    raw = json.loads(RAW_GEO.read_text(encoding="utf-8"))
    raw_features = raw.get("features") or []

    state_features_by_code: dict[str, dict[str, Any]] = {}
    district_features: list[dict[str, Any]] = []
    seen_districts: set[tuple[str, str]] = set()
    districts_by_state: dict[str, list[str]] = {}

    # First pass: collect explicit state-level features ('district' not in properties)
    for feat in raw_features:
        props = feat.get("properties") or {}
        st_code = str(props.get("st_code") or "").zfill(2)
        st_nm = str(props.get("st_nm") or "").strip()
        if not st_code or not st_nm:
            continue
        if "district" not in props and st_code not in state_features_by_code:
            iso_code = ST_CODE_TO_ISO.get(st_code, f"IN-{st_code}")
            bbox, centroid = _compute_bbox_centroid(feat["geometry"])
            state_features_by_code[st_code] = {
                "type": "Feature",
                "id": int(st_code),
                "properties": {
                    "st_code": st_code,
                    "iso_code": iso_code,
                    "st_nm": st_nm,
                    "is_ut": st_code in UNION_TERRITORIES,
                    "bbox": bbox,
                    "center_lng": centroid[0],
                    "center_lat": centroid[1],
                },
                "geometry": feat["geometry"],
            }

    # Second pass: collect deduplicated district features & backfill single-district UTs
    for feat in raw_features:
        props = feat.get("properties") or {}
        st_code = str(props.get("st_code") or "").zfill(2)
        st_nm = str(props.get("st_nm") or "").strip()
        dist = props.get("district")
        if not dist:
            continue
        dist_name = str(dist).strip()
        iso_code = ST_CODE_TO_ISO.get(st_code, f"IN-{st_code}")

        if st_code not in state_features_by_code:
            bbox, centroid = _compute_bbox_centroid(feat["geometry"])
            state_features_by_code[st_code] = {
                "type": "Feature",
                "id": int(st_code),
                "properties": {
                    "st_code": st_code,
                    "iso_code": iso_code,
                    "st_nm": st_nm,
                    "is_ut": st_code in UNION_TERRITORIES,
                    "bbox": bbox,
                    "center_lng": centroid[0],
                    "center_lat": centroid[1],
                },
                "geometry": feat["geometry"],
            }

        key = (st_code, dist_name.lower())
        if key not in seen_districts:
            seen_districts.add(key)
            bbox, centroid = _compute_bbox_centroid(feat["geometry"])
            districts_by_state.setdefault(st_code, []).append(dist_name)
            district_features.append(
                {
                    "type": "Feature",
                    "id": f"{st_code}-{len(district_features) + 1}",
                    "properties": {
                        "st_code": st_code,
                        "iso_code": iso_code,
                        "st_nm": st_nm,
                        "district": dist_name,
                        "dt_code": str(props.get("dt_code") or ""),
                        "bbox": bbox,
                        "center_lng": centroid[0],
                        "center_lat": centroid[1],
                    },
                    "geometry": feat["geometry"],
                }
            )

    sorted_states = [state_features_by_code[k] for k in sorted(state_features_by_code.keys())]
    states_fc = {"type": "FeatureCollection", "features": sorted_states}
    districts_fc = {"type": "FeatureCollection", "features": district_features}

    index_payload = {}
    for sf in sorted_states:
        p = sf["properties"]
        code = p["st_code"]
        dists = sorted(districts_by_state.get(code, []))
        index_payload[p["iso_code"]] = {
            "iso_code": p["iso_code"],
            "st_code": code,
            "name": p["st_nm"],
            "is_ut": p["is_ut"],
            "bbox": p["bbox"],
            "centroid": [p["center_lng"], p["center_lat"]],
            "district_count": len(dists),
            "districts": dists,
        }

    OUT_STATES_FRONT.write_text(json.dumps(states_fc, separators=(",", ":")), encoding="utf-8")
    OUT_DISTRICTS_FRONT.write_text(json.dumps(districts_fc, separators=(",", ":")), encoding="utf-8")
    OUT_STATES_BACK.write_text(json.dumps(states_fc, separators=(",", ":")), encoding="utf-8")
    OUT_INDEX_BACK.write_text(json.dumps(index_payload, indent=2), encoding="utf-8")

    print(
        f"Prepared {len(sorted_states)} states/UTs ({OUT_STATES_FRONT.stat().st_size // 1024} KB) "
        f"and {len(district_features)} districts ({OUT_DISTRICTS_FRONT.stat().st_size // 1024} KB)."
    )


if __name__ == "__main__":
    main()
