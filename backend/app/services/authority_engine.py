"""Authority Intelligence: repair prioritization, geographic gap detection, and Repair Impact Simulator."""

from __future__ import annotations

from typing import Any

from ..models import AccessibilityDNA, RepairImpactEstimate
from .graph_engine import compute_routes


SEVERITY_WEIGHTS = {"critical": 4.0, "high": 3.0, "medium": 2.0, "low": 1.0}

REDESIGN_MAP = {
    "broken_elevator": "Install redundant street-level ramp bypass or dual-motor telemetry with real-time station status feed.",
    "missing_curb_cut": "Cut flush 1:12 concrete kerb ramp with high-contrast blister tactile paving at crossing.",
    "blocked_footpath": "Enforce minimum 120cm unobstructed pedestrian corridor around utility work with compliant ramp mats.",
    "loud_crowd_hazard": "Designate signed quiet pedestrian bypass lane with acoustic buffer and rest seating.",
    "closed_entrance": "Automate step-free side entrance door and place high-contrast wayfinding signage at main portal.",
    "steep_temporary_ramp": "Replace temporary steel plate with 1:15 modular ramp with dual handrails and edge kerbs.",
    "poor_lighting": "Add 3000K shielded uniform path lighting without glare spikes.",
    "construction": "Provide continuous fenced step-free diversion path with audible beacon.",
}


def compute_authority_intelligence(
    corridor: str,
    nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    barriers: list[dict[str, Any]],
    profiles: list[AccessibilityDNA],
) -> dict[str, Any]:
    corridor_nodes = [n for n in nodes if n["corridor"] == corridor]
    corridor_edges = [e for e in edges if e["corridor"] == corridor]
    corridor_barriers = [b for b in barriers if b["corridor"] == corridor]

    open_barriers = [b for b in corridor_barriers if b["resolution_status"] not in ("resolved", "expired")]
    resolved_barriers = [b for b in corridor_barriers if b["resolution_status"] == "resolved"]

    unknown_nodes = [n for n in corridor_nodes if n["verification_state"] == "unknown"]
    unknown_edges = [e for e in corridor_edges if e["verification_state"] == "unknown"]
    stale_items = [x for x in (corridor_nodes + corridor_edges) if x["verification_state"] in ("stale", "conflicting")]

    priority_queue: list[RepairImpactEstimate] = []
    origin_id = corridor_nodes[0]["id"] if corridor_nodes else None
    dest_nodes = [n for n in corridor_nodes if n["node_type"] == "service_desk"]
    dest_id = dest_nodes[0]["id"] if dest_nodes else (corridor_nodes[-1]["id"] if corridor_nodes else None)

    for b in open_barriers:
        sev_w = SEVERITY_WEIGHTS.get(b["severity"], 2.0)
        ver_bonus = min(b["verification_count"] * 4.5, 25.0)
        affected_profiles = []
        recovered_count = 0

        if origin_id and dest_id:
            for prof in profiles:
                try:
                    base_routes, _, _, _, _ = compute_routes(
                        corridor, origin_id, dest_id, nodes, edges, barriers, prof, profiles
                    )
                    sim_routes, _, _, _, _ = compute_routes(
                        corridor,
                        origin_id,
                        dest_id,
                        nodes,
                        edges,
                        barriers,
                        prof,
                        profiles,
                        simulated_failures=[{"type": "repair_barrier", "target_id": b.get("node_id") or b.get("edge_id") or b["id"]}],
                    )
                except ValueError:
                    # Unroutable reference pair for this profile — no impact computable.
                    continue
                base_usable = sum(1 for r in base_routes if r.is_usable)
                sim_usable = sum(1 for r in sim_routes if r.is_usable)
                if sim_usable > base_usable or any(
                    b.get("node_id") in [s.node_id for s in r.dependency_chain if s.status != "usable"]
                    for r in base_routes
                ):
                    affected_profiles.append(prof.persona_label)
                    recovered_count += max(0, sim_usable - base_usable)

        priority_score = round(sev_w * 18.0 + ver_bonus + len(affected_profiles) * 9.0, 1)

        priority_queue.append(
            RepairImpactEstimate(
                barrier_id=b["id"],
                barrier_title=b["title"],
                corridor=corridor,
                severity=b["severity"],
                resolution_status=b["resolution_status"],
                priority_score=min(100.0, priority_score),
                affected_routes_count=len(affected_profiles),
                recovered_journeys_estimate=recovered_count,
                affected_profiles=affected_profiles,
                dependency_stages_unblocked=[b.get("node_id") or b.get("edge_id") or "corridor_stage"],
                redesign_suggestion=REDESIGN_MAP.get(b["category"], "Audit and restore compliant step-free clearance."),
            )
        )

    priority_queue.sort(key=lambda x: x.priority_score, reverse=True)

    gaps = [
        {
            "id": item["id"],
            "name": item["name"],
            "type": item.get("node_type", "segment"),
            "verification_state": item["verification_state"],
            "source": item["source"],
            "reason": "Missing kerb/incline/surface verification" if item["verification_state"] == "unknown" else f"Status: {item['verification_state']}",
        }
        for item in (unknown_nodes + unknown_edges + stale_items)
    ]

    return {
        "corridor": corridor,
        "summary": {
            "open_barriers": len(open_barriers),
            "resolved_barriers": len(resolved_barriers),
            "unknown_infrastructure_items": len(unknown_nodes) + len(unknown_edges),
            "stale_or_conflicting_items": len(stale_items),
            "verified_nodes": len([n for n in corridor_nodes if n["verification_state"] == "verified"]),
            "total_nodes": len(corridor_nodes),
        },
        "priority_queue": [p.model_dump() for p in priority_queue],
        "accessibility_gaps": gaps,
    }
