import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertOctagon,
  ArrowRight,
  Building2,
  CheckCircle2,
  HandHelping,
  Laptop,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { StatusBadge } from "../components/StatusBadge";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";

export function ReversePage() {
  const { corridorId, routeResponse, activeProfile } = useWayora();
  const plan = routeResponse?.reverse_accessibility;

  const [assistanceMsg, setAssistanceMsg] = useState(
    plan?.assistance_draft?.suggested_message || ""
  );
  const [explicitApproved, setExplicitApproved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [assistResult, setAssistResult] = useState<string | null>(null);
  const [assistError, setAssistError] = useState<string | null>(null);

  const handleDispatchAssistance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    setSubmitting(true);
    setAssistError(null);
    setAssistResult(null);
    try {
      const res = await api.requestAssistance({
        corridor: corridorId,
        target_node_id: plan.assistance_draft.target_node_id,
        service_name: plan.assistance_draft.target_service,
        user_confirmed: explicitApproved,
        message: assistanceMsg || plan.assistance_draft.suggested_message,
        profile_id: activeProfile.id,
      });
      setAssistResult(`${res.message} (Audit ref: ${res.audit_id})`);
    } catch (err: any) {
      setAssistError(err?.message || "Explicit approval required before sending assistance.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0E1612] text-[#F7F4EC] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-[#C8A86B]">
              <RotateCcw className="h-3.5 w-3.5" />
              Reverse Accessibility &amp; Negotiation Engine
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              When a route breaks, engineer how the journey still succeeds
            </h1>
          </div>
          <Link
            to="/workspace"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D6A4F] px-4 py-2 text-xs font-semibold text-[#F7F4EC]"
          >
            <span>View Recovery on Map</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </header>

        {plan ? (
          <>
            {/* Blocking Root Cause Diagnosis */}
            <section className="rounded-2xl border border-[#C8A86B]/40 bg-[#15211B] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertOctagon className="h-5 w-5 text-[#E06D65]" />
                  <h2 className="font-display text-lg font-semibold">
                    Barrier Diagnosis &amp; Minimum Change Required
                  </h2>
                </div>
                <StatusBadge
                  state={plan.journey_possible ? "compatible" : "blocked"}
                  label={plan.journey_possible ? "Recovery Path Available" : "Direct Route Blocked"}
                  dark
                />
              </div>

              <p className="text-sm text-[#E8E2D4]">{plan.minimum_fix_summary}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {plan.blocking_reasons.map((reason, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-[#E06D65]/30 bg-[#431B1A]/50 p-3 text-[#F6B4AF]"
                  >
                    {reason}
                  </div>
                ))}
              </div>
            </section>

            {/* 6 Recovery Pathways Grid */}
            <section className="space-y-4">
              <h2 className="font-display text-xl font-semibold">
                Actionable Recovery Pathways ({plan.recovery_options.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {plan.recovery_options.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex flex-col justify-between rounded-2xl border border-[#283D32] bg-[#15211B] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-mono-num uppercase text-[#C8A86B]">
                          {opt.recovery_type.replace(/_/g, " ")}
                        </span>
                        <span className="font-mono-num text-[11px] text-[#74C69D]">
                          {Math.round(opt.confidence * 100)}% conf.
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold">{opt.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#C5CEC9]">{opt.description}</p>
                    </div>

                    <div className="mt-4 border-t border-white/10 pt-3 flex items-center justify-between text-xs">
                      <span className="text-[#9FB0A6]">+{opt.extra_distance_m}m detour</span>
                      {opt.requires_explicit_user_approval ? (
                        <span className="inline-flex items-center gap-1 text-[#EAD2A2]">
                          <ShieldCheck className="h-3.5 w-3.5" /> Approval Gated
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#74C69D]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* User-Approved Assistance Request Panel (Never Auto-Contacts) */}
            <section className="rounded-2xl border border-[#283D32] bg-[#15211B] p-6">
              <div className="flex items-center gap-2 mb-2">
                <HandHelping className="h-5 w-5 text-[#C8A86B]" />
                <h2 className="font-display text-lg font-semibold">
                  User-Approved Assistance Coordination
                </h2>
              </div>
              <p className="text-xs text-[#C5CEC9] mb-4">
                WAYORA never contacts a venue, transit desk, or caregiver without your explicit approval.
                Review and confirm the draft below only if you want to record this request.
              </p>

              <form onSubmit={handleDispatchAssistance} className="space-y-4">
                <label className="block text-xs font-medium text-[#D7D2C5]">
                  Message for {plan.assistance_draft.target_service}
                  <textarea
                    rows={3}
                    value={assistanceMsg || plan.assistance_draft.suggested_message}
                    onChange={(e) => setAssistanceMsg(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0E1612] p-3 text-xs text-[#F7F4EC]"
                  />
                </label>

                <label className="flex items-start gap-2.5 rounded-xl border border-[#C8A86B]/40 bg-[#252014] p-3 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={explicitApproved}
                    onChange={(e) => setExplicitApproved(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#C8A86B]"
                  />
                  <span>
                    I explicitly approve sharing this ground-floor arrival note with{" "}
                    <strong>{plan.assistance_draft.target_service}</strong>.
                  </span>
                </label>

                {assistError && (
                  <div className="rounded-xl border border-[#E06D65]/40 bg-[#431B1A] p-3 text-xs text-[#F6B4AF]">
                    {assistError}
                  </div>
                )}
                {assistResult && (
                  <div className="rounded-xl border border-[#40916C]/50 bg-[#1B4332] p-3 text-xs text-[#8CE0B4]">
                    {assistResult}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C8A86B] px-5 py-2.5 text-xs font-semibold text-[#0E1612] hover:bg-[#D8BA7F] disabled:opacity-60"
                >
                  <Building2 className="h-4 w-4" />
                  {submitting ? "Logging Request…" : "Confirm & Record Assistance Request"}
                </button>
              </form>
            </section>
          </>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[#15211B] p-8 text-sm">
            Loading Reverse Accessibility recovery plan…
          </div>
        )}
      </div>
    </div>
  );
}
