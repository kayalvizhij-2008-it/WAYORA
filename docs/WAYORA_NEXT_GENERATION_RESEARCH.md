# WAYORA: Next-Generation Accessibility Intelligence Strategy

**Research date:** 14 December 2026  
**Scope:** Repository-grounded implementation audit, real-world accessibility research, 30 innovation directions, competitive analysis, ranked concepts, and a 42-hour prototype plan.

> **Scope discipline:** “Fully implemented” means a real code path exists, not merely that a UI label or README statement exists. “Partially implemented” means some working pieces exist, but the capability is not end-to-end or relies on curated/mock data.

## 1. Existing project audit

### Executive verdict

WAYORA already contains unusually strong hackathon infrastructure:

- profile-specific, deterministic routing;
- barrier-aware route rejection;
- uncertain infrastructure handling;
- a reverse accessibility recovery model;
- community reporting and evidence;
- authority repair prioritisation;
- India geospatial views;
- a persistent accessibility interface; and
- multilingual voice and text workflows.

The main gap is that many premium demonstrations are still corridor-scale or curated. WAYORA should transition from “showing accessibility intelligence” to “continuously validating it with evidence.”

### Repository feature status

| Feature | Status | Evidence in this repository |
|---|---|---|
| React/TypeScript/Tailwind frontend | **Fully implemented** | Vite app, MapLibre, route and workspace pages, lazy route-level loading |
| FastAPI/Pydantic backend | **Fully implemented** | FastAPI app, request validation, health/auth/barrier/route/voice endpoints |
| SQLite local persistence | **Fully implemented** | Profile, barrier, infrastructure, voice-session and audit storage |
| Supabase/PostgreSQL cloud support | **Partially implemented** | Supabase schema and status endpoint; cloud setup is optional |
| User accessibility profiles | **Fully implemented** | Accessibility DNA with mobility, slope, width, rest, noise and communication preferences |
| Profile-specific route candidates | **Fully implemented** | NetworkX-style deterministic graph evaluation, profile rules and route comparison metrics |
| Unknown-data-safe routing | **Fully implemented** | Missing slope, width, ramp or verification state is represented as unknown/caution rather than accessible |
| Active barrier rerouting | **Fully implemented** | Barriers alter nodes/edges; resolved/expired reports are removed from temporary memory |
| Reverse recovery plan | **Fully implemented** | Blocking-stage analysis, recovery options and minimum-fix summary |
| Digital twin scenario simulation | **Fully implemented** | Simulated outages, repairs and route recomputation |
| Authority repair prioritisation | **Fully implemented** | Authority summary, priority queue and audit logs |
| Community barrier reporting | **Fully implemented** | Categories, severity, temporary expiry, photo evidence and verification count |
| Photo evidence validation | **Partially implemented** | Real image decoding and Pillow brightness/contrast heuristics; no object-level CV or authenticity validation |
| Camera obstacle awareness | **Demonstration-only** | Browser/image structure exists, but no real-time segmentation/detection is proven in the repository |
| Live public-place search | **Partially implemented** | Providers and fallbacks exist, but external providers are capability-gated and coverage depends on network/key/data |
| OSRM routing | **Partially implemented** | Foot routing endpoint/provider integration exists; primary corridor graph remains the authoritative demo |
| Overpass/OpenStreetMap integration | **Partially implemented** | Overpass and OSM search components exist, with explicit external-data gates |
| India state/district discovery | **Fully implemented** | State metadata, state detail, local search and GeoJSON layers |
| Multilingual voice UI | **Fully implemented** | English, Tamil, Hindi, Kannada, Telugu, Malayalam, Marathi, Bengali, Gujarati and Spanish language routing |
| ElevenLabs STT/TTS | **Partially implemented** | Server-side integration and text fallback are implemented; operation depends on API configuration and network |
| Browser speech fallback | **Partially implemented** | Browser speech synthesis exists; quality/availability varies by device |
| Indoor navigation | **Not implemented** | No indoor graph, floor plan or beacon/pedestrian-position system |
| Real-time transit operations | **Not implemented** | Lift status, train crowding and transport disruptions are not live feeds |
| User movement/turn-by-turn localization | **Partially implemented** | Route geometry and recentering exist; robust sidewalk-level positioning is not implemented |
| Predictive barrier forecasting | **Not implemented** | No temporal model or sufficiently complete historical dataset |
| Municipal work-order integration | **Demonstration-only** | Authority audit and priority logic exist; no public municipal API integration was found |

### Existing implementation architecture

```text
React + TypeScript
  | MapLibre / route UI / voice / accessibility controls
  v
FastAPI
  | Pydantic validation, auth, India geo, routes, voice, reports
  +--> SQLite / optional Supabase
  +--> NetworkX-style deterministic graph / waypoint routing
  +--> OSRM, Overpass, Nominatim-style providers (when enabled)
  +--> ElevenLabs / browser speech fallback
  +--> Pillow evidence-light image checks
  +--> static India/GeoJSON datasets
```

The repository's strongest reliability pattern is that AI/heuristics do not decide route usability. Route compatibility is currently deterministic and uncertainty is explicit.

---

## 2. Real-world problem research

Global disability prevalence is substantial: the World Health Organization reports that roughly 16% of the global population experiences significant disability, or about 1.3 billion people, and disability is produced by interaction between a person and environmental barriers.[1]

