import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Save, SlidersHorizontal } from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type { AccessibilityDNA, RouteCandidate } from "../types";

export function ProfilePage() {
  const {
    profiles,
    activeProfile,
    setActiveProfile,
    saveAndSelectProfile,
    corridorId,
    originId,
    destinationId,
  } = useWayora();

  const [simProfile, setSimProfile] = useState<AccessibilityDNA>(activeProfile);
  const [simRoutes, setSimRoutes] = useState<RouteCandidate[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSimProfile(activeProfile);
  }, [activeProfile]);

  useEffect(() => {
    api
      .computeRoutes({
        corridor: corridorId,
        origin_id: originId,
        destination_id: destinationId,
        profile: simProfile,
      })
      .then((res) => setSimRoutes(res.routes))
      .catch(() => undefined);
  }, [corridorId, originId, destinationId, simProfile]);

  const axes = [
    { label: "Step-Free Strictness", val: simProfile.requires_step_free ? 100 : 20 },
    { label: "Slope Tolerance", val: Math.max(10, Math.round((1 - simProfile.max_slope_pct / 15) * 100)) },
    { label: "Rest Frequency", val: Math.max(15, Math.round((1 - simProfile.rest_stop_interval_m / 1200) * 100)) },
    { label: "Noise Protection", val: simProfile.noise_sensitivity * 20 },
    { label: "Crowd Avoidance", val: simProfile.crowd_sensitivity * 20 },
    { label: "Tactile / Audio Support", val: (simProfile.needs_tactile_paving || simProfile.needs_audio_guidance) ? 90 : 30 },
  ];

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      await saveAndSelectProfile(simProfile);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD8CA] pb-5">
          <div>
            <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
              Accessibility DNA Fingerprint &amp; Preference Simulator
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#143326]">
              {simProfile.name}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Switch saved profile"
              value={activeProfile.id}
              onChange={(e) => {
                const found = profiles.find((p) => p.id === e.target.value);
                if (found) setActiveProfile(found);
              }}
              className="rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs font-medium"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Link
              to="/onboarding"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-4 py-2 text-xs font-semibold text-[#F7F4EC]"
            >
              <span>Create New DNA</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* DNA Visual Bars & Passport */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#283D32] bg-[#0E1612] p-6 text-[#F7F4EC]">
              <div className="flex items-center gap-2 text-xs font-mono-num uppercase text-[#C8A86B]">
                <Activity className="h-4 w-4" />
                Accessibility DNA Signature
              </div>
              <div className="mt-5 space-y-3.5">
                {axes.map((ax) => (
                  <div key={ax.label}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#D7D2C5]">{ax.label}</span>
                      <span className="font-mono-num text-[#C8A86B]">{ax.val}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#1B2A22] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#40916C] transition-[width] duration-300"
                        style={{ width: `${ax.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-5 space-y-2 text-xs">
              <div className="font-display text-sm font-semibold text-[#143326]">
                Communication Passport Summary
              </div>
              <p className="text-[#35443C]">
                <strong>Contact:</strong> {simProfile.communication_passport?.preferred_contact || "Standard"}
              </p>
              <p className="text-[#35443C]">
                <strong>Pace Note:</strong> {simProfile.communication_passport?.pace_note || "None"}
              </p>
              <p className="text-[#35443C]">
                <strong>Caregiver Sharing:</strong>{" "}
                {simProfile.caregiver_permissions?.enabled
                  ? `Active (${simProfile.caregiver_permissions.caregiver_name || "Enabled"})`
                  : "Private (Disabled)"}
              </p>
            </div>
          </div>

          {/* Live Preference Simulator */}
          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold text-[#143326]">
                  <SlidersHorizontal className="h-4 w-4 text-[#2D6A4F]" />
                  Live Preference Simulator
                </h2>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveChanges}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-3.5 py-2 text-xs font-semibold text-[#F7F4EC] hover:bg-[#143326]"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving…" : "Save Simulated Changes"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  <span>Step-Free Required</span>
                  <input
                    type="checkbox"
                    checked={simProfile.requires_step_free}
                    onChange={(e) =>
                      setSimProfile({ ...simProfile, requires_step_free: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#143326]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  <span>Tactile Paving Priority</span>
                  <input
                    type="checkbox"
                    checked={simProfile.needs_tactile_paving}
                    onChange={(e) =>
                      setSimProfile({ ...simProfile, needs_tactile_paving: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#143326]"
                  />
                </label>

                <label className="block rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  Max Slope: <strong className="font-mono-num">{simProfile.max_slope_pct}%</strong>
                  <input
                    type="range"
                    min="2"
                    max="12"
                    step="0.5"
                    value={simProfile.max_slope_pct}
                    onChange={(e) =>
                      setSimProfile({ ...simProfile, max_slope_pct: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>

                <label className="block rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3">
                  Noise Sensitivity:{" "}
                  <strong className="font-mono-num">{simProfile.noise_sensitivity}/5</strong>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={simProfile.noise_sensitivity}
                    onChange={(e) =>
                      setSimProfile({ ...simProfile, noise_sensitivity: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>
              </div>

              <div className="pt-2 space-y-2.5">
                <div className="text-xs font-semibold text-[#143326]">
                  Live Route Impact on Active Corridor
                </div>
                {simRoutes.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#143326]">{r.title}</div>
                      <div className="text-[#4F6258]">{r.recommendation_reason}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num font-semibold">
                        {Math.round(r.metrics.journey_completion_confidence_pct)}%
                      </span>
                      <StatusBadge state={r.is_usable ? "compatible" : "blocked"} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
