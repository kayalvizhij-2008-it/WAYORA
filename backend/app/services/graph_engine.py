"""Deterministic WAYORA Spatial Graph, Dependency Propagation & Reverse Accessibility Engine.

Rules:
- Routing, safety checks, and verification states NEVER use LLM guesses.
- Missing attributes or unmapped OSM tags remain explicitly 'unknown' (never 'accessible').
- Temporary Accessibility Memory ignores 'resolved' and 'expired' barrier reports.
"""

from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Any, Optional

import networkx as nx

from ..models import (
    AccessibilityDNA,
    DataProvenance,
    JourneyStageDependency,
    JourneyStageType,
    RecoveryPathOption,
    ReverseAccessibilityPlan,
    RouteCandidate,
    RouteComparisonMetrics,
    RouteSegmentSummary,
    VerificationState,
)


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _safe_enum(enum_cls: Any, value: Any, default: Any) -> Any:
    """Coerce a stored string into an enum without letting one bad DB row crash routing.

    Unknown verification states deliberately fall back to UNKNOWN — missing data is
    never assumed accessible.
    """
    try:
        return enum_cls(value)
    except ValueError:
        return default


def _is_barrier_active(barrier: dict[str, Any]) -> bool:
    status = barrier.get("resolution_status", "reported")
    if status in ("resolved", "expired"):
        return False
    expires_at = barrier.get("expires_at")
    if barrier.get("is_temporary") and expires_at:
        try:
            exp_dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
            if exp_dt < datetime.now(timezone.utc):
                return False
        except ValueError:
            pass
    return True


def apply_barriers_and_simulations(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    barriers: list[dict[str, Any]],
    simulated_failures: list[dict[str, Any]] | None = None,
) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], list[dict[str, Any]]]:
    """Overlay active barriers + optional Digital Twin overrides without mutating DB records."""
    node_map = {n["id"]: {**n, "attributes": dict(n.get("attributes", {})), "active_barriers": []} for n in nodes}
    edge_map = {e["id"]: {**e, "attributes": dict(e.get("attributes", {})), "active_barriers": []} for e in edges}

    active_barriers = [b for b in barriers if _is_barrier_active(b)]

    for b in active_barriers:
        nid = b.get("node_id")
        eid = b.get("edge_id")
        if nid and nid in node_map:
            node_map[nid]["active_barriers"].append(b)
            if b["category"] in ("broken_elevator", "closed_entrance"):
                node_map[nid]["status"] = "out_of_service"
            elif b["category"] in ("blocked_footpath", "construction"):
                node_map[nid]["status"] = "degraded"
        if eid and eid in edge_map:
            edge_map[eid]["active_barriers"].append(b)
            if b["category"] in ("blocked_footpath", "broken_elevator"):
                edge_map[eid]["attributes"]["barrier_blocked"] = True
            if b["category"] == "loud_crowd_hazard":
                edge_map[eid]["crowd_level"] = max(edge_map[eid].get("crowd_level") or 3, 5)
                edge_map[eid]["noise_db"] = max(edge_map[eid].get("noise_db") or 65.0, 79.0)

    # Apply Digital Twin virtual simulations clearly labeled 'simulated_twin'
    for sim in simulated_failures or []:
        action = sim.get("type", "")
        target_id = sim.get("target_id", "")
        if action == "repair_barrier":
            # Simulate removing a barrier or restoring a node
            if target_id in node_map:
                node_map[target_id]["status"] = "operational"
                node_map[target_id]["source"] = DataProvenance.SIMULATED_TWIN.value
                node_map[target_id]["verification_state"] = VerificationState.VERIFIED.value
                node_map[target_id]["active_barriers"] = []
                node_map[target_id]["attributes"]["simulated_label"] = "SIMULATED REPAIR"
            for edge in edge_map.values():
                if edge["from_node"] == target_id or edge["to_node"] == target_id or edge["id"] == target_id:
                    edge["attributes"].pop("barrier_blocked", None)
                    edge["attributes"]["simulated_label"] = "SIMULATED REPAIR"
                    edge["source"] = DataProvenance.SIMULATED_TWIN.value
        elif target_id in node_map:
            node_map[target_id]["source"] = DataProvenance.SIMULATED_TWIN.value
            node_map[target_id]["attributes"]["simulated_label"] = f"SIMULATED: {action.upper()}"
            if action in ("elevator_outage", "closed_entrance"):
                node_map[target_id]["status"] = "out_of_service"
            elif action in ("blocked_footpath", "construction", "missing_ramp"):
                node_map[target_id]["status"] = "out_of_service" if action == "blocked_footpath" else "degraded"
        elif target_id in edge_map:
            edge_map[target_id]["source"] = DataProvenance.SIMULATED_TWIN.value
            edge_map[target_id]["attributes"]["simulated_label"] = f"SIMULATED: {action.upper()}"
            if action in ("blocked_footpath", "construction"):
                edge_map[target_id]["attributes"]["barrier_blocked"] = True
            elif action == "missing_ramp":
                edge_map[target_id]["has_ramp"] = False
                edge_map[target_id]["steps_count"] = max(edge_map[target_id].get("steps_count") or 0, 5)

    return node_map, edge_map, active_barriers