For navigation, the problem is not simply “distance to destination.” It includes:

- ramps without landings or at unsafe gradients;
- missing curb cuts;
- blocked or encroached footpaths;
- temporary construction;
- broken lifts and escalators;
- unsafe crossings;
- crowded platforms and inaccessible boarding;
- inaccessible toilets;
- inconsistent tactile paving;
- poor night lighting;
- noise and visual overload;
- stairs as the only route;
- dated or contradictory map data;
- and the social burden of asking strangers for assistance.

Indian streets add mixed traffic, informal encroachments, monsoon damage, high footfall, inconsistent kerb and surface conditions, crowded public transport, and substantial variation between and within cities. The *Rights of Persons with Disabilities Act, 2016* establishes legal duties for accessibility and non-discrimination.[2]

OpenStreetMap supplies a valuable community-maintained base, but tags such as `wheelchair=yes/no/limited`, `tactile_paving`, `ramp`, `kerb`, width and incline are incomplete and uneven. WAYORA must treat missing OSM attributes as **unknown**, not as absence of a barrier.[3]

Data realism: open data can enable coverage and route context, but it cannot reliably certify a route today. The system needs provenance, confidence, last-verified timestamps and short-lived local observations.

---

## 3. Competitor and research-gap analysis

| Platform | Core function | Target | Public architecture direction | AI capability | Navigation | Accessibility data | Strength | Limitation | Coverage | WAYORA opportunity |
|---|---|---|---|---|---|---|---|---|---|---|
| Google Maps | General mapping and routes | Broad public | Proprietary cloud/map stack | Search, multimodal and live intelligence | Strong | Wheelchair-accessible entrances and places | Scale, live traffic and search | Coverage and route depth vary; cannot personalise every sensory/mobility need | Global | Profile-based route scoring and uncertainty-aware alternatives |
| Wheelmap | Crowd-sourced wheelchair place rating | Wheelchair users | Community map | Limited/none in core public description | Place discovery, not full journeys | Entrance-level wheelchair ratings | Simple categories and community participation | Sparse/inconsistent verification; limited route intelligence | Broad, variable | Evidence freshness, verification and barrier-aware routing |
| Be My Eyes | Live video and AI assistance | Blind/low-vision users | Volunteer + mobile AI | Real-time visual descriptions and agents | Task/scene assistance, not usually turn-by-turn routes | Not primarily a spatial barrier dataset | Human help and wide language availability | Human availability and cost; situational rather than persistent map memory | 150+ countries claimed by service | Persistent route context, barrier memory and opt-in human escalation |
| Lazarillo | Accessible pedestrian navigation | Blind/low-vision users | Accessibility/pedestrian navigation product | Navigation and location context | Outdoor and some venue context | Accessibility points and guidance | Blind-oriented navigation | Coverage and implementation detail vary by deployment | Regional deployments | Add Indian geospatial data, multi-profile scoring and civic repair loop |
| Microsoft Seeing AI | Narrate visual world | Blind/low-vision users | Mobile AI application | OCR, scene/text/barcode recognition | No barrier-aware route engine | Not an accessibility-map source | Strong scene and document understanding | Not a navigation or municipal data system | Mobile markets | Use scene perception as evidence for route segments |
| GoodMaps | Indoor accessible navigation | Blind/low-vision and wheelchair users | Indoor positioning/mapping | Indoor wayfinding | Indoor | Indoor accessibility | Known indoor navigation specialism | Deployment requires venue mapping and positioning infrastructure | Selected venues | Hybrid outdoor-to-indoor waypoints and accessible entrance information |
| NaviLens | Long-range visual signal recognition | Blind/low-vision and general users | Printed visual codes plus mobile app | Code recognition | Location and venue information | On-marker operational information | Fast reading, wide angles, low focusing requirement | Requires infrastructure deployment and marker coverage | 30+ countries claimed by service | QR/NaviLens-like marker layer and dynamic lift/boarding status |
| AccessNow | Accessible-place discovery | Disabled travellers and communities | Map/community platform | Limited | Place discovery | Feature/venue ratings | Community discovery and accessible venue categories | Route connectivity and live infrastructure remain weak | North America and international | Structured barrier schema, verification and authority action tracking |

### Genuine research gaps

1. **Reliable evidence states:** most systems show a place or route but not whether each segment is verified now.
2. **Cross-disability personalisation:** wheelchair, low-vision, deaf, cognitive and elderly requirements need separate dimensions.
3. **Route-to-service continuity:** finding a lift is not enough if the lift status, entrance, platform and destination are not connected.
4. **Civic closure:** reports usually lack accountability, repair status, historical recurrence and before/after proof.
5. **Temporal accessibility:** barriers change; static maps cannot represent reliability over time.
6. **Uncertainty language:** product interfaces rarely explain why information is unknown or outdated.
7. **Indian mixed-mobility context:** standard pedestrian assumptions do not model informal traffic, curb quality and monsoon disruption.
8. **Community verifiability:** high-volume reports need trusted evidence and conflict resolution.

---

## 4. Thirty original WAYORA innovation directions

The ideas below are intentionally implementation-conscious. They include a concrete technical problem, mechanism and prototype path.

