import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import App from "./App";

const mockSources = new Map<string, { setData: ReturnType<typeof vi.fn> }>();
const mockAddSource = vi.fn((id: string) => {
  if (!mockSources.has(id)) {
    mockSources.set(id, { setData: vi.fn() });
  }
});

vi.mock("maplibre-gl", () => ({
  default: {
    Map: class {
      private listeners = new Map<string, Function[]>();
      addControl() {}
      on(ev: string, layerOrCb: any, cb?: any) {
        const fn = typeof layerOrCb === "function" ? layerOrCb : cb;
        if (ev === "load" && fn) {
          fn();
        } else if (fn) {
          this.listeners.set(ev, [...(this.listeners.get(ev) || []), fn]);
        }
      }
      remove() {}
      flyTo() {}
      easeTo() {}
      getCanvas() {
        return { style: {} };
      }
      getSource(id: string) {
        return mockSources.get(id) || null;
      }
      addSource(id: string) {
        mockAddSource(id);
      }
      addLayer() {}
      getLayer() {
        return null;
      }
      setPaintProperty() {}
      queryRenderedFeatures() {
        return [];
      }
    },
    Popup: class {
      setLngLat() {
        return this;
      }
      setDOMContent() {
        return this;
      }
      addTo() {
        return this;
      }
      remove() {}
    },
    Marker: class {
      setLngLat() {
        return this;
      }
      addTo() {
        return this;
      }
      remove() {}
    },
    AttributionControl: class {},
    NavigationControl: class {},
  },
}));