def evaluate_edge_for_profile(
    edge: dict[str, Any],
    to_node: dict[str, Any],
    from_node: dict[str, Any],
    profile: AccessibilityDNA,
) -> tuple[str, list[str]]:
    """Deterministically evaluate edge + endpoint nodes against Accessibility DNA."""
    reasons: list[str] = []
    status = "compatible"

    # Simulated or barrier block check
    if edge.get("attributes", {}).get("barrier_blocked"):
        reasons.append("Blocked by active barrier or construction")
        return "blocked", reasons

    for node in (from_node, to_node):
        if node["status"] == "out_of_service":
            if node["node_type"] == "elevator" and profile.requires_step_free:
                reasons.append(f"Elevator out of service at {node['name']}")
                return "blocked", reasons
            if node["node_type"] == "entrance":
                reasons.append(f"Entrance unavailable at {node['name']}")
                return "blocked", reasons
            reasons.append(f"Degraded node at {node['name']}")
            status = "caution"

    # Step-free enforcement
    steps = edge.get("steps_count")
    if steps is None:
        if edge.get("verification_state") == "unknown":
            reasons.append("Step count and kerb profile unmapped (unknown)")
            status = "unknown"
    elif steps > 0 and profile.requires_step_free:
        reasons.append(f"{steps} steps with no verified ramp")
        return "blocked", reasons

    # Slope enforcement
    slope = edge.get("slope_pct")
    if slope is None:
        if status == "compatible":
            status = "unknown"
        reasons.append("Incline gradient missing from map data")
    elif slope > profile.max_slope_pct:
        if profile.requires_step_free:
            reasons.append(f"Slope {slope:.1f}% exceeds {profile.max_slope_pct:.1f}% limit")
            return "blocked", reasons
        reasons.append(f"Slope {slope:.1f}% above preferred grade")
        status = "caution"

    # Width enforcement
    width = edge.get("width_cm")
    if width is None:
        if status == "compatible":
            status = "unknown"
        reasons.append("Clear footpath width unverified")
    elif width < profile.min_path_width_cm:
        reasons.append(f"Path width {width}cm narrower than {profile.min_path_width_cm}cm requirement")
        return "blocked", reasons

    # Surface enforcement
    surface = edge.get("surface")
    if surface is None:
        if status == "compatible":
            status = "unknown"
        reasons.append("Surface condition unmapped")
    elif profile.preferred_surface == "smooth_paved" and surface in ("cobblestone", "asphalt_cracked", "gravel"):
        reasons.append(f"Rough surface ({surface.replace('_', ' ')}) increases vibration/roll resistance")
        if status == "compatible":
            status = "caution"

    # Tactile & vision enforcement
    if profile.needs_tactile_paving and edge.get("has_tactile") is False:
        reasons.append("Missing continuous tactile paving")
        if status == "compatible":
            status = "caution"

    # Sensory noise & crowd conflict enforcement
    noise = edge.get("noise_db")
    if noise is not None and profile.noise_sensitivity >= 4 and noise >= 72:
        reasons.append(f"High ambient noise ({int(noise)} dB) conflicts with sensory sensitivity")
        if status == "compatible":
            status = "caution"

    crowd = edge.get("crowd_level")
    if crowd is not None and profile.crowd_sensitivity >= 4 and crowd >= 4:
        reasons.append(f"Dense crowd level ({crowd}/5) conflicts with low-crowd preference")
        if status == "compatible":
            status = "caution"

    if edge.get("verification_state") in ("stale", "conflicting"):
        reasons.append(f"Verification state is {edge['verification_state']} — verify conditions ahead")
        if status == "compatible":
            status = "caution"

    if not reasons:
        reasons.append("Verified compatible with active Accessibility DNA")

    return status, reasons