| # | Innovation | Real-world problem | Solution | Technical novelty | AI/ML | Data | Architecture | Impact | Complexity | 42-hour prototype |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Accessibility DNA Router** | One route does not fit all disabilities | Multi-dimensional route scoring | Separate dimensions and hard constraints | Multi-objective weighted graph | OSM, profiles, barrier data | NetworkX/PostGIS routing | High | Medium | Profile switch with route explanation |
| 2 | **Barrier-Time Graph** | Temporary obstacles invalidate routes | Time-aware graph overlays | Edge expiration and freshness decay | Temporal graph | Reports, expiry, repair logs | Graph edge invalidation | High | Medium | Time slider and auto reroute |
| 3 | **Curb-Cut Intelligence** | Missing curbs break crossings | Detect curb cuts and crossing geometry | Segment-level kerb map | YOLO + segmentation | Street imagery, OSM | Vision worker + map tiles | High | High | Demo route using curated detections |
| 4 | **Crossing Safety Estimator** | Crossings differ by control and crowd | Score wait, width and control | Sensor-free risk estimate | Gradient Boosting/Rules | Signal, crossing, traffic context | Edge feature scoring | High | Medium | Static feature labels with uncertainty |
| 5 | **Lift-Outage Dependency Watch** | Elevator outage disconnects journeys | Track dependent nodes/edges | Journey dependency chain | Constraint propagation | Transit feed, reports | Graph stage model | High | Medium | Already supported as simulated dependency |
| 6 | **Footpath Width Confidence** | Maps omit usable width | Infer width and confidence | Evidence/confidence fusion | Pose/monocular depth | Segmentation images | Tile-level evidence store | High | High | Manually curated width samples |
| 7 | **Ramp Quality Inspector** | A ramp is not always usable | Inspect gradient, width and landing | Vision-vLM attributes | Depth estimation + VLM | Ramp images and measurements | Async image analysis | High | High | Upload photo and generate review checklist |
| 8 | **Tactile-Paving Detector** | Missed tactile cues harm low-vision users | Detect paving and route breaks | Tile-level tactile coverage | Segmentation | Street imagery | Raster classification | High | High | Curated demo samples |
| 9 | **Obstacle Memory** | Repeated barriers are forgotten | Save recurring local obstructions | Spatial recurrence clustering | DBSCAN + expiry model | Reports, coordinates | Geohash/temporal store | Medium | Medium | Cluster two reports and raise confidence |
| 10 | **Construction-Aware Reroute** | Temporary construction is unpredictable | Predict reroute before arrival | Temporal zone modelling | Time-series anomaly model | Municipal works, reports | Geo temporal service | High | High | Simulated construction window |
| 11 | **Dynamic Accessibility Heat Map** | Users cannot see risk patterns | Aggregate confidence per segment | Kernel-density map with privacy | Spatial clustering | Verified reports | Raster/vector tile | High | Medium | Aggregated corridor heatmap |
| 12 | **Evidence Provenance Card** | Users distrust opaque routes | Display source, age and confidence | Cited route explanations | None | Provenance metadata | API response | High | Low | Route segment provenance panel |
| 13 | **Community Conflict Resolution** | Reports can disagree | Require corroboration and resolution | Evidence-state machine | Rule-based confidence | Reports, votes, resolution | Verification workflow | High | Medium | Confirm/dispute/resolve demo |
| 14 | **Authority Repair Ranker** | Municipal teams lack prioritisation | Rank repairs by impact | Dependency-aware priority | Constraint/utility model | Barriers, graph centrality | Authority engine | High | Medium | Existing priority queue with explanation |
| 15 | **Repair Impact Simulator** | Repair work is hard to prioritise | Predict journeys restored | Network removal/addition test | Graph centrality | Digital twin | Twin API | High | Medium | Already have twin; add impact count |
| 16 | **Accessible Facility Twin** | Entrances/toilets/lifts are disconnected | Digital twin of a venue journey | Graph of facilities and dependencies | Knowledge graph | Venue maps | Neo4j/SQLite graph | High | High | One-station indoor-like twin |
| 17 | **Low-Sensory Route** | Crowds/noise harm some users | Avoid crowd/noise hotspots | Sensory edge dimensions | Multi-objective scoring | Crowd/noise estimates | Route evaluator | High | Medium | Sensory profile and noisy edge |
| 18 | **Cognitive Journey Beacons** | Complex routes overwhelm users | Short, pictorial, reversible steps | Landmark-oriented navigation | Simplification LLM/rules | Route, venue landmarks | Communication pack | High | Medium | Already exists; improve landmarks |
| 19 | **Communication Passport** | Repeatedly explaining needs is burdensome | Generate a shareable assistance card | Structured consent | None/templating | Profile permissions | PWA/local vault | High | Low | Add QR/export and expiry |
| 20 | **Live Deaf/Hard-of-Hearing Alerts** | Announcements are only audio | Visual vibrating captions/alerts | Event-to-alert pipeline | STT + classification | Transit announcements | SSE/push service | High | Medium | Simulated alert feed |
| 21 | **Same-Language Voice Routing** | Mixed-language speech degrades | Preserve language through route commands | Script and romanization detection | ASR+NMT | Language models | ElevenLabs/browser speech | High | Medium | Expand from templates to ASR |
| 22 | **ElevenLabs Context Narrator** | Route speech lacks situational meaning | Produce concise dynamic narration | Controlled response templates | TTS/LLM fallback | Route provenance | Voice API | High | Medium | Narrate one route and barrier |
| 23 | **Offline Evidence Pack** | Low connectivity blocks travel | Cache route and known barriers | Manifest + stale warning | Lightweight classifier | Route tiles/reports | PWA/SQLite | High | Medium | Download a corridor pack |
| 24 | **Edge-First Obstacle Warning** | Cloud CV has latency/privacy cost | Run detection on device | Quantised models | YOLO-Nano/ONNX | Camera frames | Browser/PWA | High | High | ONNX demo on one image |
| 25 | **Privacy-Preserving Spatial Reports** | Location data exposes people | Blur exact image/location | Differential/consent controls | On-device face/plate blur | Reports | Privacy pipeline | High | Medium | Strip EXIF and round coordinates |
| 26 | **Monsoon Disruption Forecast** | Rain creates recurring barriers | Forecast flood/footpath conditions | Open weather + incident fusion | Random Forest/temporal model | Weather, reports, drainage | Predictive service | High | High | Rain-based demo score |
| 27 | **Recurring Barrier Prediction** | Same encroachments return repeatedly | Identify repeated spatial-temporal patterns | Hotspot persistence | Survival analysis | Historical reports | Geospatial analytics | High | Medium | Synthetic weekly recurrence demo |
| 28 | **Transit Lift Dependence Graph** | Lift status and platform are separate | Model station boarding graph | Live dependency propagation | Rule engine | Transit feeds, station data | Graph API | High | Medium | Mock station outage |
| 29 | **Explainable Route Counterfactual** | Users cannot know why a route was rejected | Show minimum barrier changes | Counterfactual route explanation | Search/constraint solver | Graph attributes | Explanation service | High | Medium | “Fix 2 ramps to enable this route” |
| 30 | **Cross-Disability Digital Twin** | Authority repairs may help one group only | Compare route impact across profiles | Multi-profile simulation | Multi-scenario graph | Profiles and infrastructure | Twin API | High | Medium | Compare wheelchair, blind and deaf profiles |

