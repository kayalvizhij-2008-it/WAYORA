# WAYORA — Spatial Journey Intelligence

**Creating pathways where barriers exist.**

WAYORA is an adaptive accessibility, inclusive mobility, and civic infrastructure intelligence ecosystem. Rather than treating routing as shortest-path geometry between two points, WAYORA verifies all 9 journey stages against a traveler's **Accessibility DNA**, explicitly flags unknown or stale infrastructure, resolves cross-ability conflicts, and computes **Reverse Accessibility** recovery pathways whenever infrastructure fails.

## Architecture

- **Frontend (`frontend/`)**: React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons, Motion (`motion/react`), MapLibre GL JS (OpenStreetMap / CARTO basemaps), PWA Service Worker + offline queue.
- **Backend (`backend/`)**: Python 3.13, FastAPI, Pydantic v2, NetworkX graph & dependency propagation engine, SQLite local spatial persistence (`wayora.db`) with PostGIS target schema (`backend/schema_postgis.sql`), Pillow lightweight evidence image inspector, and replaceable Nominatim / Overpass / OSRM geospatial adapters.

## Implemented Views (15 Cohesive Modules)

1. `/` — **Product Landing Page** with interactive topological corridor preview
2. `/workspace` — **Journey Intelligence Workspace** (map-first spatial shell with floating command panel, contextual accessibility intelligence, 9-stage dependency timeline, evidence layer toggles, and dynamic selected-object action panel)
3. `/onboarding` — **Accessibility DNA Setup** (6-step functional profile & communication passport wizard)
4. `/compare` — **Route Comparison & Cross-Ability Conflict Resolution**
5. `/profile` — **Accessibility DNA Visualiser & Live Preference Simulator**
6. `/report` — **Barrier Reporting & Temporary Accessibility Memory** (with real photo upload + offline queue)
7. `/explorer` — **Infrastructure Explorer** (map + searchable inventory + live OpenStreetMap Overpass pull)
8. `/reverse` — **Reverse Accessibility Engine** (6 recovery pathways + explicitly user-approved assistance dispatch)
9. `/dependencies` — **Journey Dependency Intelligence & Propagation Simulator**
10. `/authority` — **Authority Intelligence** (prioritized repair queue, Repair Impact Simulator, audit trail)
11. `/twin` — **Accessibility Digital Twin** (explicitly labeled counterfactual outage & repair simulation)
12. `/communication` — **Communication & Assistance Hub** (simplified instructions, Web Speech TTS, regional languages `en/hi/kn/ta/es`, pictograms, communication passport, caregiver snapshot, offline export)
13. `/accessibility` — **Accessibility Center** (persistent Vision, Hearing, Speech, Motor, Cognitive and Language preferences applied to every page)
14. `/voice` — **ElevenLabs Multilingual Voice Assistant** (same-language speech in and out, live transcripts, text fallback, consent gate)
15. `/navigate` — **Navigation** (full-screen MapLibre map, place search with autocomplete and recents, walking/cycling/driving routes, turn-by-turn HUD, live GPS with follow mode and deviation reroute, disability-aware route evaluation, accessible place overlays, community barrier reporting, multilingual voice commands)

## Navigation (`/navigate`)

The navigation page has no fake data. Every route, place and coordinate comes from a live provider. With no Google Maps key it runs a clearly labelled development fallback:

| Need | Provider |
| --- | --- |
| Map tiles | OpenStreetMap standard, Esri World Imagery satellite, OpenTopoMap terrain |
| Place search / reverse geocoding | OpenStreetMap Nominatim |
| Nearby accessible places | OpenStreetMap Overpass |
| Route geometry and turn steps | OSRM public demo server |
| Live traffic | Not available (needs Google Routes API) |

Accessibility classification uses mapped OSM ramp, elevator, step, crossing and toilet tags plus WAYORA community reports near the route. Because slope, surface, footpath width and step-free continuity are not supplied, a route is never labelled fully `verified`; it is `partially_accessible`, `incomplete` or `known_barrier`, and the reasons are always shown.

Endpoints: `GET /api/navigate/config`, `GET /api/navigate/search`, `GET /api/navigate/reverse`, `GET /api/navigate/nearby`, `GET /api/navigate/reports`, `POST /api/navigate/routes`, `POST /api/navigate/voice`.

Google Maps Platform: set `GOOGLE_MAPS_API_KEY` in `.env` (server-side only). The page then reports `google_maps_configured: true`. Tile, search and routing calls still use the OSM adapters, and live traffic remains unavailable until a Google Routes API integration is added.

## Running Locally

### 1. Backend (FastAPI on port 8000)

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 2. Frontend (Vite on port 5173, proxies `/api` and `/uploads` to `:8000`)

```powershell
cd frontend
npm run dev
```

### 3. Tests

```powershell
# Backend (8 deterministic intelligence & persistence tests)
$env:PYTHONPATH="c:\Users\dhurg\Desktop\WAYORA\backend"
.\backend\.venv\Scripts\python.exe -m pytest backend\tests\test_wayora_api.py -v

# Frontend (TypeScript + production build + Vitest)
cd frontend
npm run build
node .\node_modules\vitest\vitest.mjs run
```

## Replaceable Geospatial Service Configuration