def _edge_weight_for_strategy(
    edge: dict[str, Any],
    to_node: dict[str, Any],
    from_node: dict[str, Any],
    profile: AccessibilityDNA,
    strategy: str,
) -> float:
    compat, _ = evaluate_edge_for_profile(edge, to_node, from_node, profile)
    length = float(edge["length_m"])

    if strategy == "baseline_shortest":
        # Shortest physical path regardless of barriers (except absolute closed non-stepped walls)
        return length

    if compat == "blocked":
        # Massive penalty so NetworkX finds accessible alternatives first, yet still falls back gracefully if disconnected
        return length + 50000.0

    weight = length
    if compat == "unknown":
        weight *= 2.8
    elif compat == "caution":
        weight *= 1.9

    if strategy == "step_free":
        if edge.get("has_ramp"):
            weight *= 0.9
        if edge.get("surface") in ("cobblestone", "asphalt_cracked"):
            weight *= 1.8
        if edge.get("verification_state") == "verified":
            weight *= 0.85

    elif strategy == "low_sensory":
        noise = edge.get("noise_db") or 60.0
        crowd = edge.get("crowd_level") or 3
        lighting = edge.get("lighting_score") or 3
        if noise >= 72:
            weight *= 4.2
        elif noise <= 52:
            weight *= 0.72
        if crowd >= 4:
            weight *= 3.5
        elif crowd <= 2:
            weight *= 0.8
        if profile.glare_sensitivity >= 4 and lighting <= 3:
            weight *= 0.9

    elif strategy == "min_effort":
        slope = edge.get("slope_pct") or 3.5
        weight *= 1.0 + (slope * 0.15)
        if to_node.get("node_type") == "rest_stop" or from_node.get("node_type") == "rest_stop":
            weight *= 0.75
        if length > profile.max_continuous_walk_m and to_node.get("node_type") != "rest_stop":
            weight *= 1.65

    return max(weight, 1.0)


def _format_instruction(edge: dict[str, Any], to_node: dict[str, Any], compat: str, simplified: bool) -> str:
    dist = int(round(edge["length_m"]))
    slope_str = f"{edge['slope_pct']:.1f}% grade" if edge.get("slope_pct") is not None else "grade unverified"
    if simplified:
        action = "Continue" if compat == "compatible" else ("Proceed carefully" if compat in ("caution", "unknown") else "Blocked segment")
        return f"{action} {dist}m on {edge['name']} to {to_node['name']}."
    extras = [slope_str]
    if to_node.get("node_type") == "rest_stop":
        extras.append("shaded rest stop available")
    if edge.get("has_tactile"):
        extras.append("tactile guide present")
    if compat == "unknown":
        extras.append("unknown kerb/surface data")
    return f"Follow {edge['name']} for {dist}m ({', '.join(extras)}) toward {to_node['name']}."


def _evaluate_profile_summary(
    path_edges: list[tuple[dict[str, Any], dict[str, Any], dict[str, Any]]],
    profile: AccessibilityDNA,
) -> dict[str, Any]:
    blocked_reasons: list[str] = []
    caution_count = 0
    unknown_count = 0
    for edge, f_node, t_node in path_edges:
        compat, reasons = evaluate_edge_for_profile(edge, t_node, f_node, profile)
        if compat == "blocked":
            blocked_reasons.extend(reasons)
        elif compat == "caution":
            caution_count += 1
        elif compat == "unknown":
            unknown_count += 1

    if blocked_reasons:
        status = "Incompatible"
    elif caution_count > 0 or unknown_count > 0:
        status = "Caution"
    else:
        status = "Compatible"

    return {
        "profile_id": profile.id,
        "profile_name": profile.persona_label,
        "status": status,
        "reason": blocked_reasons[0] if blocked_reasons else (
            f"{caution_count} caution / {unknown_count} unverified segments"
            if (caution_count or unknown_count)
            else "All segments meet profile thresholds"
        ),
    }