### Advanced technologies, concise integration assessment

| Technology | Problem solved | Why necessary | WAYORA integration | Datasets | Compute | Smartphone/offline | Limitation |
|---|---|---|---|---|---|---|---|
| YOLO / segmentation | Obstacle and facility classification | Fast frame/scene object detection | Image upload or edge camera worker | Ramp, curb, stairs, obstruction datasets | GPU for training; edge/mobile inference | Quantised ONNX/TFLite possible; offline after install | False positives, no accessibility certification |
| Depth estimation | Ramp, curb and obstacle distance | 2D vision cannot infer grade/depth | Mobile camera evidence + uncertainty | Metric depth datasets | Moderate; edge variants | Some offline on-device | Metric scale and calibration uncertain |
| Vision-language models | Explain complex scenes | Human-readable attributes | Post-process verified imagery | Geo-tagged scene descriptions | Cloud preferred initially | Limited offline | Hallucination and privacy |
| Speech recognition | Natural voice navigation | Voice-first access | ElevenLabs/browser/Whisper pipeline | Indian language speech | Cloud or moderate local | Can cache language packs | Mixed-language, dialect and noise |
| ElevenLabs | Natural multilingual TTS | Good voices improve comprehension | Server-side TTS behind templates | Route text | Low API latency; cost | Cloud required | Do not use it for factual routing decisions |
| Graph routing / multi-objective optimisation | Choose personalised usable journeys | Hard constraints plus trade-offs | NetworkX/PostGIS; OSRM geometry | OSM and infrastructure graph | Small to moderate | Cached graph packs | Coverage and stale data |
| Knowledge graph | Facility-to-lift-to-entrance dependencies | Relational context | Venue/journey digital twin | Transit/venue maps | Small | Static bundle | Authoring cost |
| Predictive geospatial analytics | Forecast recurring barriers | Historical patterns matter | Authority scheduling | Barriers/weather/works | Moderate | Low | Needs local longitudinal data |
| Edge AI / PWA | Latency and privacy | Camera and offline use | Worker + local cache | Model assets | Device-dependent | Strong offline potential | Battery and model drift |
| Explainable AI / uncertainty | User trust | Users need reasons | Provenance cards and confidence | Verification metadata | Low | Works offline | Cannot guarantee safety |

---

## 5. Central Accessibility Intelligence Engine

WAYORA already demonstrates the right foundation: deterministic constraints, verification states and profile-specific route evaluation. The recommended engine is a five-stage pipeline:

```text
User requirements
  -> Evidence ingestion
  -> Spatial temporal fusion
  -> Profile constraint evaluation
  -> Multi-objective route ranking
  -> Explanation / uncertainty / alternative
```

### Evidence dimensions

1. **User-specific requirements:** mobility mode, slope, width, walking effort, noise, crowd, visual, hearing and language.
2. **Physical infrastructure:** entrance, ramp, lift, stairs, crossing, kerb and footpath attributes.
3. **Route characteristics:** length, gradient, step count, surface, transit dependency and rest opportunities.
4. **Environmental obstacles:** active/expired barriers, construction, crowd/noise, lighting and weather.
5. **Facility availability:** toilets, rest areas, parking, boarding and services.
6. **Community reports:** status, severity, image evidence and confirmations/disputes.
7. **Evidence confidence:** model confidence and human verification.
8. **Freshness:** report time, expiry, last inspection and provider timestamp.
9. **Alternatives:** route cost, extra distance, uncertainty and recovery action.
10. **Safety:** never state “guaranteed accessible”; present a dynamic estimate and ask for confirmation.

