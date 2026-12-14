"""Fetch and validate authoritative India States & Union Territories GeoJSON boundaries."""

from __future__ import annotations

import json
from pathlib import Path
import httpx

ROOT = Path(__file__).resolve().parent.parent.parent
FRONTEND_GEO = ROOT / "frontend" / "public" / "data" / "india-states.geojson"
BACKEND_GEO = ROOT / "backend" / "app" / "data" / "india_states.geojson"

CANDIDATE_URLS = [
    ("udit-001/india-maps-data", "https://raw.githubusercontent.com/udit-001/india-maps-data/main/geojson/india.geojson"),
    ("udit-001 jsdelivr", "https://cdn.jsdelivr.net/gh/udit-001/india-maps-data@main/geojson/india.geojson"),
    ("geohacker/india", "https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson"),
]


def main() -> None:
    FRONTEND_GEO.parent.mkdir(parents=True, exist_ok=True)
    BACKEND_GEO.parent.mkdir(parents=True, exist_ok=True)

    # First check geoBoundaries ADM1 metadata as a cross-check
    try:
        r = httpx.get("https://www.geoboundaries.org/api/current/gbOpen/IND/ADM1/", timeout=15.0, follow_redirects=True)
        if r.status_code == 200:
            meta = r.json()
            sim_url = meta.get("simplifiedGeometryGeoJSON")
            full_url = meta.get("gjDownloadURL")
            print(f"geoBoundaries ADM1 metadata available: simplified={sim_url}, license={meta.get('boundaryLicense')}")
            if sim_url:
                CANDIDATE_URLS.insert(1, ("geoBoundaries IND ADM1 simplified", sim_url))
    except Exception as exc:
        print(f"geoBoundaries metadata check failed: {exc}")

    for source_name, url in CANDIDATE_URLS:
        print(f"Trying {source_name}: {url}")
        try:
            resp = httpx.get(url, timeout=30.0, follow_redirects=True)
            if resp.status_code != 200:
                print(f"  HTTP {resp.status_code}")
                continue
            data = resp.json()
            features = data.get("features") or []
            if len(features) < 28:
                print(f"  Too few features ({len(features)})")
                continue

            # Inspect feature property names
            sample_props = features[0].get("properties", {}) if features else {}
            names = []
            for f in features:
                p = f.get("properties", {})
                nm = p.get("st_nm") or p.get("NAME_1") or p.get("shapeName") or p.get("state_name") or p.get("name") or "?"
                names.append(nm)
            print(f"  Loaded {len(features)} features from {source_name}, size={len(resp.content)//1024} KB")
            print(f"  Sample props keys: {list(sample_props.keys())}")
            print(f"  Names ({len(names)}): {sorted(names)}")

            # Prefer sources with >= 35 features (Ladakh, J&K, Telangana, etc.)
            if len(features) >= 35 or source_name == CANDIDATE_URLS[-1][0]:
                out_bytes = resp.content
                FRONTEND_GEO.write_bytes(out_bytes)
                BACKEND_GEO.write_bytes(out_bytes)
                print(f"  Saved to {FRONTEND_GEO} and {BACKEND_GEO}")
                return
        except Exception as exc:
            print(f"  Error: {exc}")

    raise RuntimeError("Could not download verified India States GeoJSON from any candidate source.")


if __name__ == "__main__":
    main()
