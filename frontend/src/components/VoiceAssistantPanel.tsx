import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { useWayora } from "../context/WayoraContext";
import { api } from "../lib/api";
import type { VoiceChatTurn, VoiceLanguageInfo, VoicePreset } from "../types";

type AssistantState = "idle" | "listening" | "processing" | "speaking";

interface VoiceAssistantPanelProps {
  compact?: boolean;
  onCloseDrawer?: () => void;
}

const DEFAULT_LANGS: VoiceLanguageInfo[] = [
  { code: "en", label: "English", native: "English", bcp47: "en-IN", iso639_3: "eng" },
  { code: "ta", label: "Tamil", native: "தமிழ்", bcp47: "ta-IN", iso639_3: "tam" },
  { code: "hi", label: "Hindi", native: "हिन्दी", bcp47: "hi-IN", iso639_3: "hin" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ", bcp47: "kn-IN", iso639_3: "kan" },
  { code: "te", label: "Telugu", native: "తెలుగు", bcp47: "te-IN", iso639_3: "tel" },
  { code: "ml", label: "Malayalam", native: "മലയാളം", bcp47: "ml-IN", iso639_3: "mal" },
  { code: "mr", label: "Marathi", native: "मराठी", bcp47: "mr-IN", iso639_3: "mar" },
  { code: "bn", label: "Bengali", native: "বাংলা", bcp47: "bn-IN", iso639_3: "ben" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી", bcp47: "gu-IN", iso639_3: "guj" },
  { code: "es", label: "Spanish", native: "Español", bcp47: "es-ES", iso639_3: "spa" },
];

const QUICK_PROMPTS = [
  { label: "தமிழ் (Tamil Route)", text: "வணக்கம், தடைகள் மற்றும் அணுகல் பாதை சொல்லுங்கள்", lang: "auto" },
  { label: "हिन्दी (Hindi Route)", text: "नमस्ते, सुगम मार्ग और सक्रिय अवरोध बताइए", lang: "auto" },
  { label: "English (Recovery)", text: "Show step-free route & Reverse Accessibility options", lang: "auto" },
  { label: "ಕನ್ನಡ (Kannada)", text: "ನಮಸ್ಕಾರ, ಪ್ರವೇಶಿಸಬಹುದಾದ ದಾರಿ ತೋರಿಸಿ", lang: "auto" },
];

export function VoiceAssistantPanel({ compact = false, onCloseDrawer }: VoiceAssistantPanelProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    corridorId,
    originId,
    destinationId,
    activeProfile,
    selectedStateCode,
    voiceSessionId,
    accessibilityPrefs,
    announce,
    setLiveCaption,
  } = useWayora();

  const [state, setState] = useState<AssistantState>("idle");
  const [elevenConfigured, setElevenConfigured] = useState(false);
  const [voices, setVoices] = useState<VoicePreset[]>([]);
  const [languages, setLanguages] = useState<VoiceLanguageInfo[]>(DEFAULT_LANGS);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>("JBFqnCBsd6RMkjVDRZzb");
  const [preferredLanguage, setPreferredLanguage] = useState<string>(
    accessibilityPrefs.preferred_language && accessibilityPrefs.preferred_language !== "en"
      ? accessibilityPrefs.preferred_language
      : "auto"
  );
  const [detectedLanguage, setDetectedLanguage] = useState<string>(
    accessibilityPrefs.preferred_language || "en"
  );
  const [recordingConsent, setRecordingConsent] = useState<boolean>(false);
  const [storeHistory, setStoreHistory] = useState<boolean>(true);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(!accessibilityPrefs.text_only_mode);
  const [turns, setTurns] = useState<VoiceChatTurn[]>([]);
  const [inputText, setInputText] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [configNotice, setConfigNotice] = useState<string | null>(null);
  const [suggestedActions, setSuggestedActions] = useState<Array<{ label: string; route: string }>>([]);
  const [waveform, setWaveform] = useState<number[]>(Array(16).fill(14));

  // Audio playback refs (ElevenLabs base64 MP3 OR Web Speech API fallback)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastAudioUrlRef = useRef<string | null>(null);
  const [audioPaused, setAudioPaused] = useState<boolean>(false);
  const [lastSpokenPayload, setLastSpokenPayload] = useState<{ text: string; bcp47: string; hasAudio: boolean } | null>(null);

  // Mic & Web Audio Analyser refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafWaveRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    let active = true;
    api.getVoiceConfig?.()
      .then((cfg) => {
        if (!active) return;
        setElevenConfigured(cfg.elevenlabs_configured);
        setVoices(cfg.voices || []);
        if (cfg.default_voice_id) setSelectedVoiceId(cfg.default_voice_id);
        if (cfg.supported_languages?.length) setLanguages(cfg.supported_languages);
        if (cfg.notice) setConfigNotice(cfg.notice);
      })
      .catch(() => undefined);

    api.getVoiceSession?.(voiceSessionId)
      .then((sess) => {
        if (!active) return;
        if (sess.turns?.length) setTurns(sess.turns);
        if (sess.detected_language) setDetectedLanguage(sess.detected_language);
        if (sess.preferred_language) setPreferredLanguage(sess.preferred_language);
        setRecordingConsent(Boolean(sess.recording_consent));
        setStoreHistory(Boolean(sess.store_history));
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [voiceSessionId]);

  useEffect(() => {
    return () => {
      stopPlayback();
      stopMicStream();
    };
  }, []);

  const stopMicStream = () => {
    if (rafWaveRef.current !== null) {
      cancelAnimationFrame(rafWaveRef.current);
      rafWaveRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWaveform(Array(16).fill(14));
  };

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setAudioPaused(false);
    setState((s) => (s === "speaking" ? "idle" : s));
  };

  const playAudioOrSpeech = (replyText: string, bcp47: string, audioBase64?: string | null) => {
    stopPlayback();
    setLiveCaption(replyText);

    if (audioBase64) {
      if (lastAudioUrlRef.current) URL.revokeObjectURL(lastAudioUrlRef.current);
      const bin = atob(audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "audio/mpeg" });
      const url = URL.createObjectURL(blob);
      lastAudioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      setLastSpokenPayload({ text: replyText, bcp47, hasAudio: true });
      setState("speaking");
      audio.onended = () => {
        setState("idle");
        setAudioPaused(false);
      };
      audio.onerror = () => setState("idle");
      audio.play().catch(() => setState("idle"));
      return;
    }

    if (autoSpeak && !accessibilityPrefs.text_only_mode && typeof window !== "undefined" && "speechSynthesis" in window) {
      setLastSpokenPayload({ text: replyText, bcp47, hasAudio: false });
      const utter = new SpeechSynthesisUtterance(replyText);
      utter.lang = bcp47;
      utter.rate = 0.95;
      utter.onend = () => setState("idle");
      utter.onerror = () => setState("idle");
      setState("speaking");
      window.speechSynthesis.speak(utter);
    } else {
      setLastSpokenPayload({ text: replyText, bcp47, hasAudio: false });
    }
  };

  const handleTogglePause = () => {
    if (audioRef.current && lastSpokenPayload?.hasAudio) {
      if (audioRef.current.paused) {
        audioRef.current.play();
        setAudioPaused(false);
        setState("speaking");
      } else {
        audioRef.current.pause();
        setAudioPaused(true);
        setState("idle");
      }
    } else if ("speechSynthesis" in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setAudioPaused(false);
        setState("speaking");
      } else if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
        setAudioPaused(true);
      }
    }
  };

  const handleReplay = () => {
    if (!lastSpokenPayload) return;
    if (lastSpokenPayload.hasAudio && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => undefined);
      setState("speaking");
      setAudioPaused(false);
    } else {
      playAudioOrSpeech(lastSpokenPayload.text, lastSpokenPayload.bcp47, null);
    }
  };

  const sendMessage = async (msgText: string, langOverride?: string) => {
    const clean = msgText.trim();
    if (!clean || state === "processing") return;

    setStatusError(null);
    setState("processing");
    const optimisticUser: VoiceChatTurn = {
      role: "user",
      text: clean,
      language: langOverride || preferredLanguage,
    };
    setTurns((prev) => [...prev, optimisticUser]);
    setInputText("");

    try {
      const res = await api.voiceChat({
        session_id: voiceSessionId,
        message: clean,
        preferred_language: langOverride || preferredLanguage,
        voice_id: selectedVoiceId,
        speak_response: autoSpeak && !accessibilityPrefs.text_only_mode,
        recording_consent: recordingConsent,
        store_history: storeHistory,
        context: {
          page: location.pathname,
          corridor: corridorId,
          origin_id: originId,
          destination_id: destinationId,
          profile_id: activeProfile.id,
          state_code: selectedStateCode,
        },
      });

      setDetectedLanguage(res.language);
      setTurns((prev) => [
        ...prev.slice(0, -1),
        { role: "user", text: clean, language: res.language },
        { role: "assistant", text: res.reply, language: res.language },
      ]);
      setSuggestedActions(res.suggested_actions || []);
      announce(res.reply, { caption: true });
      setState("idle");

      if (autoSpeak && !accessibilityPrefs.text_only_mode) {
        playAudioOrSpeech(res.reply, res.bcp47, res.tts?.audio_base64);
      }
    } catch (err: any) {
      setStatusError(err?.message || "Voice assistant request failed");
      setState("idle");
    }
  };

  const startOrStopRecording = async () => {
    if (accessibilityPrefs.text_only_mode) {
      setStatusError("Text-Only Mode is active in Accessibility Center. Turn it off or use text input below.");
      return;
    }
    if (!recordingConsent) {
      setStatusError("Please confirm microphone recording consent below before capturing audio.");
      return;
    }

    if (state === "listening") {
      mediaRecorderRef.current?.stop();
      stopMicStream();
      setState("processing");
      return;
    }

    setStatusError(null);

    // If ElevenLabs API is NOT configured, use browser SpeechRecognition if available
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!elevenConfigured && SpeechRec) {
      try {
        const rec = new SpeechRec();
        const langObj = languages.find((l) => l.code === (preferredLanguage === "auto" ? detectedLanguage : preferredLanguage));
        rec.lang = langObj?.bcp47 || "en-IN";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        setState("listening");
        rec.onresult = (event: any) => {
          const transcript = event.results?.[0]?.[0]?.transcript || "";
          setState("idle");
          if (transcript) {
            sendMessage(transcript);
          } else {
            setStatusError("Could not capture speech clearly; please try again or type below.");
          }
        };
        rec.onerror = (ev: any) => {
          setState("idle");
          setStatusError(`Microphone / browser STT unavailable (${ev.error}). Text input remains available.`);
        };
        rec.start();
        return;
      } catch {
        setState("idle");
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusError("Browser microphone access unavailable. Use text input below.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      // Live audio waveform visualization
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 32;
        src.connect(analyser);
        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const draw = () => {
          analyser.getByteFrequencyData(dataArr);
          const bars = Array.from({ length: 16 }, (_, idx) =>
            Math.max(12, Math.min(100, Math.round(((dataArr[idx % dataArr.length] || 18) / 255) * 100)))
          );
          setWaveform(bars);
          rafWaveRef.current = requestAnimationFrame(draw);
        };
        draw();
      }

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stopMicStream();
        if (blob.size < 200) {
          setStatusError("Recording was empty. Please speak clearly or use text input.");
          setState("idle");
          return;
        }
        try {
          const stt = await api.voiceStt(blob, preferredLanguage, true);
          if (stt.text) {
            await sendMessage(stt.text, preferredLanguage === "auto" ? stt.detected_language : preferredLanguage);
          } else {
            setStatusError(stt.detail || "Audio transcribed empty — please type your message or configure ELEVENLABS_API_KEY.");
            setState("idle");
          }
        } catch (err: any) {
          setStatusError(err?.message || "Speech-to-text failed.");
          setState("idle");
        }
      };

      setState("listening");
      mr.start();
    } catch {
      stopMicStream();
      setStatusError("Microphone permission denied or unavailable. Text chat works without speaking.");
      setState("idle");
    }
  };

  const handleClear = async () => {
    stopPlayback();
    setTurns([]);
    setSuggestedActions([]);
    setLastSpokenPayload(null);
    await api.clearVoiceSession?.(voiceSessionId).catch(() => undefined);
  };

  const activeLangInfo = languages.find((l) => l.code === detectedLanguage) || languages[0];

  return (
    <div className="flex flex-col h-full bg-[#101A16] text-[#E9E5D9] rounded-2xl border border-white/12 overflow-hidden">
      {/* Top Status & Context Header */}
      <div className="border-b border-white/10 bg-[#14221C] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
              state === "listening"
                ? "border-[#E06D65] bg-[#431B1A] text-[#F6B4AF] animate-pulse"
                : state === "speaking"
                  ? "border-[#C5A46D] bg-[#2E2616] text-[#C5A46D]"
                  : "border-[#28664A] bg-[#173D30] text-[#74C69D]"
            }`}
          >
            {state === "processing" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold truncate">
                WAYORA Multilingual Assistant
              </span>
              <span className="rounded-md bg-[#173D30] border border-[#C5A46D]/40 px-2 py-0.5 text-[10px] font-mono-num text-[#C5A46D]">
                {activeLangInfo.native} · {activeLangInfo.code.toUpperCase()}
              </span>
            </div>
            <div className="text-[11px] text-[#A5B0A8] truncate flex items-center gap-2">
              <span className="capitalize">State: {state}</span>
              <span>·</span>
              <span>
                {elevenConfigured ? "ElevenLabs Live" : "Text + Browser Speech Fallback"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleClear}
            title="Clear conversation history"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#A5B0A8] hover:border-[#C5A46D] hover:text-[#E9E5D9]"
          >
            <Trash2 className="h-3 w-3" />
            <span>Clear</span>
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-[#E9E5D9] hover:border-[#C5A46D]"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Controls: Language, Voice, Speech Playback */}
      <div className="border-b border-white/10 bg-[#101A16] px-4 py-2.5 flex flex-wrap items-center gap-2 text-xs">
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1">
          <Languages className="h-3.5 w-3.5 text-[#C5A46D]" />
          <select
            aria-label="Assistant language"
            value={preferredLanguage}
            onChange={(e) => {
              const val = e.target.value;
              setPreferredLanguage(val);
              if (val !== "auto") setDetectedLanguage(val);
            }}
            className="bg-transparent text-xs focus:outline-none"
          >
            <option value="auto" className="bg-[#101A16]">
              Auto-Detect (Preserve Language)
            </option>
            {languages.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#101A16]">
                {l.native} ({l.label})
              </option>
            ))}
          </select>
        </label>

        <select
          aria-label="ElevenLabs voice selector"
          value={selectedVoiceId}
          onChange={(e) => setSelectedVoiceId(e.target.value)}
          className="rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1 text-xs max-w-[190px]"
        >
          {voices.map((v) => (
            <option key={v.voice_id} value={v.voice_id} className="bg-[#101A16]">
              Voice: {v.name}
            </option>
          ))}
        </select>

        {/* Playback Controls */}
        <div className="ml-auto flex items-center gap-1">
          {lastSpokenPayload && (
            <>
              <button
                type="button"
                onClick={handleTogglePause}
                aria-label={audioPaused ? "Play audio" : "Pause audio"}
                className="rounded-lg border border-white/15 bg-[#14221C] p-1.5 hover:border-[#C5A46D]"
              >
                {audioPaused ? <Play className="h-3.5 w-3.5 text-[#74C69D]" /> : <Pause className="h-3.5 w-3.5 text-[#C5A46D]" />}
              </button>
              <button
                type="button"
                onClick={stopPlayback}
                aria-label="Stop audio"
                className="rounded-lg border border-white/15 bg-[#14221C] p-1.5 hover:border-[#E06D65]"
              >
                <Square className="h-3.5 w-3.5 text-[#E06D65]" />
              </button>
              <button
                type="button"
                onClick={handleReplay}
                aria-label="Replay audio"
                className="rounded-lg border border-white/15 bg-[#14221C] p-1.5 hover:border-[#C5A46D]"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#A5B0A8]" />
              </button>
            </>
          )}
          <label className="inline-flex items-center gap-1.5 ml-1 cursor-pointer text-[11px] text-[#A5B0A8]">
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="accent-[#C5A46D]"
            />
            Speak
          </label>
        </div>
      </div>

      {/* Config & Live Audio Waveform */}
      {configNotice && !elevenConfigured && (
        <div className="bg-[#252014] border-b border-[#C5A46D]/30 px-4 py-1.5 text-[11px] text-[#E5C98B] flex items-center gap-2">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{configNotice}</span>
        </div>
      )}

      {/* Active Waveform Strip */}
      <div className="px-4 py-2 border-b border-white/5 bg-[#0D1512] flex items-center gap-3">
        <div className="flex items-end gap-1 h-6 flex-1" aria-hidden="true">
          {waveform.map((h, i) => (
            <div
              key={i}
              className={`flex-1 rounded-full transition-all duration-150 ${
                state === "listening"
                  ? "bg-[#E06D65]"
                  : state === "speaking"
                    ? "bg-[#C5A46D]"
                    : "bg-[#28664A]/65"
              }`}
              style={{
                height: `${
                  state === "speaking" ? 28 + ((i * 23) % 68) : state === "listening" ? h : 16
                }%`,
              }}
            />
          ))}
        </div>
        <span className="text-[10px] font-mono-num text-[#A5B0A8] shrink-0">
          {selectedStateCode ? `INDIA · ${selectedStateCode}` : corridorId}
        </span>
      </div>

      {/* Transcript History */}
      <div className={`flex-1 overflow-y-auto p-4 space-y-3 ${compact ? "max-h-[290px]" : "min-h-[300px]"}`}>
        {turns.length === 0 && (
          <div className="space-y-3 text-xs text-[#A5B0A8]">
            <p className="leading-relaxed">
              Speak or type in <strong className="text-[#E9E5D9]">Tamil, Hindi, English, Kannada, Telugu, Malayalam, Marathi, Bengali, Gujarati, or Spanish</strong>.
              WAYORA detects your language automatically and responds in that exact language using real corridor, India State, and barrier telemetry.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp.label}
                  type="button"
                  onClick={() => sendMessage(qp.text, qp.lang)}
                  className="rounded-lg border border-white/15 bg-[#14221C] px-2.5 py-1.5 text-[11px] text-[#E9E5D9] hover:border-[#C5A46D]"
                >
                  {qp.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, idx) => (
          <div
            key={idx}
            className={`rounded-xl p-3 text-xs leading-relaxed ${
              t.role === "user"
                ? "ml-6 bg-[#173D30] border border-[#28664A] text-[#E9E5D9]"
                : "mr-4 bg-[#14221C] border border-white/12 text-[#E9E5D9]"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono-num text-[#C5A46D] mb-1">
              <span>{t.role === "user" ? "YOU" : "WAYORA ASSISTANT"}</span>
              <span>{t.language.toUpperCase()}</span>
            </div>
            <p>{t.text}</p>
          </div>
        ))}

        {suggestedActions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {suggestedActions.map((act) => (
              <button
                key={act.route + act.label}
                type="button"
                onClick={() => {
                  navigate(act.route);
                  onCloseDrawer?.();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#C5A46D]/50 bg-[#252014] px-2.5 py-1 text-[11px] font-medium text-[#E5C98B] hover:border-[#C5A46D]"
              >
                <Globe className="h-3 w-3" />
                {act.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Consent & Input Composer */}
      <div className="border-t border-white/10 bg-[#14221C] p-3 space-y-2.5">
        {statusError && (
          <div className="rounded-lg border border-[#E06D65]/40 bg-[#431B1A]/70 px-3 py-1.5 text-[11px] text-[#F6B4AF]">
            {statusError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A5B0A8]">
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={recordingConsent}
              onChange={(e) => setRecordingConsent(e.target.checked)}
              className="accent-[#C5A46D]"
            />
            <span>Mic recording consent (ephemeral · zero audio retention)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={storeHistory}
              onChange={(e) => setStoreHistory(e.target.checked)}
              className="accent-[#74C69D]"
            />
            <span>Session transcript</span>
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(inputText);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={startOrStopRecording}
            disabled={accessibilityPrefs.text_only_mode}
            aria-label={state === "listening" ? "Stop voice capture" : "Start voice capture"}
            title={accessibilityPrefs.text_only_mode ? "Text-only mode enabled" : "Speak via microphone"}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              state === "listening"
                ? "border-[#E06D65] bg-[#B4433C] text-white"
                : accessibilityPrefs.text_only_mode
                  ? "border-white/10 bg-[#101A16] text-[#5F6F66] cursor-not-allowed"
                  : "border-[#C5A46D]/60 bg-[#173D30] text-[#C5A46D] hover:bg-[#28664A]"
            }`}
          >
            {accessibilityPrefs.text_only_mode ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type in Tamil, Hindi, English, Kannada… (text fallback always active)"
            className="flex-1 rounded-xl border border-white/15 bg-[#101A16] px-3 py-2 text-xs text-[#E9E5D9] placeholder:text-[#78887F]"
          />

          <button
            type="submit"
            disabled={!inputText.trim() || state === "processing"}
            aria-label="Send message"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#C5A46D] px-3.5 text-xs font-semibold text-[#101A16] hover:bg-[#D5B67E] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>

        <div className="flex items-center justify-between text-[10px] text-[#A5B0A8]">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3 text-[#74C69D]" /> Server-side ElevenLabs key isolation
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-[#C5A46D]" /> Speech optional · Alt+V
          </span>
        </div>
      </div>
    </div>
  );
}