### Separate profile dimensions

| Dimension | Wheelchair | Blind/low vision | Deaf/hard of hearing | Cognitive | Elderly |
|---|---|---|---|---|---|
| Hard constraint | Step-free, width, slope | Safe crossings, tactile paving, audio landmarks | Visual alerts and captions | Low-complexity, familiar landmarks | Rest, distance and surface |
| Sensory penalty | Crowd/noise where relevant | Road traffic cues and visual clutter | PA-only station areas | Overstimulating crowd | Noise and glare |
| Primary evidence | Ramp/lift/width/kerb | Tactile paving/crossing/obstacles | Signage/visual alerts/transit feeds | Reversal points and landmarks | Slope/surface/rest |

### Explanation contract

Every recommendation should return:

- `recommended` or `not usable` state;
- known barriers;
- why each route dimension passed or failed;
- uncertainty percentage and unmapped segments;
- source and last-verified time;
- alternative route and expected extra distance; and
- one plain-language human summary.

---

## 6. India-specific implementation assessment

### Useful open datasets and standards

| Resource | Purpose | Licensing/access consideration |
|---|---|---|
| OpenStreetMap + Overpass | POIs, transport, footways, ramps, crossings and wheelchair tags | ODbL; attribution, derive and share-alike requirements; validate usage and freshness |
| OSRM public/demo or self-hosted routing | Foot, bike or custom routing geometry | Public demo is suitable for prototype; production must use an appropriate policy-compliant endpoint or host its own graph |
| India GeoJSON and state/district boundaries | India visualisation | Verify each source's license and maintain attribution |
| Rights of Persons with Disabilities Act, 2016 | Legal/ethical context | Interpret as policy context, not an engineering certification |
| Accessible India Campaign and Harmonised Guidelines 2021 | Accessible building, pedestrian and transport expectations | Standards evolve; retain official references in the implementation |
| data.gov.in / municipal open datasets | Facilities, transport, civic works and spatial data | Dataset-specific licenses and update rates |

WAYORA can realistically use these sources for:

- base mapping;
- route geometry;
- POI discovery;
- state and district context;
- curb/crossing/ramp hypotheses;
- municipal priority triage;
- and community verification.

It cannot safely certify real-world accessibility from open data alone.

### Language strategy

Tamil, Hindi, English, Kannada, Telugu, Malayalam, Marathi, Bengali and Gujarati are present as UI/voice targets. Punjabi is used in some navigation types and should be aligned across backend and frontend. The prototype should use language-specific templates and controlled vocabulary before attempting generative translation.

For Indian road contexts, a route's “walkability” should include:

- broken or encroached footpaths;
- monsoon puddle/flood zones;
- informal traffic;
- crowd density;
- kerb height;
- mixed side/path use;
- temporary stalls or works;
- and station lift/boarding dependencies.

---

## 7. Top 10 ranked innovations

All scores use the requested 20/20/15/15/15/10/5 scale.

| Rank | Feature | O | I | T | F | U | D | S | Total | Why |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1 | **Cross-Profile Reverse Accessibility Engine** | 18 | 20 | 15 | 14 | 15 | 9 | 4 | 95 | Existing route logic; strong “why/what alternative/what repair” narrative |
| 2 | **Barrier/Time-Aware Accessibility Graph** | 16 | 20 | 14 | 15 | 15 | 9 | 5 | 94 | Directly turns existing barriers and expiry into route decisions |
| 3 | **Authority Repair Impact Simulator** | 17 | 20 | 14 | 14 | 14 | 9 | 5 | 93 | Connects graph centrality to municipalities and civic action |
| 4 | **Evidence Provenance & Uncertainty Card** | 15 | 18 | 13 | 16 | 15 | 10 | 5 | 92 | Builds trust and exposes missing/old evidence |
| 5 | **Lift/Transit Dependency Twin** | 16 | 19 | 14 | 13 | 15 | 9 | 4 | 90 | High social impact and strong graph demonstration |
| 6 | **Ramp/Evidence Photo Inspector** | 16 | 18 | 15 | 12 | 14 | 9 | 4 | 88 | Clear computer vision use case; can be human-verified |
| 7 | **Low-Sensory/Deaf-Visual Alert Routing** | 17 | 18 | 13 | 14 | 14 | 9 | 4 | 89 | Covers non-wheelchair disability dimensions |
| 8 | **Community Conflict/Verification Protocol** | 14 | 18 | 12 | 16 | 14 | 9 | 5 | 88 | Improves data quality and accountability |
| 9 | **Offline Corridor Evidence Pack** | 14 | 17 | 13 | 15 | 15 | 8 | 5 | 87 | Practical for low-connectivity travel |
| 10 | **Recurring Barrier and Monsoon Risk Forecast** | 18 | 19 | 15 | 9 | 13 | 7 | 4 | 85 | Innovative but data-heavy and least immediately feasible |

