import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  Download,
  HeartHandshake,
  HelpCircle,
  Languages,
  Printer,
  Share2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";

function StepPictogram({ code }: { code: string }) {
  if (code === "barrier_detour") return <AlertTriangle className="h-5 w-5 text-[#E06D65]" />;
  if (code === "unknown_caution") return <HelpCircle className="h-5 w-5 text-[#EAD2A2]" />;
  if (code === "accessible_destination") return <CheckCircle2 className="h-5 w-5 text-[#74C69D]" />;
  return <ArrowUp className="h-5 w-5 text-[#C8A86B]" />;
}

export function CommunicationPage() {
  const {
    corridors,
    corridorId,
    activeProfile,
    routeResponse,
    selectedRoute,
    offlinePacks,
    saveOfflinePack,
  } = useWayora();

  const activeCorridor = corridors.find((c) => c.id === corridorId);
  const [language, setLanguage] = useState(activeProfile.preferred_language || "en");
  const [simplified, setSimplified] = useState(true);
  const [pack, setPack] = useState<{
    language: string;
    language_label: string;
    steps: Array<{ step: number; pictogram: string; text: string; distance_m: number; compatibility: string }>;
    tts_script: string;
  } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [caregiverShareLink, setCaregiverShareLink] = useState("");

  useEffect(() => {
    if (!selectedRoute) return;
    api
      .buildCommunicationPack(selectedRoute.segments, language, simplified)
      .then((res) => setPack(res))
      .catch(() => undefined);
  }, [selectedRoute?.id, language, simplified]);

  const handleSpeak = () => {
    if (!("speechSynthesis" in window) || !pack?.tts_script) return;
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const utter = new SpeechSynthesisUtterance(pack.tts_script);
    utter.lang =
      language === "hi"
        ? "hi-IN"
        : language === "kn"
          ? "kn-IN"
          : language === "ta"
            ? "ta-IN"
            : language === "es"
              ? "es-ES"
              : "en-US";
    utter.rate = 0.94;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleSaveOffline = () => {
    if (!selectedRoute || !pack) return;
    saveOfflinePack({
      id: `${corridorId}-${selectedRoute.id}-${language}`,
      savedAt: new Date().toISOString(),
      corridorName: activeCorridor?.name || corridorId,
      originLabel: routeResponse?.origin_label || "Origin",
      destinationLabel: routeResponse?.destination_label || "Destination",
      routeTitle: selectedRoute.title,
      distanceM: selectedRoute.total_distance_m,
      steps: pack.steps,
    });
    setSavedMsg("Saved offline step guide to browser storage and PWA cache.");
  };

  const handleDownloadJson = () => {
    if (!pack || !selectedRoute) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            platform: "WAYORA",
            route: selectedRoute.title,
            profile: activeProfile.name,
            passport: activeProfile.communication_passport,
            instructions: pack.steps,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wayora-offline-journey-${language}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#11221A] md:pl-20 pt-16 md:pt-8 pb-16">
      <SpatialNavRail variant="ivory-rail" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFD8CA] pb-5">
          <div>
            <p className="text-xs font-mono-num uppercase tracking-wider text-[#2D6A4F]">
              Adaptive Communication, Voice &amp; Offline Instructions
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#143326]">
              Communication &amp; Assistance Hub
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs">
              <Languages className="h-3.5 w-3.5 text-[#2D6A4F]" />
              <select
                aria-label="Instruction language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="bg-transparent font-medium focus:outline-none"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
                <option value="kn">ಕನ್ನಡ (Kannada)</option>
                <option value="ta">தமிழ் (Tamil)</option>
                <option value="es">Español (Spanish)</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-2 rounded-xl border border-[#CFC7B7] bg-[#EFEAE0] px-3 py-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={simplified}
                onChange={(e) => setSimplified(e.target.checked)}
                className="accent-[#143326]"
              />
              <span>Simplified Mode</span>
            </label>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pictogram + Voice Directions */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-[#283D32] bg-[#0E1612] p-5 text-[#F7F4EC] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono-num uppercase text-[#C8A86B]">
                    {selectedRoute?.title || "Active Journey"}
                  </div>
                  <h2 className="font-display text-lg font-semibold">
                    Pictogram &amp; Voice Step Guide ({pack?.language_label || "English"})
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSpeak}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A86B] px-3.5 py-2 text-xs font-semibold text-[#0E1612]"
                  >
                    {speaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    {speaking ? "Stop Voice" : "Read Aloud (TTS)"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveOffline}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#15211B] px-3 py-2 text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5" /> Save Offline
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#15211B] px-3 py-2 text-xs font-medium"
                  >
                    Export JSON
                  </button>
                </div>
              </div>

              {savedMsg && (
                <div className="rounded-xl bg-[#1B4332] px-3 py-2 text-xs text-[#8CE0B4]">
                  {savedMsg}
                </div>
              )}

              <ol className="space-y-2.5">
                {(pack?.steps || []).map((st) => (
                  <li
                    key={st.step}
                    className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#15211B] p-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0E1612] border border-white/10">
                      <StepPictogram code={st.pictogram} />
                    </div>
                    <div className="flex-1 text-sm leading-relaxed">{st.text}</div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Saved Offline Packs */}
            {offlinePacks.length > 0 && (
              <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0]/80 p-5 space-y-2">
                <h3 className="font-display text-sm font-semibold text-[#143326]">
                  Saved Offline Journey Packs ({offlinePacks.length})
                </h3>
                {offlinePacks.map((op) => (
                  <div
                    key={op.id}
                    className="flex items-center justify-between rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#143326]">{op.routeTitle}</div>
                      <div className="text-[#4F6258]">
                        {op.originLabel} → {op.destinationLabel} ({op.steps.length} steps)
                      </div>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#4F6258]">
                      Saved {new Date(op.savedAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Communication Passport & Caregiver Collaboration */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#143326]">
                  Communication Passport
                </h2>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#143326]/25 px-2.5 py-1 text-xs font-medium text-[#143326]"
                >
                  <Printer className="h-3.5 w-3.5" /> Print Card
                </button>
              </div>

              <div className="rounded-xl border border-[#DFD8CA] bg-[#F7F4EC] p-4 space-y-2 text-xs">
                <div>
                  <span className="text-[#4F6258]">Traveler Profile:</span>{" "}
                  <strong className="text-[#143326]">{activeProfile.persona_label}</strong>
                </div>
                <div>
                  <span className="text-[#4F6258]">Preferred Interaction:</span>{" "}
                  <strong className="text-[#143326]">
                    {activeProfile.communication_passport?.preferred_contact || "Clear calm text/speech"}
                  </strong>
                </div>
                <div>
                  <span className="text-[#4F6258]">Pacing &amp; Space Note:</span>{" "}
                  <span>{activeProfile.communication_passport?.pace_note}</span>
                </div>
                <div className="pt-2">
                  <div className="font-semibold text-[#143326] mb-1">Tap-to-Show Phrases:</div>
                  <div className="space-y-1.5">
                    {(activeProfile.communication_passport?.assistance_phrases || []).map((ph, i) => (
                      <div key={i} className="rounded-lg bg-[#EFEAE0] px-3 py-2 font-medium text-[#143326]">
                        &ldquo;{ph}&rdquo;
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#DFD8CA] bg-[#EFEAE0] p-6 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-display text-base font-semibold text-[#143326]">
                <HeartHandshake className="h-4 w-4 text-[#2D6A4F]" />
                Caregiver Collaboration
              </div>
              <p className="text-[#35443C]">
                Status:{" "}
                <strong>
                  {activeProfile.caregiver_permissions?.enabled
                    ? `Enabled for ${activeProfile.caregiver_permissions.caregiver_name || "Trusted Caregiver"}`
                    : "Disabled (Private Mode)"}
                </strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  const token = `wayora-copilot-${corridorId}-${selectedRoute?.strategy || "step_free"}`;
                  setCaregiverShareLink(`${window.location.origin}/workspace?share=${token}`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#143326] px-4 py-2 text-xs font-semibold text-[#F7F4EC]"
              >
                <Share2 className="h-3.5 w-3.5 text-[#C8A86B]" />
                Generate Read-Only Snapshot Link
              </button>
              {caregiverShareLink && (
                <div className="rounded-xl border border-[#2D6A4F]/30 bg-[#F7F4EC] p-3 font-mono-num text-[11px] break-all text-[#143326]">
                  {caregiverShareLink}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