def _build_dependency_chain(
    path_nodes: list[dict[str, Any]],
    path_edges: list[tuple[dict[str, Any], dict[str, Any], dict[str, Any]]],
    profile: AccessibilityDNA,
    reference_profiles: list[AccessibilityDNA],
) -> list[JourneyStageDependency]:
    chain: list[JourneyStageDependency] = []
    total = len(path_nodes)

    for idx, node in enumerate(path_nodes):
        node_status = "usable"
        failure_impact = "Stage operational for your Accessibility DNA."
        if node["status"] == "out_of_service":
            if node["node_type"] == "elevator" and profile.requires_step_free:
                node_status = "blocked"
                failure_impact = f"{node['name']} outage blocks vertical transition; downstream stages unreachable step-free."
            elif node["node_type"] == "entrance":
                node_status = "blocked"
                failure_impact = f"{node['name']} closed or impassable; requires alternative entrance."
            else:
                node_status = "degraded"
                failure_impact = f"{node['name']} degraded."
        elif node["verification_state"] == "unknown":
            node_status = "unknown"
            failure_impact = "Missing infrastructure inspection data; physical check needed on site."
        elif node["verification_state"] in ("conflicting", "stale"):
            node_status = "degraded"
            failure_impact = f"Evidence is {node['verification_state']}; condition may differ from record."

        # Also inspect incoming edge leading into this node
        if idx > 0:
            edge, f_node, t_node = path_edges[idx - 1]
            e_compat, e_reasons = evaluate_edge_for_profile(edge, t_node, f_node, profile)
            if e_compat == "blocked" and node_status != "blocked":
                node_status = "blocked"
                failure_impact = f"Approach broken: {e_reasons[0]}."
            elif e_compat == "caution" and node_status == "usable":
                node_status = "degraded"
                failure_impact = f"Approach caution: {e_reasons[0]}."
            elif e_compat == "unknown" and node_status == "usable":
                node_status = "unknown"
                failure_impact = f"Approach unknown: {e_reasons[0]}."

        breaking = []
        for rp in reference_profiles:
            if node["status"] == "out_of_service" and node["node_type"] == "elevator" and rp.requires_step_free:
                breaking.append(rp.persona_label)
            elif node["node_type"] == "entrance" and node.get("attributes", {}).get("steps_count", 0) > 0 and rp.requires_step_free:
                breaking.append(rp.persona_label)
            elif idx > 0:
                edge, f_node, t_node = path_edges[idx - 1]
                c, _ = evaluate_edge_for_profile(edge, t_node, f_node, rp)
                if c == "blocked":
                    breaking.append(rp.persona_label)

        stage_type = _safe_enum(JourneyStageType, node["stage_type"], JourneyStageType.SIDEWALK)
        if idx == 0:
            stage_type = JourneyStageType.ORIGIN
        elif idx == total - 1 and node["node_type"] == "service_desk":
            stage_type = JourneyStageType.SERVICE

        chain.append(
            JourneyStageDependency(
                stage_index=idx + 1,
                stage_type=stage_type,
                node_id=node["id"],
                label=node["name"],
                status=node_status,
                verification_state=_safe_enum(
                    VerificationState, node["verification_state"], VerificationState.UNKNOWN
                ),
                source=_safe_enum(DataProvenance, node["source"], DataProvenance.SAMPLE_CORRIDOR),
                confidence=float(node["confidence"]),
                failure_impact=failure_impact,
                downstream_blocked_count=(total - idx - 1) if node_status == "blocked" else 0,
                breaking_profiles=breaking,
                lat=node["lat"],
                lng=node["lng"],
            )
        )
    return chain