### Category winners

- **Most innovative:** Cross-profile reverse accessibility engine.
- **Most impactful:** Barrier/time-aware accessibility graph.
- **Strongest AI/ML:** Ramp and obstacle evidence inspector, with uncertainty.
- **Strongest computer vision:** Curb-cut and tactile-paving segmentation.
- **Best geospatial innovation:** temporal barrier graph.
- **Best multilingual feature:** same-language context-aware route voice.
- **Best for wheelchair users:** curb, ramp, lift and path-width dependency graph.
- **Best for blind users:** curb-crossing/tactile intelligence with human escalation.
- **Best for Indian infrastructure:** monsoon/construction and informal obstruction-aware routing.
- **Best overall:** cross-profile barrier-aware journey engine.

The “originality” of a feature is earned by the combination of profile-aware hard constraints, evidence provenance and civic repair feedback—not by simply adding a chatbot or model name.

---

## 8. Five complete WAYORA product directions

### A. WAYORA Evidence Engine

**Tagline:** “Not just is it open? Is it accessible now?”

- **Problem:** Static route maps provide incomplete and stale accessibility information.
- **Core features:** freshness cards, barrier lifecycle, cross-profile route ranking, provenance and alternative routes.
- **Technical architecture:** FastAPI + PostgreSQL/PostGIS + deterministic graph + OSM/OSRM.
- **Models:** no black-box route model; use rules and multi-objective optimisation.
- **Data:** OSM, local graph, community reports, authority inspections.
- **Backend:** route, evidence, barrier and verification services.
- **Frontend:** workspace, map, route explanation, provenance and report flows.
- **Database:** edges/nodes, evidence, verification events, route decisions.
- **API:** `/evidence`, `/routes/compute`, `/barriers`, `/authority/summary`.
- **Workflow:** select profile -> map route -> inspect evidence -> choose route -> monitor barriers.
- **Metrics:** route recall by field inspection, unknown rate, false recommendation rate, time-to-update.
- **Limitations:** cannot certify physical conditions.
- **Scale:** add city-specific graph extracts and evidence workers.

### B. WAYORA Civic Twin

**Tagline:** “Make every repair restore journeys.”

- **Problem:** Reports reach authorities but high-impact repairs are difficult to prioritise.
- **Core features:** digital twin, dependency impact, repair simulation and audit trail.
- **Models:** graph centrality and multi-profile impact calculation.
- **Data:** barrier lifecycle, infrastructure graph and repair outcomes.
- **Backend:** authority engine and scenario API.
- **Frontend:** authority dashboard and before/after twin.
- **Database:** repairs, maintenance orders, interventions and outcome evidence.
- **API:** `/twin/simulate`, `/authority/summary`, `/authority/audit`.
- **Workflow:** identify barrier -> compare repair scenarios -> schedule -> verify outcome.
- **Metrics:** journeys restored, median repair-to-resolution, repeat-barrier rate.
- **Limitations:** requires real municipal data and staff adoption.

### C. WAYORA Sightline

**Tagline:** “Turn camera context into explainable route evidence.”

- **Problem:** Visual barriers change faster than maps.
- **Core features:** photo inspection, curb/ramp/tactile detection, obstacle warnings and evidence upload.
- **Models:** quantised YOLO/segmentation plus depth/VLM review; human verification.
- **Data:** curated Indian imagery with explicit consent/licensing.
- **Backend:** upload, CV worker, evidence verification and privacy pipeline.
- **Frontend:** camera capture, review card and route impact.
- **Database:** image metadata, detections, confidence and human verdict.
- **API:** `/images/inspect`, `/barriers`, `/detections/{id}`.
- **Workflow:** record evidence -> validate image -> propose barrier -> route graph updates.
- **Metrics:** precision/recall, calibration, latency, false alarm rate.
- **Limitations:** camera-only systems cannot establish safe gradients or all hidden conditions.

### D. WAYORA Voice & Cognitive Navigator

**Tagline:** “A route you can understand and repeat.”

- **Problem:** Complex visual interfaces and mixed-language speech are inaccessible.
- **Core features:** same-language speech, simplified route cards, communication passport and visual captions.
- **Models:** Indian-language ASR/TTS and template-driven navigation; ElevenLabs for voices only.
- **Data:** controlled route phrases and local landmarks.
- **Backend:** voice session, STT/TTS and route narration.
- **Frontend:** voice drawer, live captions and cognitive journey steps.
- **API:** `/voice/chat`, `/voice/stt`, `/voice/tts`, `/communication/pack`.
- **Workflow:** ask in native language -> confirm destination -> receive short steps -> escalate when uncertain.
- **Metrics:** task success, language accuracy, interruption success, narration comprehension.
- **Limitations:** no autonomous or unsafe navigation claims.

### E. WAYORA Resilient City Pack

**Tagline:** “Carry the latest accessible journey offline.”

- **Problem:** Connectivity and live map data fail on busy or rural journeys.
- **Core features:** offline corridor graph, evidence TTL, transfer-at-risk warnings and PWA sync.
- **Models:** lightweight route graph and cached embeddings only.
- **Data:** corridor extracts, barriers, language assets and selected imagery.
- **Backend:** signed pack manifest and sync endpoint.
- **Frontend:** PWA install, cached route and text captions.
- **Database:** service worker cache and local SQLite/IndexedDB.
- **API:** `/packs`, `/sync`, `/barriers/feed`.
- **Workflow:** download pack -> travel -> refresh when available -> never hide stale warning.
- **Metrics:** install success, offline task success, stale-data exposure.
- **Limitations:** no live camera or full-city coverage.

