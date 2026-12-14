import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Ear,
  Footprints,
  HeartHandshake,
  MessageSquareText,
  SlidersHorizontal,
  VolumeX,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { useWayora } from "../context/WayoraContext";
import type { AccessibilityDNA } from "../types";

const STEPS = [
  { id: 1, title: "Mobility & Step-Free", icon: SlidersHorizontal },
  { id: 2, title: "Effort & Rest Stops", icon: Footprints },
  { id: 3, title: "Sensory Environment", icon: VolumeX },
  { id: 4, title: "Vision & Hearing", icon: Ear },
  { id: 5, title: "Communication Passport", icon: MessageSquareText },
  { id: 6, title: "Caregiver & Save", icon: HeartHandshake },
];

export function OnboardingPage() {
  const navigate = useNavigate();
  const { activeProfile, saveAndSelectProfile } = useWayora();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AccessibilityDNA>(() => ({
    ...activeProfile,
    id: `dna-custom-${Date.now().toString().slice(-4)}`,
    name: `${activeProfile.persona_label} — My Profile`,
  }));
  const [newPhrase, setNewPhrase] = useState("");

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setError("Please enter a profile name before saving.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveAndSelectProfile(draft);
      navigate("/workspace");
    } catch (err: any) {
      setError(err?.message || "Failed to save Accessibility DNA");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <header className="mb-8">
          <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
            Accessibility DNA Onboarding · Functional Needs Only
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#143326]">
            Tell WAYORA how journeys work best for you
          </h1>
          <p className="mt-2 text-sm text-[#4F6258]">
            No medical diagnosis is ever required. Every preference calibrates deterministic route checks,
            rest intervals, and communication output.
          </p>
        </header>

        {/* Progress Stepper */}
        <nav aria-label="Onboarding Steps" className="mb-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? "border-[#143326] bg-[#143326] text-[#F7F4EC]"
                    : done
                      ? "border-[#2D6A4F]/40 bg-[#E4F2EA] text-[#143326]"
                      : "border-[#DFD8CA] bg-[#EFEAE0] text-[#4F6258]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{s.title}</span>
              </button>
            );
          })}
        </nav>

        {/* Step Form Body */}
        <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-6 sm:p-8 shadow-sm">
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                1. Mobility Mode, Step-Free &amp; Ramp Geometry
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#35443C]">
                  Profile Name
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3.5 py-2.5 text-sm"
                  />
                </label>

                <label className="block text-xs font-medium text-[#35443C]">
                  Primary Mobility Mode
                  <select
                    value={draft.mobility_mode}
                    onChange={(e) => setDraft({ ...draft, mobility_mode: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3.5 py-2.5 text-sm"
                  >
                    <option value="power_wheelchair">Power Wheelchair</option>
                    <option value="manual_wheelchair">Manual Wheelchair</option>
                    <option value="walker_cane">Walker / Rollator / Cane</option>
                    <option value="stroller">Caregiver with Stroller</option>
                    <option value="pedestrian">Independent Pedestrian (Multiple Needs)</option>
                  </select>
                </label>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#143326]">Require 100% Step-Free Pathway</div>
                  <div className="text-xs text-[#4F6258]">
                    Excludes un-ramped stairs, raised curbs, and out-of-service elevators
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.requires_step_free}
                  onChange={(e) => setDraft({ ...draft, requires_step_free: e.target.checked })}
                  className="h-5 w-5 accent-[#143326]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <label className="block text-xs font-medium text-[#35443C]">
                  Maximum Ramp / Sidewalk Slope:{" "}
                  <span className="font-mono-num text-[#143326] font-semibold">
                    {draft.max_slope_pct.toFixed(1)}%
                  </span>
                  <input
                    type="range"
                    min="2"
                    max="12"
                    step="0.5"
                    value={draft.max_slope_pct}
                    onChange={(e) => setDraft({ ...draft, max_slope_pct: Number(e.target.value) })}
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#35443C]">
                  Minimum Clear Path Width:{" "}
                  <span className="font-mono-num text-[#143326] font-semibold">
                    {draft.min_path_width_cm} cm
                  </span>
                  <input
                    type="range"
                    min="75"
                    max="160"
                    step="5"
                    value={draft.min_path_width_cm}
                    onChange={(e) => setDraft({ ...draft, min_path_width_cm: Number(e.target.value) })}
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                2. Personal Effort Budget &amp; Rest-Stop Cadence
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <label className="block text-xs font-medium text-[#35443C]">
                  Max Continuous Distance Without Break:{" "}
                  <span className="font-mono-num text-[#143326] font-semibold">
                    {draft.max_continuous_walk_m} m
                  </span>
                  <input
                    type="range"
                    min="100"
                    max="1500"
                    step="50"
                    value={draft.max_continuous_walk_m}
                    onChange={(e) =>
                      setDraft({ ...draft, max_continuous_walk_m: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>

                <label className="block text-xs font-medium text-[#35443C]">
                  Preferred Shaded Rest-Stop Interval:{" "}
                  <span className="font-mono-num text-[#143326] font-semibold">
                    {draft.rest_stop_interval_m} m
                  </span>
                  <input
                    type="range"
                    min="100"
                    max="1000"
                    step="50"
                    value={draft.rest_stop_interval_m}
                    onChange={(e) =>
                      setDraft({ ...draft, rest_stop_interval_m: Number(e.target.value) })
                    }
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-[#35443C]">
                Surface Preference
                <select
                  value={draft.preferred_surface}
                  onChange={(e) => setDraft({ ...draft, preferred_surface: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3.5 py-2.5 text-sm"
                >
                  <option value="smooth_paved">Smooth Paved / Tile Only (Avoid Cobblestone)</option>
                  <option value="paved_any">Any Solid Pavement</option>
                  <option value="any">Flexible (Including Park Paths)</option>
                </select>
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                3. Sensory, Crowd &amp; Acoustic Sensitivity
              </h2>
              <p className="text-xs text-[#4F6258]">
                Rating 4 or 5 instructs WAYORA to steer away from crowded plazas (&gt;72 dB) even when physically shorter.
              </p>

              {[
                { key: "noise_sensitivity" as const, label: "Ambient Noise Sensitivity" },
                { key: "crowd_sensitivity" as const, label: "Crowd Density Sensitivity" },
                { key: "glare_sensitivity" as const, label: "Bright Glare & Harsh Lighting Sensitivity" },
              ].map((item) => (
                <label key={item.key} className="block text-xs font-medium text-[#35443C]">
                  {item.label}:{" "}
                  <span className="font-mono-num text-[#143326] font-semibold">{draft[item.key]} / 5</span>
                  <input
                    type="range"
                    min="1"
                    max="5"
                    step="1"
                    value={draft[item.key]}
                    onChange={(e) => setDraft({ ...draft, [item.key]: Number(e.target.value) })}
                    className="mt-2 w-full accent-[#143326]"
                  />
                </label>
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                4. Visual, Hearing &amp; Multi-Requirement Guidance
              </h2>

              {[
                {
                  key: "needs_tactile_paving" as const,
                  title: "Prioritize Tactile Paving & Audible Crossings",
                  sub: "Marks routes missing tactile blisters as caution",
                },
                {
                  key: "needs_audio_guidance" as const,
                  title: "Enable Voice & Text-to-Speech Guidance",
                  sub: "Highlights spoken landmark cues in Communication Hub",
                },
                {
                  key: "needs_visual_alerts" as const,
                  title: "Visual & Vibration Alerts (Hearing Support)",
                  sub: "Prefer written visual status alerts and hearing-loop counters",
                },
                {
                  key: "simplified_language" as const,
                  title: "Use Simplified Plain-Language Steps",
                  sub: "Short single-action sentences paired with high-contrast pictograms",
                },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-4 cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-medium text-[#143326]">{opt.title}</div>
                    <div className="text-xs text-[#4F6258]">{opt.sub}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft[opt.key]}
                    onChange={(e) => setDraft({ ...draft, [opt.key]: e.target.checked })}
                    className="h-5 w-5 accent-[#143326]"
                  />
                </label>
              ))}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                5. Communication Passport &amp; Language
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#35443C]">
                  Preferred Instruction Language
                  <select
                    value={draft.preferred_language}
                    onChange={(e) => setDraft({ ...draft, preferred_language: e.target.value })}
                    className="mt-1.5 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3.5 py-2.5 text-sm"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिन्दी (Hindi)</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                    <option value="ta">தமிழ் (Tamil)</option>
                    <option value="es">Español (Spanish)</option>
                  </select>
                </label>

                <label className="block text-xs font-medium text-[#35443C]">
                  Preferred Staff Interaction Style
                  <input
                    type="text"
                    value={draft.communication_passport?.preferred_contact || ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        communication_passport: {
                          ...draft.communication_passport,
                          preferred_contact: e.target.value,
                        },
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3.5 py-2.5 text-sm"
                  />
                </label>
              </div>

              <div>
                <div className="text-xs font-medium text-[#35443C] mb-2">Quick Assistance Phrases</div>
                <div className="space-y-1.5 mb-2">
                  {(draft.communication_passport?.assistance_phrases || []).map((ph, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-[#DFD8CA] bg-[#F7F4EC] px-3 py-2 text-xs"
                    >
                      <span>{ph}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            communication_passport: {
                              ...draft.communication_passport,
                              assistance_phrases: (
                                draft.communication_passport?.assistance_phrases || []
                              ).filter((_, i) => i !== idx),
                            },
                          })
                        }
                        className="text-[#B4433C] hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPhrase}
                    onChange={(e) => setNewPhrase(e.target.value)}
                    placeholder="Add a phrase for staff or transit helpers"
                    className="flex-1 rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPhrase.trim()) return;
                      setDraft({
                        ...draft,
                        communication_passport: {
                          ...draft.communication_passport,
                          assistance_phrases: [
                            ...(draft.communication_passport?.assistance_phrases || []),
                            newPhrase.trim(),
                          ],
                        },
                      });
                      setNewPhrase("");
                    }}
                    className="rounded-xl bg-[#143326] px-3 py-2 text-xs font-medium text-[#F7F4EC]"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <h2 className="font-display text-xl font-semibold text-[#143326]">
                6. Caregiver Collaboration &amp; Consent
              </h2>
              <label className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium text-[#143326]">
                    Enable Optional Caregiver Co-Pilot Permissions
                  </div>
                  <div className="text-xs text-[#4F6258]">
                    You control exactly what is shared — nothing is broadcast automatically
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(draft.caregiver_permissions?.enabled)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      caregiver_permissions: {
                        ...draft.caregiver_permissions,
                        enabled: e.target.checked,
                      },
                    })
                  }
                  className="h-5 w-5 accent-[#143326]"
                />
              </label>

              {draft.caregiver_permissions?.enabled && (
                <div className="space-y-3 rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-4">
                  <label className="block text-xs font-medium text-[#35443C]">
                    Trusted Caregiver Name
                    <input
                      type="text"
                      value={draft.caregiver_permissions?.caregiver_name || ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          caregiver_permissions: {
                            ...draft.caregiver_permissions,
                            caregiver_name: e.target.value,
                          },
                        })
                      }
                      placeholder="e.g. Arjun (Co-pilot)"
                      className="mt-1 w-full rounded-lg border border-[#CFC7B7] px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.caregiver_permissions?.can_view_live_route)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          caregiver_permissions: {
                            ...draft.caregiver_permissions,
                            can_view_live_route: e.target.checked,
                          },
                        })
                      }
                    />
                    Allow read-only live route stage snapshot
                  </label>
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.caregiver_permissions?.can_receive_barrier_alerts)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          caregiver_permissions: {
                            ...draft.caregiver_permissions,
                            can_receive_barrier_alerts: e.target.checked,
                          },
                        })
                      }
                    />
                    Share elevator outage &amp; barrier detour alerts
                  </label>
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-[#B4433C]/40 bg-[#FCEBE9] p-3 text-xs text-[#7D211C]">
                  {error}
                </div>
              )}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-[#DFD8CA] pt-5">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFC7B7] bg-[#F7F4EC] px-4 py-2 text-xs font-medium disabled:opacity-40"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>

            {step < 6 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(6, s + 1))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-5 py-2 text-xs font-semibold text-[#F7F4EC] hover:bg-[#1B4332]"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-5 py-2.5 text-xs font-semibold text-[#F7F4EC] hover:bg-[#143326] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {saving ? "Saving Accessibility DNA…" : "Save Profile & Launch Workspace"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