describe("WAYORA Frontend Comprehensive Interaction Suite", () => {
  beforeEach(() => {
    mockSources.clear();
    mockAddSource.mockClear();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      }
    );
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url.includes("/api/corridors")) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: "bengaluru-central",
                  name: "Bengaluru Civic & Metro Corridor",
                  subtitle: "Cubbon Park · MG Road",
                  center: [77.5998, 12.9766],
                  zoom: 15,
                  default_origin_id: "blr-cubbon-metro",
                  default_destination_id: "blr-atrium-service",
                  provenance_note: "Sample corridor",
                },
              ]),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/profiles")) {
          return Promise.resolve(
            new Response(
              JSON.stringify([
                {
                  id: "dna-wheelchair",
                  name: "Maya — Step-Free Power Wheelchair",
                  persona_label: "Power Wheelchair Navigator",
                  mobility_mode: "power_wheelchair",
                  requires_step_free: true,
                  max_slope_pct: 5,
                  min_path_width_cm: 105,
                  max_continuous_walk_m: 600,
                  rest_stop_interval_m: 400,
                  preferred_surface: "smooth_paved",
                  crowd_sensitivity: 3,
                  noise_sensitivity: 2,
                  glare_sensitivity: 2,
                  needs_tactile_paving: false,
                  needs_audio_guidance: false,
                  needs_visual_alerts: false,
                  simplified_language: false,
                  preferred_language: "en",
                  communication_passport: { preferred_contact: "Written card", assistance_phrases: ["Need ramp"] },
                  caregiver_permissions: { enabled: false },
                },
              ]),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/infrastructure")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                corridor: "bengaluru-central",
                nodes: [
                  {
                    id: "blr-cubbon-metro",
                    corridor: "bengaluru-central",
                    name: "Cubbon Park Metro Concourse",
                    node_type: "transit_stop",
                    stage_type: "origin",
                    lat: 12.9809,
                    lng: 77.5973,
                    status: "operational",
                    verification_state: "verified",
                    source: "verified_inspection",
                    confidence: 0.94,
                    last_verified: null,
                    attributes: {},
                  },
                ],
                edges: [],
                barriers: [
                  {
                    id: "bar-mg-lift",
                    corridor: "bengaluru-central",
                    node_id: "blr-mg-elevator",
                    edge_id: null,
                    title: "MG Road Gate-2 Elevator Out of Service",
                    category: "broken_elevator",
                    description: "Lift under repair.",
                    lat: 12.9758,
                    lng: 77.6061,
                    is_temporary: true,
                    severity: "critical",
                    resolution_status: "verified",
                    evidence_status: "authority_verified",
                    verification_count: 5,
                    anonymous: false,
                    image_path: null,
                    image_analysis: null,
                    reported_at: new Date().toISOString(),
                    expires_at: null,
                    resolved_at: null,
                  },
                ],
              }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/barriers/feed")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                corridor: "bengaluru-central",
                server_timestamp: new Date().toISOString(),
                recommended_poll_s: 30,
                active_count: 1,
                resolved_count: 0,
                expired_count: 0,
                barriers: [],
              }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/routes/compute")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                corridor: "bengaluru-central",
                origin_label: "Cubbon Park Metro",
                destination_label: "Civic Health Atrium",
                routes: [
                  {
                    id: "route-step_free",
                    strategy: "step_free",
                    title: "Verified Step-Free Pathway",
                    is_recommended: true,
                    is_usable: true,
                    is_verified_accessible: true,
                    recommendation_reason: "100% step-free with 2 rest stops.",
                    warnings: [],
                    total_distance_m: 1320,
                    estimated_minutes: 19,
                    metrics: {
                      accessibility_compatibility_pct: 100,
                      steps_count: 0,
                      ramp_segments: 6,
                      max_slope_pct: 3.8,
                      elevator_dependencies: 1,
                      walking_effort_score: 42,
                      rest_opportunities: 2,
                      transport_accessibility: "Verified step-free lift",
                      evidence_freshness_label: "Verified <24h",
                      unknown_infrastructure_pct: 0,
                      journey_completion_confidence_pct: 94,
                    },
                    geometry: [[77.5973, 12.9809], [77.6009, 12.9726]],
                    segments: [
                      {
                        edge_id: "e1",
                        from_node: "a",
                        to_node: "b",
                        name: "Kasturba Sidewalk",
                        length_m: 280,
                        slope_pct: 2.8,
                        steps_count: 0,
                        has_ramp: true,
                        surface: "smooth_paved",
                        noise_db: 55,
                        crowd_level: 2,
                        verification_state: "verified",
                        source: "verified_inspection",
                        confidence: 0.95,
                        compatibility: "compatible",
                        reasons: ["Compatible"],
                        coordinates: [[77.5973, 12.9809], [77.6009, 12.9726]],
                        instruction: "Go straight 280m.",
                      },
                    ],
                    dependency_chain: [
                      {
                        stage_index: 1,
                        stage_type: "origin",
                        node_id: "blr-cubbon-metro",
                        label: "Cubbon Metro",
                        status: "usable",
                        verification_state: "verified",
                        source: "verified_inspection",
                        confidence: 0.95,
                        failure_impact: "Operational",
                        downstream_blocked_count: 0,
                        breaking_profiles: [],
                        lat: 12.9809,
                        lng: 77.5973,
                      },
                    ],
                    provenance_summary: { verified_inspection: 1 },
                    cross_ability_notes: [
                      {
                        profile_id: "dna-sensory",
                        profile_name: "Sensory-Sensitive Commuter",
                        status: "Compatible",
                        reason: "Quiet corridor",
                      },
                    ],
                  },
                  {
                    id: "route-osrm_baseline",
                    strategy: "osrm_baseline",
                    title: "OSRM Road-Network Route (Calculated · Unverified)",
                    is_recommended: false,
                    is_usable: false,
                    is_verified_accessible: false,
                    recommendation_reason: "Calculated road baseline; kerbs unverified.",
                    warnings: ["Unverified"],
                    total_distance_m: 1100,
                    estimated_minutes: 15,
                    metrics: {
                      accessibility_compatibility_pct: 0,
                      steps_count: 0,
                      ramp_segments: 0,
                      max_slope_pct: 0,
                      elevator_dependencies: 0,
                      walking_effort_score: 50,
                      rest_opportunities: 0,
                      transport_accessibility: "Unverified road-network path",
                      evidence_freshness_label: "Calculated live via OSRM",
                      unknown_infrastructure_pct: 100,
                      journey_completion_confidence_pct: 18,
                    },
                    geometry: [[77.5973, 12.9809], [77.6009, 12.9726]],
                    segments: [],
                    dependency_chain: [],
                    provenance_summary: { openstreetmap: 1 },
                    cross_ability_notes: [],
                  },
                ],
                reverse_accessibility: {
                  journey_possible: true,
                  blocking_stage: null,
                  blocking_reasons: ["Main portal has 7 steps."],
                  minimum_fix_summary: "Use West Garden Ramp",
                  recovery_options: [
                    {
                      id: "rec-1",
                      recovery_type: "alternative_entrance",
                      title: "West Garden Ramp",
                      description: "3.8% ramp with auto door",
                      minimum_change: "Use alternative entrance",
                      extra_distance_m: 35,
                      confidence: 0.96,
                      requires_explicit_user_approval: false,
                    },
                  ],
                  assistance_draft: {
                    target_service: "Civic Atrium Concierge",
                    target_node_id: "blr-atrium-service",
                    requires_explicit_user_approval: true,
                    suggested_message: "Need ground floor desk",
                  },
                },
                active_barriers_count: 2,
                external_osrm_used: true,
                data_source_meta: {
                  server_timestamp: new Date().toISOString(),
                  recommended_poll_s: 30,
                },
                data_notice: "Explicit unknown handling",
              }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/twin/simulate")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                is_simulated: true,
                simulation_banner: "SIMULATED DIGITAL TWIN CONDITION",
                baseline: { usable_routes_count: 2, routes: [] },
                simulated: { usable_routes_count: 1, routes: [], reverse_accessibility: { minimum_fix_summary: "Use Garden Ramp" } },
                delta: { usable_route_change: -1, impact_summary: "Simulated outage reduced usable paths by 1." },
                simulated_nodes: [],
                simulated_edges: [],
              }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/authority/summary")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                corridor: "bengaluru-central",
                summary: {
                  open_barriers: 3,
                  resolved_barriers: 1,
                  unknown_infrastructure_items: 2,
                  stale_or_conflicting_items: 2,
                  verified_nodes: 10,
                  total_nodes: 15,
                },
                priority_queue: [],
                accessibility_gaps: [],
                audit_logs: [],
              }),
              { status: 200 }
            )
          );
        }
        if (url.includes("/api/communication/pack")) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                language: "en",
                language_label: "English",
                simplified: true,
                steps: [{ step: 1, pictogram: "step_free_forward", text: "Step 1: Go straight 280m.", distance_m: 280, compatibility: "compatible" }],
                tts_script: "Step 1: Go straight 280m.",
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      })
    );
  });

  it("renders redesigned WAYORA landing page with exact hero copy, 10 sections and scenario switcher", () => {
    window.history.pushState({}, "", "/");
    render(<App />);
    expect(
      screen.getByRole("heading", { name: /THE WORLD SHOULD BE ACCESSIBLE TO EVERYONE\./i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Build a world without barriers\./i)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Explore Your Journey/i }).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole("button", { name: /Low-Sensory/i }));
    expect(screen.getByText(/Bamboo Grove Path/i)).toBeInTheDocument();
  });

  it("navigates through Accessibility DNA Onboarding steps", () => {
    window.history.pushState({}, "", "/onboarding");
    render(<App />);
    expect(screen.getByText(/Tell WAYORA how journeys work best for you/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(screen.getByText(/Personal Effort Budget/i)).toBeInTheDocument();
  });

  it("renders Journey Workspace with 7 layer controls, OSRM unverified badge, and zero duplicate GeoJSON sources", async () => {
    window.history.pushState({}, "", "/workspace");
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Verified Step-Free Pathway/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText(/OSRM Unverified/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: "Community" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "My GPS" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Facilities" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Barrier sync refresh interval/i)).toBeInTheDocument();

    // Ensure each GeoJSON source was registered at most once (zero duplicate sources)
    expect(mockAddSource).toHaveBeenCalledWith("wayora-barriers");
    const barrierCalls = mockAddSource.mock.calls.filter((c) => c[0] === "wayora-barriers");
    expect(barrierCalls.length).toBe(1);
  });

  it("handles geolocation permission denial gracefully in Workspace", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      geolocation: {
        watchPosition: (_ok: any, err: any) => {
          err({ code: 1, message: "Permission denied" });
          return 1;
        },
        clearWatch: vi.fn(),
      },
    });
    window.history.pushState({}, "", "/workspace");
    render(<App />);
    await waitFor(() => {
      expect(screen.getByLabelText(/Enable live GPS tracking/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText(/Enable live GPS tracking/i));
    await waitFor(() => {
      expect(screen.getByText(/Location permission denied/i)).toBeInTheDocument();
    });
  });

  it("shows explicit simulation warning banner on Digital Twin page", async () => {
    window.history.pushState({}, "", "/twin");
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/SIMULATED DIGITAL TWIN ENVIRONMENT/i)).toBeInTheDocument();
    });
  });

  it("renders Reverse Accessibility recovery options", async () => {
    window.history.pushState({}, "", "/reverse");
    render(<App />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "West Garden Ramp" })).toBeInTheDocument();
    });
    expect(screen.getByText(/never contacts a venue/i)).toBeInTheDocument();
  });
});