Configure via environment variables or `backend/app/config.py`:
- `NOMINATIM_URL` (default `https://nominatim.openstreetmap.org`)
- `OVERPASS_URL` (default `https://overpass-api.de/api/interpreter`)
- `OSRM_URL` (default `https://router.project-osrm.org`)
- `DATABASE_URL` (defaults to local `sqlite:///./wayora.db`; target PostGIS DDL in `backend/schema_postgis.sql`)

Missing OpenStreetMap attributes are always surfaced as `UNKNOWN` and never assumed accessible.

## Full India Map

The map uses MapLibre GL JS with verified India boundary data served from the frontend:
- `frontend/public/data/india-states.geojson` — 36 States and Union Territories.
- `frontend/public/data/india-districts.geojson` — 724 districts.
- `backend/app/data/india_states_geo_index.json` — bounding boxes and centroids used by the API.

The map supports zoom, pan, state click-through, district outlines, location search, live GPS, layer filters and a reset-to-India view. Barrier markers refresh on a 30-second poll; the panel shows the last-updated timestamp and connection state.

## ElevenLabs Voice Assistant Setup

1. Copy `.env.example` to `.env` in the project root and set `ELEVENLABS_API_KEY` (server-side only).
2. Restart the backend. `GET /api/voice/config` then reports `elevenlabs_configured: true`.

Without a key, the assistant still works: it detects the spoken/text language, replies in that same language, and uses browser speech synthesis for audio. It never fabricates cloud audio.

Language handling: Tamil speech returns a Tamil reply and Tamil audio; Hindi returns Hindi; and the same applies to Kannada, Telugu, Malayalam, Marathi, Bengali, Gujarati, Spanish and English. The language is detected on the server from the script and romanized hints, and it persists for the session.

Privacy: audio requires explicit consent, is forwarded in memory only, and is never written to disk. History can be turned off per session.

## Supabase (accounts, cloud barrier reports, photo storage)

Supabase is optional. With no keys, WAYORA keeps its local SQLite accounts and the report page stores to the local API. With keys, the browser signs people in through Supabase and mirrors each barrier report and photo to the cloud.

1. Create a project at <https://supabase.com/dashboard> (free plan is enough). Pick the region nearest to your users.
2. Open **SQL Editor**, paste `backend/schema_supabase.sql`, and run it. It creates the profile trigger, `barriers`, `barrier_photos`, the row-level policies and the private `barrier-photos` bucket. Running it again is safe.
3. Open **Project Settings → API** and copy:
   - Project URL → `SUPABASE_URL` (server) and `VITE_SUPABASE_URL` (frontend build)
   - anon public key → `SUPABASE_ANON_KEY` (server) and `VITE_SUPABASE_ANON_KEY` (frontend build)
   - service_role key → `SUPABASE_SERVICE_ROLE_KEY` (**server only**, never in the frontend or in git)
4. Restart the backend. `GET /api/supabase/status` answers `{"configured": true, "reachable": true, ...}` when the cloud store is connected. It never returns a key.
5. Build the frontend with the two `VITE_` values set.

Row rules: a published report is readable by everyone, because accessibility evidence is public. Only the owner may change or delete their own report, and a photo can only be uploaded into that user's own folder. The browser only ever holds the anon key.

## Deployment

Both parts of WAYORA run on Vercel. The live site is
<https://wayora-opal.vercel.app> and the API is
<https://wayora-api.vercel.app/api/health>.

### Backend on Vercel

`backend/index.py` re-exports the FastAPI `app`, so Vercel finds it at the
project root. `backend/vercel.json` sets the function limits, and
`backend/.vercelignore` keeps the local venv, tests and database out of the
upload.

1. `cd backend && vercel link --yes --project wayora-api`
2. Set the environment variables (production):
   - `DATABASE_URL` — `sqlite:////tmp/wayora.db`
   - `UPLOAD_DIR` — `/tmp/wayora-uploads`
   - `WAYORA_SESSION_SECRET` — a long random string
   - `CORS_ORIGINS` — a JSON list with the site, e.g. `["https://wayora-opal.vercel.app"]`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (when you use Supabase)
3. `vercel deploy --prod --yes`
4. Test `https://<project>.vercel.app/api/health` and `/api/supabase/status`.

Note: Vercel Functions give each instance a temporary `/tmp`. The SQLite file and
uploaded images are rebuilt from the seed data on a cold start, and a report is
not kept forever. Run `backend/schema_supabase.sql` and set the Supabase keys to
keep accounts, reports and photos for good.

A Render blueprint (`render.yaml`) is in the repository as an alternative host
for the API. It needs a long-running service, because the free plan has no
persistent disk either. Set `CORS_ORIGINS` and the Supabase keys in its dashboard
after `render login`.

### Frontend on Vercel

The site calls the API with relative `/api` paths. `frontend/vercel.json`
forwards them to the API project and serves the single-page app:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://wayora-api.vercel.app/api/:path*" },
    { "source": "/uploads/:path*", "destination": "https://wayora-api.vercel.app/uploads/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

1. `cd frontend && vercel link --yes --project wayora`
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` when you use Supabase.
3. `vercel deploy --prod --yes`

To point the site at a different API host, change the two `destination` URLs.

## Troubleshooting

- Blank map: check WebGL support in the browser. The map automatically falls back to a text and keyboard node list.
- API connection errors: confirm the backend runs on port 8000, or set `WAYORA_API_URL` before starting Vite.
- Voice returns no audio: set `ELEVENLABS_API_KEY` or use browser TTS; check the browser audio permission.