---

## 9. Recommended evolution strategy

**Recommended:** evolve WAYORA as an **Evidence-Backed Accessibility Journey Engine**.

Do not begin with a general-purpose AI chatbot or promise universal real-time navigation. The defensible differentiation is:

1. profile-specific deterministic routing;
2. barrier and infrastructure evidence states;
3. route explanations and alternatives;
4. digital-twin repair impact;
5. community and authority verification; and
6. accessibility communication across languages and disability modes.

### Target architecture

```text
Users / Caregiver / Inspector
        |
React PWA + MapLibre
        |
FastAPI Gateway
        |
+-------+---------+----------------+
| Route/evidence  | Voice/session   | Authority/twin
| services        | services        | services
+-------+---------+----------------+
        |
PostgreSQL/PostGIS or SQLite demo
        |
OSM/OSRM  |  Transit feeds  |  Vision worker  |  ElevenLabs
```

Every route response should include route candidates, segment compatibility, evidence source, confidence, freshness and reverse recovery.

### 42-hour implementation roadmap

| Phase | Hours | Deliverables | Completion criteria |
|---|---:|---|---|
| 1. Repository audit and MVP scope | 0–4 | Audit, prototype persona, route/evidence demo, task split | One primary path selected; owners assigned; no speculative dependency |
| 2. Core frontend/backend/data | 4–14 | Route UI, fixed source data, barrier reports, profile selection | End-to-end route, barrier and profile flow runs locally |
| 3. Intelligence and evidence | 14–28 | Provenance cards, route explanation, reverse plan, twin scenario, photo/voice integration | 2 usable route alternatives; barriers alter route; evidence shown |
| 4. Testing and evaluation | 28–36 | Backend tests, frontend tests, scripted user journeys, performance pass | Field-style fixtures pass; no “unknown” marked accessible; no console/API-critical failure |
| 5. Polish/deploy/demo | 36–42 | Deploy, documentation, demo script, fallback mode and presentation | Public demo opens; reset demo works; 3-minute demo and 1-minute backup |

### Capability status for the 42-hour prototype

**Fully working:**

- profile selection;
- deterministic route ranking;
- barrier report and resolution;
- reverse plan;
- provenance and unknown-state UI;
- state/POI search;
- text/voice interface fallback;
- authority summary and digital-twin demonstration.

**Simulated:**

- live lift status;
- live crowd/noise;
- ramp/obstacle CV;
- transit ETAs;
- municipal repair APIs;
- exact sidewalk geometry in broad regions.

**Future research:**

- indoor positioning;
- real-time 3-D perception;
- predictive flood/works models;
- city-wide evidence certification;
- signed municipal work orders.

---

## 10. Technical implementation plan

### Preserve and extend the existing stack

- **Frontend:** React, TypeScript, Tailwind, Motion, MapLibre.
- **Backend:** FastAPI, Pydantic, existing graph and provider services.
- **Database:** SQLite for demo; Supabase/PostgreSQL/PostGIS for production.
- **Routing:** existing corridor graph as demo source; OSRM for road geometry; a custom weighted graph for accessibility constraints.
- **AI:** deterministic ML-free routing now; add vision worker and Indian-language ASR only after evidence requirements are defined.
- **Voice:** browser speech fallback plus ElevenLabs for opt-in TTS/STT.
- **Deployment:** Vercel frontend and Render/VPS/serverless FastAPI backend.

### Minimum API additions

- `POST /api/evidence/verify`
- `GET /api/routes/{id}/explanation`
- `GET /api/segments/{id}/provenance`
- `POST /api/twin/compare-profiles`
- `POST /api/images/inspect`
- `GET /api/packs/{corridor}`

Existing endpoints should remain stable.

### Database evolution

Add:

- `evidence_events`
- `verification_events`
- `segment_attribute_history`
- `barrier_verifications`
- `route_decision_logs`
- `repair_actions`
- `cv_detection_results`
- `offline_pack_manifest`

Do not train or cache personal live location indefinitely.

---

## 11. Evaluation methodology

### Measurable experiments

1. **Unknown-safe routing:** inject 100 missing edge attributes; assert unknown/caution is never labelled accessible.
2. **Barrier removal:** create temporary, resolved and expired barriers; assert their active graph treatment is correct.
3. **Profile correctness:** compare wheelchair, low-vision, deaf and cognitive profiles on identical routes.
4. **CV precision/recall:** evaluate ramp, curb-cut, stairs and obstruction classes by held-out Indian/urban data.
5. **Calibration:** compare detection confidence with observed accuracy and publish reliability curves.
6. **Voice language parity:** test Tamil, Hindi and English route prompts with native speakers.
7. **User task success:** 20 participants complete route selection, barrier report and assistance request tasks.
8. **Trust and explanation:** test whether users can explain why a route was recommended and understand uncertainty.
9. **Authority impact:** compare repair ranking against journey restoration count in a digital twin.
10. **Performance:** route calculation <500 ms for corridor demo; evidence feed and UI updates measured by 95th percentile.