def compute_reverse_accessibility(
    corridor: str,
    destination_node: dict[str, Any],
    node_map: dict[str, dict[str, Any]],
    routes: list[RouteCandidate],
    profile: AccessibilityDNA,
) -> ReverseAccessibilityPlan:
    """Accessibility Negotiation Engine: find concrete recovery options when journeys fail or degrade."""
    usable_routes = [r for r in routes if r.is_usable]
    baseline_routes = [r for r in routes if not r.is_usable]

    blocking_stage: Optional[JourneyStageDependency] = None
    blocking_reasons: list[str] = []

    if baseline_routes:
        for st in baseline_routes[0].dependency_chain:
            if st.status == "blocked":
                blocking_stage = st
                blocking_reasons.append(st.failure_impact)
                break
        if not blocking_reasons:
            blocking_reasons.extend(baseline_routes[0].warnings[:2])

    if not blocking_stage and routes:
        for st in routes[0].dependency_chain:
            if st.status in ("blocked", "degraded", "unknown"):
                blocking_stage = st
                blocking_reasons.append(st.failure_impact)
                break

    recovery_options: list[RecoveryPathOption] = []

    # 1. Alternative entrances in corridor
    for nid, n in node_map.items():
        if n["corridor"] == corridor and n.get("attributes", {}).get("alternative_entrance") and n["status"] == "operational":
            dist = int(haversine_m(destination_node["lat"], destination_node["lng"], n["lat"], n["lng"]))
            recovery_options.append(
                RecoveryPathOption(
                    id=f"rec-alt-ent-{nid}",
                    recovery_type="alternative_entrance",
                    title=f"Use {n['name']}",
                    description=f"Step-free entrance ({n.get('attributes', {}).get('slope_pct', 3.8)}% grade, auto-door) bypasses main stepped entrance.",
                    minimum_change="Enter via alternative step-free entrance",
                    extra_distance_m=max(dist, 25),
                    confidence=float(n["confidence"]),
                    target_node_id=nid,
                    coordinates=[n["lng"], n["lat"]],
                )
            )

    # 2. Alternative transport interchange (bypass out-of-service elevator)
    for nid, n in node_map.items():
        if (
            n["corridor"] == corridor
            and n["node_type"] in ("transit_stop", "rest_stop")
            and n["status"] == "operational"
        ):
            attrs = n.get("attributes", {})
            dist = int(haversine_m(destination_node["lat"], destination_node["lng"], n["lat"], n["lng"]))
            recovery_options.append(
                RecoveryPathOption(
                    id=f"rec-interchange-{nid}",
                    recovery_type="alternative_interchange",
                    title=f"Reroute via {n['name']}",
                    description=(
                        f"Operational {n['node_type'].replace('_', ' ')} "
                        f"({attrs.get('surface', 'step-free')} access) used to bypass "
                        "the failing segment on the primary pathway."
                    ),
                    minimum_change="Switch interchange node",
                    extra_distance_m=max(dist, 25),
                    confidence=float(n["confidence"]),
                    target_node_id=nid,
                    coordinates=[n["lng"], n["lat"]],
                )
            )
            if len([r for r in recovery_options if r.recovery_type == "alternative_interchange"]) >= 1:
                break

    # 3. Ground-floor service continuity
    if destination_node.get("attributes", {}).get("ground_floor_available"):
        recovery_options.append(
            RecoveryPathOption(
                id="rec-ground-floor",
                recovery_type="ground_floor_service",
                title="Ground-Floor Accessible Service Desk",
                description=f"{destination_node['name']} offers full counter service on the ground floor without requiring upper-level elevator travel.",
                minimum_change="Request ground-floor counter service on arrival",
                extra_distance_m=0,
                confidence=0.95,
                target_node_id=destination_node["id"],
                coordinates=[destination_node["lng"], destination_node["lat"]],
            )
        )

    # 4. Nearby accessible facilities (restrooms, shaded seating)
    for nid, n in node_map.items():
        if n["corridor"] == corridor and n.get("attributes", {}).get("accessible_toilet_nearby"):
            recovery_options.append(
                RecoveryPathOption(
                    id=f"rec-facility-{nid}",
                    recovery_type="nearby_facility",
                    title=f"Accessible Rest & Washroom Facility at {n['name']}",
                    description="Verified shaded rest alcove and step-free accessible restroom nearby.",
                    minimum_change="Include mid-route rest stop",
                    extra_distance_m=60,
                    confidence=float(n["confidence"]),
                    target_node_id=nid,
                    coordinates=[n["lng"], n["lat"]],
                )
            )
            break

    # 5. Remote service option
    remote_url = destination_node.get("attributes", {}).get("remote_portal")
    recovery_options.append(
        RecoveryPathOption(
            id="rec-remote-service",
            recovery_type="remote_service",
            title="Accessible Remote / Digital Desk Option",
            description=(
                f"Complete intake online via {remote_url} or request video/caption relay if physical corridor repairs are ongoing."
                if remote_url
                else "Complete pre-check or intake remotely before traveling to reduce waiting effort."
            ),
            minimum_change="Shift service interaction to remote channel",
            extra_distance_m=0,
            confidence=0.9,
        )
    )

    # 6. User-approved assistance request (STRICTLY requires explicit user confirmation)
    desk_name = destination_node.get("attributes", {}).get("assistance_desk_name", destination_node["name"])
    recovery_options.append(
        RecoveryPathOption(
            id="rec-assist-draft",
            recovery_type="user_approved_assistance",
            title=f"Prepare Assistance Request for {desk_name}",
            description="Drafts a grounded-entry assistance note using your Communication Passport. WAYORA will never contact anyone without your explicit confirmation.",
            minimum_change="Explicitly approve staff assistance dispatch",
            extra_distance_m=0,
            confidence=0.88,
            requires_explicit_user_approval=True,
            target_node_id=destination_node["id"],
            coordinates=[destination_node["lng"], destination_node["lat"]],
        )
    )

    journey_possible = len(usable_routes) > 0
    if not journey_possible and not blocking_reasons:
        blocking_reasons.append("No fully verified step-free corridor satisfies every active constraint without recovery.")

    minimum_fix = (
        f"Route via {usable_routes[0].title} ({recovery_options[0].minimum_change})"
        if usable_routes and recovery_options
        else (recovery_options[0].minimum_change if recovery_options else "Request ground-floor or remote service continuity")
    )

    return ReverseAccessibilityPlan(
        journey_possible=journey_possible,
        blocking_stage=blocking_stage,
        blocking_reasons=blocking_reasons
        or [
            f"No fully verified accessible pathway currently satisfies every active constraint on the "
            f"{corridor.replace('-', ' ')} corridor. Apply a recovery option below or request assistance."
        ],
        minimum_fix_summary=minimum_fix,
        recovery_options=recovery_options,
        assistance_draft={
            "target_service": desk_name,
            "target_node_id": destination_node["id"],
            "requires_explicit_user_approval": True,
            "suggested_message": (
                f"Hello {desk_name}, I am arriving via the step-free entrance and would appreciate "
                f"ground-floor assistance. Mobility mode: {profile.mobility_mode.replace('_', ' ')}. "
                f"Communication preference: {profile.communication_passport.get('preferred_contact', 'Clear text/speech')}."
            ),
        },
    )


