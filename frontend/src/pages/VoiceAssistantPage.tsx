import { Mic, ShieldCheck } from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { VoiceAssistantPanel } from "../components/VoiceAssistantPanel";
import { useWayora } from "../context/WayoraContext";

export function VoiceAssistantPage() {
  const { activeProfile, selectedStateDetail, corridorId, accessibilityPrefs } = useWayora();

  return (
    <div className="min-h-screen bg-[#101A16] text-[#E9E5D9] md:pl-20 pt-16 md:pt-8 pb-20">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-widest text-[#C5A46D]">
              <Mic className="h-3.5 w-3.5" />
              ElevenLabs Multilingual Voice &amp; Text Intelligence
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Multilingual Spatial Voice Assistant
            </h1>
            <p className="mt-1.5 text-sm text-[#A5B0A8]">
              Auto-detects speech and replies in the exact same language across Tamil, Hindi, English, Kannada, Telugu,
              Malayalam, Marathi, Bengali, Gujarati, and Spanish.
            </p>
          </div>
          <div className="rounded-xl border border-white/12 bg-[#14221C] px-3.5 py-2 text-xs text-[#A5B0A8]">
            <div>
              Profile: <strong className="text-[#E9E5D9]">{activeProfile.persona_label}</strong>
            </div>
            <div>
              Context:{" "}
              <strong className="text-[#C5A46D]">
                {selectedStateDetail ? `${selectedStateDetail.name} (${selectedStateDetail.iso_code})` : corridorId}
              </strong>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 min-h-[540px]">
            <VoiceAssistantPanel />
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-white/12 bg-[#14221C] p-5 space-y-3 text-xs">
              <div className="inline-flex items-center gap-1.5 font-mono-num uppercase text-[#C5A46D]">
                <ShieldCheck className="h-4 w-4" />
                Privacy &amp; ElevenLabs Architecture
              </div>
              <ul className="space-y-2 text-[#A5B0A8] leading-relaxed">
                <li>
                  • <strong className="text-[#E9E5D9]">Server-Side Key Safety:</strong> API credentials live strictly in server environment variables (`ELEVENLABS_API_KEY`).
                </li>
                <li>
                  • <strong className="text-[#E9E5D9]">No Audio Retention:</strong> Microphone streams forward in-memory for Speech-to-Text when consent is enabled and are never written to disk.
                </li>
                <li>
                  • <strong className="text-[#E9E5D9]">Same-Language Parity:</strong> Spoken Tamil returns Tamil audio &amp; text; spoken Hindi returns Hindi; text fallback works identically when Text-Only Mode is active ({accessibilityPrefs.text_only_mode ? "ON" : "OFF"}).
                </li>
                <li>
                  • <strong className="text-[#E9E5D9]">Zero Route Fabrication:</strong> Route safety metrics come directly from WAYORA&apos;s deterministic NetworkX &amp; OSRM backend.
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