### Judge-level scorecard

| Criterion | Honest assessment |
|---|---|
| Problem significance | Strong |
| Innovation | Strong because of evidence, dependency and reverse-planning concepts |
| Technical depth | Stronger than a typical map prototype |
| AI/ML contribution | Currently moderate; deterministic graph is the core; CV/ASR are still demonstrations |
| Accessibility impact | Strong; multiple profiles and interface controls |
| UX | Strong but could be simpler for novice and low-cognitive-load users |
| Working implementation | Strong for a hackathon; curated and local data remain central |
| Measurable evaluation | Tests exist, but real-world accessibility validation needs field studies |
| Feasibility | High for 42-hour MVP |
| Scalability | Medium until data ingestion and PostGIS/geometry infrastructure are complete |

WAYORA is different from a conventional map because it combines hard profile constraints, uncertainty, barrier lifecycle, reverse recovery and civic repair. It is not unique merely for supporting voice or having a camera.

### Weaknesses to disclose

- curated corridor nodes can look broader than real coverage;
- OSM completeness cannot certify Indian street conditions;
- photo brightness/contrast is not object detection;
- ElevenLabs/network functions are environment dependent;
- no real indoor positioning;
- no live transit/lift feed;
- no field-validated CV model;
- no municipal work-order integration;
- no longitudinal dataset for prediction.

---

## 12. Likely judge questions and prepared answers

**What makes a route accessible?**  
WAYORA uses profile-specific constraints plus evidence confidence. It does not declare accessibility from one generic score.

**How do you prevent AI hallucinations?**  
Routing and route compatibility remain deterministic. AI can interpret evidence or speech, but route decisions use structured graph attributes and explicit uncertainty.

**How accurate is the CV?**  
The current Pillow implementation does not detect objects. It is a human-verification/photo-usability heuristic. Real CV requires validated labels, calibration and a field study.

**How is this different from Google Maps?**  
WAYORA's focus is profile-specific hard constraints, evidence freshness, reverse recovery and repair impact. Google Maps has broader coverage and should remain a complementary base in a production system.

**How does it work in India?**  
The prototype uses local corridor data and optional OSM/OSRM providers. It supports Indian languages and can model mixed traffic, lifts, footpaths and monsoon/construction barriers, but coverage must be validated locally.

**What happens without internet?**  
Today, cached UI and local SQLite can work in part, and browser speech may work depending on the device. The future target is signed offline corridor packs with stale-data warnings.

**Can the system guarantee safety?**  
No. WAYORA should always describe estimated compatibility and current uncertainty. A user must still observe the environment and can decline or request assistance.

**How do community reports avoid abuse?**  
Use status transitions, duplicate/near-duplicate clustering, confirmation/dispute counts, expiry and authority/human review. Do not let a single report become an inaccessible route block automatically.

**How do you protect privacy?**  
Minimise location and voice retention, strip image metadata, support anonymous reports, require consent for live voice and caregiver permissions, and avoid public exact paths by default.

**What is the strongest immediate demo?**  
Choose wheelchair profile, show an unknown/unusable segment and an active barrier, switch a low-sensory profile, demonstrate a route alternative and reverse recovery, then show a repair scenario and updated journey impact.

---

## 13. Research references

1. World Health Organization, *Disability*, key facts and health equity overview: https://www.who.int/news-room/fact-sheets/detail/disability-and-health
2. India Code, *Rights of Persons with Disabilities Act, 2016*: https://legislative.gov.in/actsofparliamentfromtheyear/rights-of-persons-with-disabilities-act-2016/
3. OpenStreetMap Wiki, `wheelchair` key: https://wiki.openstreetmap.org/wiki/Key:wheelchair
4. OpenStreetMap, accessibility tags and community schema: https://wiki.openstreetmap.org/wiki/Disabilities
5. OSRM API documentation: https://project-osrm.org/docs/v5.24.0/api/
6. Overpass API: https://overpass-api.de/
7. Wheelmap: https://wheelmap.org/
8. Be My Eyes: https://www.bemyeyes.com/
9. Seeing AI: https://www.seeingai.com/
10. GoodMaps: https://www.goodmaps.com/
11. NaviLens: https://www.navilens.com/
12. AccessNow: https://accessnow.com/
13. Lazarillo: https://lazarillo.app/
14. Google Maps accessibility information: https://support.google.com/maps/answer/10069421
15. India Department of Empowerment of Persons with Disabilities, Accessible India Campaign: https://accessibleindia.gov.in/
16. data.gov.in: https://www.data.gov.in/
17. Ministry of Housing and Urban Affairs / Smart Cities resources: https://smartcities.gov.in/
18. W3C WAI, Web Content Accessibility Guidelines: https://www.w3.org/WAI/standards-guidelines/wcag/

## Final deliverables checklist

- [x] Existing project audit
- [x] 30 innovation ideas
- [x] Competitor analysis
- [x] Research gap analysis
- [x] Top 10 ranked innovations
- [x] Five complete product directions
- [x] Final recommended WAYORA evolution
- [x] Architecture diagram
- [x] 42-hour roadmap
- [x] Technical implementation plan
- [x] Evaluation methodology
- [x] Research references and dataset links
- [x] Judge questions and answers