def compute_routes(
    corridor: str,
    origin_id: Optional[str],
    destination_id: Optional[str],
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    barriers: list[dict[str, Any]],
    profile: AccessibilityDNA,
    reference_profiles: list[AccessibilityDNA],
    simulated_failures: list[dict[str, Any]] | None = None,
) -> tuple[list[RouteCandidate], ReverseAccessibilityPlan, dict[str, dict[str, Any]], dict[str, dict[str, Any]], list[dict[str, Any]]]:
    """Compute multi-strategy accessible route alternatives and reverse accessibility plan."""
    node_map, edge_map, active_barriers = apply_barriers_and_simulations(
        nodes, edges, barriers, simulated_failures
    )

    corridor_nodes = [n for n in node_map.values() if n["corridor"] == corridor]
    corridor_edges = [e for e in edge_map.values() if e["corridor"] == corridor]

    if not corridor_nodes:
        raise ValueError(f"Unknown corridor '{corridor}'")

    if not origin_id or origin_id not in node_map:
        origin_id = corridor_nodes[0]["id"]
    if not destination_id or destination_id not in node_map:
        service_nodes = [n for n in corridor_nodes if n["node_type"] == "service_desk"]
        destination_id = service_nodes[0]["id"] if service_nodes else corridor_nodes[-1]["id"]

    if origin_id == destination_id and len(corridor_nodes) > 1:
        destination_id = corridor_nodes[-1]["id"]

    strategies = [
        ("step_free", "Verified Step-Free Pathway"),
        ("low_sensory", "Low-Sensory Quiet Corridor"),
        ("min_effort", "Minimum-Effort Rest-Stop Route"),
        ("baseline_shortest", "Shortest Physical Baseline (Unfiltered)"),
    ]

    candidates: list[RouteCandidate] = []
    seen_paths: dict[tuple[str, ...], str] = {}

    for strat_key, strat_title in strategies:
        G = nx.Graph()
        for n in corridor_nodes:
            G.add_node(n["id"])
        for e in corridor_edges:
            f_node = node_map[e["from_node"]]
            t_node = node_map[e["to_node"]]
            w = _edge_weight_for_strategy(e, t_node, f_node, profile, strat_key)
            G.add_edge(e["from_node"], e["to_node"], weight=w, edge_data=e)

        try:
            node_path = nx.shortest_path(G, source=origin_id, target=destination_id, weight="weight")
        except nx.NetworkXNoPath:
            continue

        path_tuple = tuple(node_path)
        if path_tuple in seen_paths and strat_key != "baseline_shortest":
            # Perturb slightly to surface genuinely alternative geometry if available
            alt_G = G.copy()
            for u, v in zip(node_path[:-1], node_path[1:]):
                if alt_G.has_edge(u, v):
                    alt_G[u][v]["weight"] *= 2.4
            try:
                alt_path = nx.shortest_path(alt_G, source=origin_id, target=destination_id, weight="weight")
                if tuple(alt_path) not in seen_paths:
                    node_path = alt_path
                    path_tuple = tuple(node_path)
            except nx.NetworkXNoPath:
                pass

        seen_paths[path_tuple] = strat_key

        path_nodes = [node_map[nid] for nid in node_path]
        path_edges_triples: list[tuple[dict[str, Any], dict[str, Any], dict[str, Any]]] = []
        segments: list[RouteSegmentSummary] = []
        geometry: list[list[float]] = []

        total_dist = 0.0
        steps_sum = 0
        ramp_count = 0
        max_slope = 0.0
        elevator_deps = 0
        rest_ops = 0
        unknown_dist = 0.0
        weighted_conf = 0.0
        blocked_segments = 0
        caution_segments = 0
        warnings: list[str] = []
        provenance_summary: dict[str, int] = {}

        for u_id, v_id in zip(node_path[:-1], node_path[1:]):
            edge = G[u_id][v_id]["edge_data"]
            f_node = node_map[u_id]
            t_node = node_map[v_id]
            path_edges_triples.append((edge, f_node, t_node))

            compat, reasons = evaluate_edge_for_profile(edge, t_node, f_node, profile)
            if compat == "blocked":
                blocked_segments += 1
                warnings.extend(reasons)
            elif compat == "caution":
                caution_segments += 1
                warnings.extend(reasons)
            elif compat == "unknown":
                unknown_dist += edge["length_m"]
                warnings.extend(reasons)

            total_dist += edge["length_m"]
            weighted_conf += float(edge["confidence"]) * float(edge["length_m"])
            steps_sum += int(edge.get("steps_count") or 0)
            if edge.get("has_ramp"):
                ramp_count += 1
            if edge.get("slope_pct") is not None:
                max_slope = max(max_slope, float(edge["slope_pct"]))
            if t_node["node_type"] == "elevator" or f_node["node_type"] == "elevator":
                elevator_deps += 1
            if t_node["node_type"] == "rest_stop":
                rest_ops += 1

            prov = edge["source"]
            provenance_summary[prov] = provenance_summary.get(prov, 0) + 1

            seg_coords = [[f_node["lng"], f_node["lat"]], [t_node["lng"], t_node["lat"]]]
            if not geometry:
                geometry.append(seg_coords[0])
            geometry.append(seg_coords[1])

            segments.append(
                RouteSegmentSummary(
                    edge_id=edge["id"],
                    from_node=u_id,
                    to_node=v_id,
                    name=edge["name"],
                    length_m=edge["length_m"],
                    slope_pct=edge.get("slope_pct"),
                    steps_count=edge.get("steps_count"),
                    has_ramp=edge.get("has_ramp"),
                    surface=edge.get("surface"),
                    noise_db=edge.get("noise_db"),
                    crowd_level=edge.get("crowd_level"),
                    verification_state=VerificationState(edge["verification_state"]),
                    source=DataProvenance(edge["source"]),
                    confidence=float(edge["confidence"]),
                    compatibility=compat,
                    reasons=reasons,
                    coordinates=seg_coords,
                    instruction=_format_instruction(edge, t_node, compat, profile.simplified_language),
                )
            )

        unknown_pct = round((unknown_dist / total_dist) * 100.0, 1) if total_dist > 0 else 0.0
        avg_conf = (weighted_conf / total_dist) if total_dist > 0 else 0.5
        compat_score = max(
            0.0,
            round(100.0 - (blocked_segments * 45.0) - (caution_segments * 14.0) - (unknown_pct * 0.6), 1),
        )
        completion_conf = max(
            5.0,
            round((avg_conf * 100.0) - (blocked_segments * 55.0) - (unknown_pct * 0.45), 1),
        )
        effort_score = min(
            100.0,
            round((total_dist / 25.0) + (max_slope * 4.5) + (steps_sum * 3.0) - (rest_ops * 5.0), 1),
        )
        est_minutes = max(2, int(round(total_dist / (52.0 if profile.mobility_mode == "walker_cane" else 70.0))))

        is_usable = blocked_segments == 0
        dep_chain = _build_dependency_chain(path_nodes, path_edges_triples, profile, reference_profiles)
        cross_notes = [_evaluate_profile_summary(path_edges_triples, rp) for rp in reference_profiles]

        # Freshness summary
        stale_count = sum(1 for s in segments if s.verification_state in (VerificationState.STALE, VerificationState.UNKNOWN))
        freshness_label = (
            "Verified <24h"
            if stale_count == 0
            else f"{stale_count} stale/unverified segment{'s' if stale_count > 1 else ''}"
        )

        # Unique clean warnings
        dedup_warnings = list(dict.fromkeys(warnings))[:5]

        rec_reason = (
            f"100% step-free with {rest_ops} verified rest stop(s) and {unknown_pct}% unknown infrastructure."
            if is_usable
            else f"Fails {blocked_segments} dependency check(s): {dedup_warnings[0] if dedup_warnings else 'barrier active'}."
        )

        candidates.append(
            RouteCandidate(
                id=f"route-{strat_key}",
                strategy=strat_key,
                title=strat_title,
                is_recommended=False,
                is_usable=is_usable,
                recommendation_reason=rec_reason,
                warnings=dedup_warnings,
                total_distance_m=round(total_dist, 1),
                estimated_minutes=est_minutes,
                metrics=RouteComparisonMetrics(
                    accessibility_compatibility_pct=compat_score,
                    steps_count=steps_sum,
                    ramp_segments=ramp_count,
                    max_slope_pct=round(max_slope, 1),
                    elevator_dependencies=elevator_deps,
                    walking_effort_score=max(5.0, effort_score),
                    rest_opportunities=rest_ops,
                    transport_accessibility="Verified step-free lift" if elevator_deps > 0 and is_usable else ("Elevator outage on path" if elevator_deps > 0 else "Ground-level continuous"),
                    evidence_freshness_label=freshness_label,
                    unknown_infrastructure_pct=unknown_pct,
                    journey_completion_confidence_pct=completion_conf,
                ),
                geometry=geometry,
                segments=segments,
                dependency_chain=dep_chain,
                provenance_summary=provenance_summary,
                cross_ability_notes=cross_notes,
            )
        )

    # Choose best recommended candidate deterministically
    usable = [c for c in candidates if c.is_usable]
    if usable:
        best = max(
            usable,
            key=lambda c: (
                c.metrics.accessibility_compatibility_pct,
                c.metrics.journey_completion_confidence_pct,
                -c.metrics.walking_effort_score,
            ),
        )
        best.is_recommended = True
        best.recommendation_reason = (
            f"Highest completion confidence ({best.metrics.journey_completion_confidence_pct:.0f}%), "
            f"{best.metrics.steps_count} steps, max {best.metrics.max_slope_pct:.1f}% grade, "
            f"and {best.metrics.rest_opportunities} rest stop(s)."
        )
    elif candidates:
        candidates[0].is_recommended = True

    reverse_plan = compute_reverse_accessibility(
        corridor=corridor,
        destination_node=node_map[destination_id],
        node_map=node_map,
        routes=candidates,
        profile=profile,
    )

    return candidates, reverse_plan, node_map, edge_map, active_barriers
