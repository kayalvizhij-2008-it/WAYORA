import { useState } from "react";
import {
  Accessibility,
  Brain,
  CheckCircle2,
  Ear,
  Eye,
  Hand,
  Keyboard,
  Languages,
  MessageSquare,
  RotateCcw,
  Save,
  Volume2,
} from "lucide-react";
import { SpatialNavRail } from "../components/SpatialNavRail";
import { useWayora } from "../context/WayoraContext";

const APP_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ta", label: "தமிழ் (Tamil)" },
  { code: "hi", label: "हिन्दी (Hindi)" },
  { code: "kn", label: "ಕನ್ನಡ (Kannada)" },
  { code: "te", label: "తెలుగు (Telugu)" },
  { code: "ml", label: "മലയാളം (Malayalam)" },
  { code: "mr", label: "मराठी (Marathi)" },
  { code: "bn", label: "বাংলা (Bengali)" },
  { code: "gu", label: "ગુજરાતી (Gujarati)" },
  { code: "es", label: "Español (Spanish)" },
];

export function AccessibilityCenterPage() {
  const {
    accessibilityPrefs,
    updateAccessibilityPrefs,
    resetAccessibilityPrefs,
    announce,
    setVoiceDrawerOpen,
  } = useWayora();

  const [savedNotice, setSavedNotice] = useState("");

  const handleSaveSnapshot = async () => {
    await updateAccessibilityPrefs({ ...accessibilityPrefs });
    setSavedNotice("All Vision, Hearing, Speech, Motor, Cognitive, and Language preferences saved.");
    announce("Accessibility Center settings saved and applied.", {
      caption: true,
      visualTitle: "Accessibility Center",
      tone: "success",
    });
  };

  const handleReset = async () => {
    await resetAccessibilityPrefs();
    setSavedNotice("Restored default Accessibility Center configuration.");
  };

  const handleTestSpeech = () => {
    const sample =
      accessibilityPrefs.preferred_language === "ta"
        ? "வணக்கம். WAYORA அணுகல் மையம் செயலில் உள்ளது."
        : accessibilityPrefs.preferred_language === "hi"
          ? "नमस्ते। WAYORA सुगम्यता केंद्र सक्रिय है।"
          : "WAYORA Accessibility Center speech guidance and live captions are active.";
    announce(sample, { caption: true, visualTitle: "Live Captions & Speech Check", tone: "info" });
    if ("speechSynthesis" in window && accessibilityPrefs.tts_enabled) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sample);
      u.lang = accessibilityPrefs.preferred_language === "ta" ? "ta-IN" : accessibilityPrefs.preferred_language === "hi" ? "hi-IN" : "en-IN";
      window.speechSynthesis.speak(u);
    }
  };

  return (
    <div className="min-h-screen bg-[#101A16] text-[#E9E5D9] md:pl-20 pt-16 md:pt-8 pb-24">
      <SpatialNavRail variant="floating-dark" />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-widest text-[#C5A46D]">
              <Accessibility className="h-3.5 w-3.5" />
              Dedicated Functional Accessibility Architecture
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight">
              WAYORA Accessibility Center
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-[#A5B0A8]">
              Independent, real-time interface controls for Vision, Hearing, Speech, Motor, Cognitive, and
              Multilingual accessibility — persisted across every screen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#14221C] px-3.5 py-2 text-xs font-medium text-[#A5B0A8] hover:border-[#C5A46D] hover:text-[#E9E5D9]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C5A46D] px-4 py-2 text-xs font-semibold text-[#101A16] hover:bg-[#D7B983]"
            >
              <Save className="h-3.5 w-3.5" />
              Save &amp; Apply All
            </button>
          </div>
        </header>

        {savedNotice && (
          <div className="rounded-xl border border-[#28664A] bg-[#173D30]/75 px-4 py-3 text-xs text-[#E9E5D9] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[#74C69D]" />
            <span>{savedNotice}</span>
          </div>
        )}

        {/* 6 Dedicated Accessibility Domains Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* A. VISION ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-vision-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                  <Eye className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar A</span>
                  <h2 id="a11y-vision-heading" className="font-display text-lg font-semibold">
                    Vision Accessibility
                  </h2>
                </div>
              </div>
              <span className="font-mono-num text-xs text-[#A5B0A8]">
                {Math.round(accessibilityPrefs.font_scale * 100)}% scale
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">High-Contrast Surface Mode</div>
                  <div className="text-[#A5B0A8]">Boosts border crispness and foreground-to-surface ratio</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.high_contrast}
                  onChange={(e) => updateAccessibilityPrefs({ high_contrast: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <label className="block rounded-xl border border-white/10 bg-[#101A16] p-3.5">
                <div className="flex justify-between font-medium mb-2">
                  <span>Adjustable Font Scale</span>
                  <span className="font-mono-num text-[#C5A46D]">
                    {Math.round(accessibilityPrefs.font_scale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Adjustable font scale"
                  min={0.9}
                  max={1.4}
                  step={0.05}
                  value={accessibilityPrefs.font_scale}
                  onChange={(e) => updateAccessibilityPrefs({ font_scale: Number(e.target.value) })}
                  className="w-full accent-[#C5A46D]"
                />
              </label>

              <div className="rounded-xl border border-white/10 bg-[#101A16] p-3.5">
                <div className="font-medium mb-2">Letter &amp; Line Text Spacing</div>
                <div className="grid grid-cols-3 gap-2">
                  {(["normal", "relaxed", "wide"] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => updateAccessibilityPrefs({ text_spacing: sp })}
                      className={`rounded-lg border py-1.5 capitalize text-xs ${
                        accessibilityPrefs.text_spacing === sp
                          ? "border-[#C5A46D] bg-[#173D30] text-[#E9E5D9]"
                          : "border-white/15 bg-[#14221C] text-[#A5B0A8]"
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3 cursor-pointer">
                  <span>Enhanced Gold Focus Halo</span>
                  <input
                    type="checkbox"
                    checked={accessibilityPrefs.enhanced_focus}
                    onChange={(e) => updateAccessibilityPrefs({ enhanced_focus: e.target.checked })}
                    className="h-4 w-4 accent-[#C5A46D]"
                  />
                </label>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3 cursor-pointer">
                  <span>Reduced Motion Mode</span>
                  <input
                    type="checkbox"
                    checked={accessibilityPrefs.reduced_motion}
                    onChange={(e) => updateAccessibilityPrefs({ reduced_motion: e.target.checked })}
                    className="h-4 w-4 accent-[#C5A46D]"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* B. HEARING ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-hearing-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                  <Ear className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar B</span>
                  <h2 id="a11y-hearing-heading" className="font-display text-lg font-semibold">
                    Hearing Accessibility
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={handleTestSpeech}
                className="rounded-lg border border-[#C5A46D]/50 px-2.5 py-1 text-[11px] text-[#C5A46D] hover:bg-[#173D30]"
              >
                Preview Caption Bar
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Live Captions Dock Across App</div>
                  <div className="text-[#A5B0A8]">Renders real-time captions for voice replies and route cues</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.live_captions}
                  onChange={(e) => updateAccessibilityPrefs({ live_captions: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <div className="rounded-xl border border-white/10 bg-[#101A16] p-3.5">
                <div className="font-medium mb-2">Adjustable Caption Text Size</div>
                <div className="grid grid-cols-3 gap-2">
                  {(["sm", "md", "lg"] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => updateAccessibilityPrefs({ caption_size: sz })}
                      className={`rounded-lg border py-1.5 uppercase text-xs ${
                        accessibilityPrefs.caption_size === sz
                          ? "border-[#C5A46D] bg-[#173D30] text-[#E9E5D9]"
                          : "border-white/15 bg-[#14221C] text-[#A5B0A8]"
                      }`}
                    >
                      {sz === "sm" ? "Compact" : sz === "md" ? "Medium" : "Large"}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Visual Alert Banners (Zero Audio-Only Alerts)</div>
                  <div className="text-[#A5B0A8]">Displays on-screen notification cards for state &amp; barrier updates</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.visual_notifications}
                  onChange={(e) => updateAccessibilityPrefs({ visual_notifications: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>
            </div>
          </section>

          {/* C. SPEECH ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-speech-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar C</span>
                  <h2 id="a11y-speech-heading" className="font-display text-lg font-semibold">
                    Speech Accessibility
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoiceDrawerOpen(true)}
                className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] hover:border-[#C5A46D]"
              >
                Open Voice Panel
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Text-Only Mode (No Speaking Required)</div>
                  <div className="text-[#A5B0A8]">
                    Disables mic prompts and prioritizes typed input, quick phrases, and text output
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.text_only_mode}
                  onChange={(e) => updateAccessibilityPrefs({ text_only_mode: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Text-to-Speech Voice Readback</div>
                  <div className="text-[#A5B0A8]">
                    Enables spoken route instructions via ElevenLabs multilingual audio or browser speech
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.tts_enabled}
                  onChange={(e) => updateAccessibilityPrefs({ tts_enabled: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>
            </div>
          </section>

          {/* D. MOTOR ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-motor-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                <Hand className="h-4 w-4" />
              </div>
              <div>
                <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar D</span>
                <h2 id="a11y-motor-heading" className="font-display text-lg font-semibold">
                  Motor &amp; Keyboard Accessibility
                </h2>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Large Clickable Controls (44px+ Targets)</div>
                  <div className="text-[#A5B0A8]">Increases button &amp; form hit-areas for switch/touch navigation</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.large_targets}
                  onChange={(e) => updateAccessibilityPrefs({ large_targets: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Simplified Single-Click Interactions</div>
                  <div className="text-[#A5B0A8]">Removes unnecessary timed transitions and hover-dependent actions</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.simplified_interactions}
                  onChange={(e) => updateAccessibilityPrefs({ simplified_interactions: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <div className="rounded-xl border border-white/10 bg-[#101A16] p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#A5B0A8]">
                  <Keyboard className="h-4 w-4 text-[#C5A46D]" />
                  <span>Global Shortcuts: <code className="text-[#E9E5D9]">Tab</code> navigate · <code className="text-[#E9E5D9]">Alt+V</code> Voice AI</span>
                </div>
              </div>
            </div>
          </section>

          {/* E. COGNITIVE ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-cognitive-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                <Brain className="h-4 w-4" />
              </div>
              <div>
                <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar E</span>
                <h2 id="a11y-cognitive-heading" className="font-display text-lg font-semibold">
                  Cognitive Accessibility
                </h2>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Simple Language Mode</div>
                  <div className="text-[#A5B0A8]">Transforms route cues &amp; warnings into direct plain steps</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.simple_language_mode}
                  onChange={(e) => updateAccessibilityPrefs({ simple_language_mode: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Reduce Visual Distractions (Calm Mode)</div>
                  <div className="text-[#A5B0A8]">Hides decorative blurs and keeps calm predictable panels</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.distraction_reduced}
                  onChange={(e) => updateAccessibilityPrefs({ distraction_reduced: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>

              <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#101A16] p-3.5 cursor-pointer">
                <div>
                  <div className="font-medium text-[#E9E5D9]">Screen-Reader ARIA Live Route Updates</div>
                  <div className="text-[#A5B0A8]">Announces corridor switches, GPS updates, and barrier alerts</div>
                </div>
                <input
                  type="checkbox"
                  checked={accessibilityPrefs.screen_reader_announcements}
                  onChange={(e) => updateAccessibilityPrefs({ screen_reader_announcements: e.target.checked })}
                  className="h-4 w-4 accent-[#C5A46D]"
                />
              </label>
            </div>
          </section>

          {/* F. LANGUAGE ACCESSIBILITY */}
          <section
            aria-labelledby="a11y-language-heading"
            className="rounded-2xl border border-white/12 bg-[#14221C] p-6 space-y-5"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#173D30] text-[#C5A46D]">
                <Languages className="h-4 w-4" />
              </div>
              <div>
                <span className="text-[10px] font-mono-num uppercase tracking-wider text-[#C5A46D]">Pillar F</span>
                <h2 id="a11y-language-heading" className="font-display text-lg font-semibold">
                  Multilingual &amp; Regional Language
                </h2>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <label className="block rounded-xl border border-white/10 bg-[#101A16] p-3.5">
                <div className="font-medium mb-2">Primary Interface &amp; Assistant Language</div>
                <select
                  aria-label="Primary application language"
                  value={accessibilityPrefs.preferred_language}
                  onChange={(e) => updateAccessibilityPrefs({ preferred_language: e.target.value })}
                  className="w-full rounded-xl border border-white/15 bg-[#14221C] px-3 py-2.5 text-sm text-[#E9E5D9]"
                >
                  {APP_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="bg-[#101A16]">
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="rounded-xl border border-[#28664A]/60 bg-[#173D30]/40 p-4 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 font-semibold text-[#C5A46D]">
                  <Volume2 className="h-3.5 w-3.5" />
                  Language Parity Guarantee
                </div>
                <p className="text-[#A5B0A8] leading-relaxed">
                  Speaking or typing in Tamil, Hindi, Kannada, Telugu, Malayalam, Bengali, Marathi, Gujarati, or
                  English keeps both the ElevenLabs Voice Assistant responses and Communication Hub instructions in that
                  same language without silently forcing English.
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
