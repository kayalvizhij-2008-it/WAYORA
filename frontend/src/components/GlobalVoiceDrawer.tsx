import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { Captions, Mic, X } from "lucide-react";
import { useWayora } from "../context/WayoraContext";
import { VoiceAssistantPanel } from "./VoiceAssistantPanel";

export function GlobalAccessibilityChrome() {
  const location = useLocation();
  const {
    voiceDrawerOpen,
    setVoiceDrawerOpen,
    accessibilityPrefs,
    liveAnnouncement,
    liveCaption,
    setLiveCaption,
    visualNotice,
    clearVisualNotice,
  } = useWayora();

  // Keyboard shortcuts: Alt+V (Voice Assistant), Escape (close drawer)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        setVoiceDrawerOpen(!voiceDrawerOpen);
      } else if (e.key === "Escape" && voiceDrawerOpen) {
        setVoiceDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [voiceDrawerOpen, setVoiceDrawerOpen]);

  const captionSizeClass =
    accessibilityPrefs.caption_size === "lg"
      ? "text-base px-4 py-3"
      : accessibilityPrefs.caption_size === "sm"
        ? "text-xs px-3 py-1.5"
        : "text-sm px-3.5 py-2";

  return (
    <>
      {/* Invisible Screen-Reader ARIA Live Region */}
      {accessibilityPrefs.screen_reader_announcements && (
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveAnnouncement}
        </div>
      )}

      {/* Hearing Accessibility: Visual Notification Banner */}
      {accessibilityPrefs.visual_notifications && visualNotice && (
        <div
          role="alert"
          className="fixed top-4 right-4 z-50 max-w-sm rounded-xl border border-[#C5A46D]/60 bg-[#101A16]/95 p-3.5 text-[#E9E5D9] shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono-num uppercase text-[#C5A46D]">
                {visualNotice.title}
              </div>
              <p className="mt-0.5 text-xs text-[#E9E5D9]">{visualNotice.body}</p>
            </div>
            <button
              type="button"
              onClick={clearVisualNotice}
              aria-label="Dismiss visual alert"
              className="rounded p-1 text-[#A5B0A8] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Hearing Accessibility: Live Captions Overlay */}
      {accessibilityPrefs.live_captions && liveCaption && (
        <div
          aria-label="Live Speech & Assistant Captions"
          className={`fixed left-1/2 -translate-x-1/2 z-40 max-w-xl w-[92vw] sm:w-auto rounded-xl border border-[#C5A46D]/50 bg-[#101A16]/95 text-[#E9E5D9] shadow-2xl backdrop-blur-md flex items-center gap-2.5 ${
            location.pathname === "/navigate" ? "bottom-52 sm:bottom-40" : "bottom-20"
          } ${captionSizeClass}`}
        >
          <Captions className="h-4 w-4 shrink-0 text-[#C5A46D]" aria-hidden="true" />
          <span className="flex-1 leading-snug">{liveCaption}</span>
          <button
            type="button"
            onClick={() => setLiveCaption("")}
            aria-label="Clear caption"
            className="rounded p-1 text-[#A5B0A8] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Global Floating ElevenLabs Multilingual Voice FAB */}
      {location.pathname !== "/voice" && location.pathname !== "/navigate" && (
        <div className="fixed bottom-4 right-4 z-40">
          {!voiceDrawerOpen ? (
            <button
              type="button"
              onClick={() => setVoiceDrawerOpen(true)}
              aria-label="Open WAYORA Multilingual Voice Assistant (Alt+V)"
              className="inline-flex items-center gap-2 rounded-full border border-[#C5A46D]/70 bg-[#101A16]/95 px-4 py-2.5 text-xs font-semibold text-[#E9E5D9] shadow-2xl backdrop-blur-md hover:bg-[#173D30] transition-colors"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#C5A46D] text-[#101A16]">
                <Mic className="h-3.5 w-3.5" />
              </span>
              <span>Voice AI</span>
              <span className="rounded bg-[#28664A] px-1.5 py-0.5 text-[10px] font-mono-num uppercase text-[#E9E5D9]">
                {accessibilityPrefs.preferred_language}
              </span>
            </button>
          ) : (
            <div className="w-[92vw] max-w-md shadow-2xl rounded-2xl">
              <VoiceAssistantPanel compact onCloseDrawer={() => setVoiceDrawerOpen(false)} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
