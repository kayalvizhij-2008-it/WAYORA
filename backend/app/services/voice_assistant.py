"""ElevenLabs Multilingual Voice Assistant & WAYORA Context-Aware Response Engine.

Key invariants:
1. API keys stay strictly server-side; missing ELEVENLABS_API_KEY degrades honestly
   with browser Web Speech / text mode without fabricating cloud audio.
2. Language Parity: Tamil -> Tamil, Hindi -> Hindi, English -> English, Kannada -> Kannada, etc.
3. Audio uploads require explicit recording_consent=True and are never written/retained to disk.
"""

from __future__ import annotations

import base64
import re
from typing import Any, Optional

import httpx

from ..config import settings
from ..database import (
    get_voice_session,
    list_barriers,
    list_edges,
    list_nodes,
    list_profiles,
    save_voice_session,
)
from ..models import AccessibilityDNA
from .graph_engine import compute_routes
from .india_geo import get_india_state_detail

SUPPORTED_LANGUAGES: dict[str, dict[str, str]] = {
    "en": {"label": "English", "native": "English", "bcp47": "en-IN", "iso639_3": "eng"},
    "ta": {"label": "Tamil", "native": "தமிழ்", "bcp47": "ta-IN", "iso639_3": "tam"},
    "hi": {"label": "Hindi", "native": "हिन्दी", "bcp47": "hi-IN", "iso639_3": "hin"},
    "kn": {"label": "Kannada", "native": "ಕನ್ನಡ", "bcp47": "kn-IN", "iso639_3": "kan"},
    "te": {"label": "Telugu", "native": "తెలుగు", "bcp47": "te-IN", "iso639_3": "tel"},
    "ml": {"label": "Malayalam", "native": "മലയാളം", "bcp47": "ml-IN", "iso639_3": "mal"},
    "mr": {"label": "Marathi", "native": "मराठी", "bcp47": "mr-IN", "iso639_3": "mar"},
    "bn": {"label": "Bengali", "native": "বাংলা", "bcp47": "bn-IN", "iso639_3": "ben"},
    "gu": {"label": "Gujarati", "native": "ગુજરાતી", "bcp47": "gu-IN", "iso639_3": "guj"},
    "es": {"label": "Spanish", "native": "Español", "bcp47": "es-ES", "iso639_3": "spa"},
}

ISO3_TO_ISO1 = {v["iso639_3"]: k for k, v in SUPPORTED_LANGUAGES.items()}

FALLBACK_VOICES = [
    {"voice_id": "JBFqnCBsd6RMkjVDRZzb", "name": "George (Multilingual Warm)", "category": "premade", "languages": ["en", "ta", "hi", "kn", "te", "ml", "mr", "bn", "gu", "es"]},
    {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah (Clear Articulated)", "category": "premade", "languages": ["en", "hi", "ta", "es"]},
    {"voice_id": "onwK4e9ZLuTAKqWW03F9", "name": "Daniel (Calm Guided)", "category": "premade", "languages": ["en", "hi", "kn", "te", "ta"]},
    {"voice_id": "pFZP5JQG7iQjIQuC4Bku", "name": "Lily (Descriptive Narrative)", "category": "premade", "languages": ["en", "ml", "bn", "mr", "gu"]},
]

# Pre-compiled script detectors for deterministic language routing
SCRIPT_CHECKS: list[tuple[str, re.Pattern[str]]] = [
    ("ta", re.compile(r"[\u0B80-\u0BFF]")),
    ("kn", re.compile(r"[\u0C80-\u0CFF]")),
    ("te", re.compile(r"[\u0C00-\u0C7F]")),
    ("ml", re.compile(r"[\u0D00-\u0D7F]")),
    ("bn", re.compile(r"[\u0980-\u09FF]")),
    ("gu", re.compile(r"[\u0A80-\u0AFF]")),
]

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
MARATHI_HINTS = ("आहे", "आहेत", "कुठे", "माझ्या", "तुम्ही", "मदत", "कसे", "रस्ता", "दाखवा")

ROMANIZED_HINTS: dict[str, tuple[str, ...]] = {
    "ta": ("vanakkam", "tamizh", "tamil", "vazhi", "epdi", "engae", "nandri", "paathai", "thadai"),
    "hi": ("namaste", "hindi", "rasta", "kahan", "dhanyawad", "sahayata", "madad", "kaise", "dikhao"),
    "kn": ("namaskara", "kannada", "daari", "yelli", "bengaluru", "dhanyavada"),
    "te": ("namaskaram", "telugu", "ekkada", "dari", "dhanyavadalu"),
    "ml": ("namaskaram", "malayalam", "evide", "vazhiy", "nanni"),
    "mr": ("namaskar", "marathi", "kuthe", "madat", "rasta"),
    "bn": ("nomoshkar", "bengali", "kothay", "dhonnobad", "rasta"),
    "gu": ("kem cho", "gujarati", "kya", "rasto", "aabhar"),
    "es": ("hola", "gracias", "ruta", "accesible", "barrera", "espanol"),
}

GREETING_TEMPLATES: dict[str, dict[str, str]] = {
    "en": {
        "greeting": "Welcome to WAYORA Spatial Intelligence.",
        "route_summary": "Recommended path: {route_title} ({distance}m, {minutes} min, confidence {conf}%, {steps} steps).",
        "barrier_info": "Active barriers reported in {place}: {count}. {top_barrier}",
        "no_barriers": "No active obstructions currently reported in {place}.",
        "reverse_hint": "Reverse Recovery ({fix_summary}).",
        "india_state": "{state_name} ({admin_type}) has {districts} districts, {hubs} accessibility hubs, and {barriers} open barrier report(s).",
        "unknown_warning": "Note: unmapped OpenStreetMap segments remain marked UNKNOWN.",
        "help": "Ask me in any language about step-free routes, active barriers, Indian states, or Reverse Accessibility recovery.",
    },
    "ta": {
        "greeting": "வணக்கம்! WAYORA அணுகல் வழிசெலுத்தல் உதவியாளருக்கு வரவேற்கிறோம்.",
        "route_summary": "பரிந்துரைக்கப்படும் பாதை: {route_title} ({distance} மீ, {minutes} நிமிடம், நம்பகத்தன்மை {conf}%, படிகள் {steps}).",
        "barrier_info": "{place} பகுதியில் {count} செயலில் உள்ள தடை(கள்) பதிவாகியுள்ளன. {top_barrier}",
        "no_barriers": "{place} பகுதியில் தற்போது செயலில் உள்ள தடைகள் இல்லை.",
        "reverse_hint": "மாற்று அணுகல் தீர்வு: {fix_summary}.",
        "india_state": "{state_name} ({admin_type}) பகுதியில் {districts} மாவட்டங்கள், {hubs} அணுகல் மையங்கள் மற்றும் {barriers} செயலில் உள்ள தடை(கள்) உள்ளன.",
        "unknown_warning": "குறிப்பு: சரிபார்க்கப்படாத பாதைகள் UNKNOWN எனக் குறிக்கப்பட்டுள்ளன.",
        "help": "தமிழ், ஆங்கிலம் அல்லது எந்த இந்திய மொழியிலும் சக்கர நாற்காலி பாதைகள், தடைகள், மாநில விவரங்கள் குறித்து கேட்கலாம்.",
    },
    "hi": {
        "greeting": "नमस्ते! WAYORA सुगम यात्रा सहायक में आपका स्वागत है।",
        "route_summary": "सुझाया गया मार्ग: {route_title} ({distance} मी, {minutes} मिनट, विश्वास स्तर {conf}%, सीढ़ियाँ {steps})।",
        "barrier_info": "{place} में {count} सक्रिय अवरोध दर्ज हैं। {top_barrier}",
        "no_barriers": "{place} में अभी कोई सक्रिय अवरोध दर्ज नहीं है।",
        "reverse_hint": "वैकल्पिक सुगम समाधान: {fix_summary}।",
        "india_state": "{state_name} ({admin_type}) में {districts} जिले, {hubs} सुगम केंद्र और {barriers} सक्रिय अवरोध हैं।",
        "unknown_warning": "ध्यान दें: असत्यापित OpenStreetMap मार्ग UNKNOWN के रूप में चिह्नित हैं।",
        "help": "आप मुझसे हिंदी, तमिल, अंग्रेज़ी या अन्य भाषाओं में सुगम मार्ग, अवरोध, और भारतीय राज्यों की जानकारी पूछ सकते हैं।",
    },
    "kn": {
        "greeting": "ನಮಸ್ಕಾರ! WAYORA ಪ್ರವೇಶಿಸಬಹುದಾದ ಪ್ರಯಾಣ ಸಹಾಯಕಕ್ಕೆ ಸ್ವಾಗತ.",
        "route_summary": "ಶಿಫಾರಸು ಮಾರ್ಗ: {route_title} ({distance} ಮೀ, {minutes} ನಿಮಿಷ, ವಿಶ್ವಾಸ {conf}%, ಮೆಟ್ಟಿಲುಗಳು {steps}).",
        "barrier_info": "{place} ನಲ್ಲಿ {count} ಸಕ್ರಿಯ ಅಡಚಣೆ(ಗಳು) ವರದಿಯಾಗಿವೆ. {top_barrier}",
        "no_barriers": "{place} ನಲ್ಲಿ ಪ್ರಸ್ತುತ ಯಾವುದೇ ಸಕ್ರಿಯ ಅಡಚಣೆಗಳಿಲ್ಲ.",
        "reverse_hint": "ಪರ್ಯಾಯ ಪರಿಹಾರ: {fix_summary}.",
        "india_state": "{state_name} ರಾಜ್ಯದಲ್ಲಿ {districts} ಜಿಲ್ಲೆಗಳು, {hubs} ಪ್ರವೇಶ ಕೇಂದ್ರಗಳು ಮತ್ತು {barriers} ಅಡಚಣೆಗಳಿವೆ.",
        "unknown_warning": "ಸೂಚನೆ: ಪರಿಶೀಲಿಸದ ಮಾರ್ಗಗಳನ್ನು UNKNOWN ಎಂದು ಗುರುತಿಸಲಾಗಿದೆ.",
        "help": "ಮಾರ್ಗಗಳು, ಅಡಚಣೆಗಳು ಅಥವಾ ಭಾರತದ ರಾಜ್ಯಗಳ ಬಗ್ಗೆ ಕನ್ನಡದಲ್ಲಿ ಕೇಳಿ.",
    },
    "te": {
        "greeting": "నమస్కారం! WAYORA యాక్సెసిబిలిటీ ప్రయాణ సహాయకునికి స్వాగతం.",
        "route_summary": "సిఫార్సు మార్గం: {route_title} ({distance} మీ, {minutes} నిమిషాలు, నమ్మకం {conf}%, మెట్లు {steps}).",
        "barrier_info": "{place} లో {count} యాక్టివ్ అడ్డంకి(లు) నమోదయ్యాయి. {top_barrier}",
        "no_barriers": "{place} లో ప్రస్తుతం యాక్టివ్ అడ్డంకులు లేవు.",
        "reverse_hint": "ప్రత్యామ్నాయ మార్గం: {fix_summary}.",
        "india_state": "{state_name} లో {districts} జిల్లాలు, {hubs} యాక్సెస్ కేంద్రాలు మరియు {barriers} అడ్డంకులు ఉన్నాయి.",
        "unknown_warning": "గమనిక: ధృవీకరించని మార్గాలు UNKNOWN గా గుర్తించబడ్డాయి.",
        "help": "దయచేసి తెలుగు, తమిళం, హిందీ లేదా ఆంగ్లంలో మార్గాలు మరియు అడ్డంకుల గురించి అడగండి.",
    },
    "ml": {
        "greeting": "നമസ്കാരം! WAYORA സുഗമ യാത്രാ സഹായിയിലേക്ക് സ്വാഗതം.",
        "route_summary": "ശുപാർശ ചെയ്ത പാത: {route_title} ({distance} മീ, {minutes} മിനിറ്റ്, വിശ്വാസ്യത {conf}%, പടികൾ {steps}).",
        "barrier_info": "{place} മേഖലയിൽ {count} തടസ്സം(ങ്ങൾ) റിപ്പോർട്ട് ചെയ്തിട്ടുണ്ട്. {top_barrier}",
        "no_barriers": "{place} മേഖലയിൽ നിലവിൽ തടസ്സങ്ങളൊന്നുമില്ല.",
        "reverse_hint": "ബദൽ മാർഗ്ഗം: {fix_summary}.",
        "india_state": "{state_name} പ്രദേശത്ത് {districts} ജില്ലകളും {hubs} ആക്സസ് ഹബ്ബുകളും {barriers} തടസ്സങ്ങളുമുണ്ട്.",
        "unknown_warning": "കുറിപ്പ്: പരിശോധിക്കാത്ത പാതകൾ UNKNOWN ആയി അടയാളപ്പെടുത്തിയിരിക്കുന്നു.",
        "help": "മലയാളത്തിൽ വഴികളെക്കുറിച്ചും തടസ്സങ്ങളെക്കുറിച്ചും ചോദിക്കാം.",
    },
    "mr": {
        "greeting": "नमस्कार! WAYORA सुलभ प्रवास सहाय्यकामध्ये आपले स्वागत आहे.",
        "route_summary": "शिफारस केलेला मार्ग: {route_title} ({distance} मी, {minutes} मिनिटे, विश्वासार्हता {conf}%, पायऱ्या {steps}).",
        "barrier_info": "{place} येथे {count} सक्रिय अडथळे नोंदवले आहेत. {top_barrier}",
        "no_barriers": "{place} येथे सध्या कोणतेही सक्रिय अडथळे नाहीत.",
        "reverse_hint": "पर्यायी सुलभ उपाय: {fix_summary}.",
        "india_state": "{state_name} मध्ये {districts} जिल्हे, {hubs} सुलभ केंद्रे आणि {barriers} अडथळे आहेत.",
        "unknown_warning": "टीप: अपुरी माहिती असलेले मार्ग UNKNOWN म्हणून दर्शवले आहेत.",
        "help": "तुम्ही मराठीत मार्ग, अडथळे किंवा भारतीय राज्यांबद्दल विचारू शकता.",
    },
    "bn": {
        "greeting": "নমস্কার! WAYORA অ্যাক্সেসিবিলিটি যাত্রা সহায়ক প্ল্যাটফর্মে স্বাগতম।",
        "route_summary": "প্রস্তাবিত পথ: {route_title} ({distance} মি, {minutes} মিনিট, আস্থা {conf}%, সিঁড়ি {steps})।",
        "barrier_info": "{place} এলাকায় {count}টি সক্রিয় বাধা নথিভুক্ত হয়েছে। {top_barrier}",
        "no_barriers": "{place} এলাকায় বর্তমানে কোনো সক্রিয় বাধা নেই।",
        "reverse_hint": "বিকল্প সমাধান: {fix_summary}।",
        "india_state": "{state_name} অঞ্চলে {districts}টি জেলা, {hubs}টি অ্যাক্সেস হাব এবং {barriers}টি বাধা রয়েছে।",
        "unknown_warning": "নোট: যাচাই না করা অংশগুলি UNKNOWN হিসেবে চিহ্নিত।",
        "help": "বাংলায় পথ, বাধা বা ভারতের রাজ্যের তথ্য জানতে প্রশ্ন করুন।",
    },
    "gu": {
        "greeting": "નમસ્તે! WAYORA સુગમ મુસાફરી સહાયકમાં આપનું સ્વાગત છે.",
        "route_summary": "ભલામણ કરેલ માર્ગ: {route_title} ({distance} મી, {minutes} મિનિટ, વિશ્વાસ {conf}%, પગથિયાં {steps}).",
        "barrier_info": "{place} માં {count} સક્રિય અવરોધ(ો) નોંધાયા છે. {top_barrier}",
        "no_barriers": "{place} માં હાલમાં કોઈ સক্রિય અવરોધ નથી.",
        "reverse_hint": "વૈકલ્પিক સુગમ ઉકેલ: {fix_summary}.",
        "india_state": "{state_name} માં {districts} જિલ્લાઓ, {hubs} એક્સેસ હબ અને {barriers} અવરોધો છે.",
        "unknown_warning": "નોંધ: અપ્રમાણિત માર્ગો UNKNOWN તરીકે દર્શાવેલ છે.",
        "help": "ગુજરાતીમાં માર્ગો, અવરોધો અથવા ભારતના રાજ્યો વિશે પૂછો.",
    },
    "es": {
        "greeting": "¡Hola! Bienvenido al asistente accesible de WAYORA.",
        "route_summary": "Ruta recomendada: {route_title} ({distance} m, {minutes} min, confianza {conf}%, {steps} escalones).",
        "barrier_info": "Se registraron {count} barrera(s) activa(s) en {place}. {top_barrier}",
        "no_barriers": "No hay barreras activas en {place}.",
        "reverse_hint": "Recuperación alternativa: {fix_summary}.",
        "india_state": "{state_name} cuenta con {districts} distritos, {hubs} centros accesibles y {barriers} barreras.",
        "unknown_warning": "Nota: los tramos sin verificar figuran como UNKNOWN.",
        "help": "Pregúntame sobre rutas sin escalones, barreras activas o estados de India.",
    },
}


def detect_language(text: str, fallback_lang: str = "en") -> str:
    """Detect user's language via script analysis, code-switch keywords, and explicit switches."""
    clean = (text or "").strip()
    if not clean:
        return fallback_lang if fallback_lang in SUPPORTED_LANGUAGES else "en"

    # Script check first (highest precision)
    for lang, pattern in SCRIPT_CHECKS:
        if pattern.search(clean):
            return lang

    if DEVANAGARI_RE.search(clean):
        for w in MARATHI_HINTS:
            if w in clean:
                return "mr"
        return "hi"

    lower = clean.lower()
    # Explicit switch instructions in English/romanized text
    if re.search(r"\b(in tamil|tamizh|tamil la|speak tamil)\b", lower):
        return "ta"
    if re.search(r"\b(in hindi|hindi mein|speak hindi)\b", lower):
        return "hi"
    if re.search(r"\b(in kannada|kannadadalli|speak kannada)\b", lower):
        return "kn"
    if re.search(r"\b(in telugu|telugulo|speak telugu)\b", lower):
        return "te"
    if re.search(r"\b(in malayalam|malayalathil|speak malayalam)\b", lower):
        return "ml"
    if re.search(r"\b(in marathi|marathit|speak marathi)\b", lower):
        return "mr"
    if re.search(r"\b(in bengali|bangla|speak bengali)\b", lower):
        return "bn"
    if re.search(r"\b(in gujarati|speak gujarati)\b", lower):
        return "gu"
    if re.search(r"\b(in spanish|en espanol|speak spanish)\b", lower):
        return "es"
    if re.search(r"\b(in english|speak english)\b", lower):
        return "en"

    # Code-switched transliterated tokens
    words = set(re.findall(r"[a-zA-Z]+", lower))
    for lang, hints in ROMANIZED_HINTS.items():
        if words.intersection(hints):
            return lang

    # If text contains ASCII words, preserve previous non-English session if very short ack, else English
    if len(words) <= 2 and lower in {"ok", "yes", "no", "hmm", "next", "more", "1", "2"}:
        return fallback_lang if fallback_lang in SUPPORTED_LANGUAGES else "en"
    return "en"


def normalize_lang_code(code: Optional[str], fallback: str = "en") -> str:
    if not code or code == "auto":
        return fallback
    c = code.strip().lower()
    if c in SUPPORTED_LANGUAGES:
        return c
    if c in ISO3_TO_ISO1:
        return ISO3_TO_ISO1[c]
    short = c.split("-")[0]
    return short if short in SUPPORTED_LANGUAGES else fallback


async def list_elevenlabs_voices() -> dict[str, Any]:
    """Return live ElevenLabs voices when ELEVENLABS_API_KEY is configured, else preset list."""
    configured = bool(settings.elevenlabs_api_key.strip())
    if not configured:
        return {
            "elevenlabs_configured": False,
            "model_tts": settings.elevenlabs_tts_model,
            "model_stt": settings.elevenlabs_stt_model,
            "default_voice_id": settings.elevenlabs_default_voice_id,
            "voices": FALLBACK_VOICES,
            "notice": "ELEVENLABS_API_KEY is not set on server. Configure .env to enable neural ElevenLabs voices & Scribe STT.",
        }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{settings.elevenlabs_base_url.rstrip('/')}/voices",
                headers={"xi-api-key": settings.elevenlabs_api_key.strip()},
            )
            resp.raise_for_status()
            payload = resp.json()
            voices = [
                {
                    "voice_id": v.get("voice_id"),
                    "name": v.get("name"),
                    "category": v.get("category", "elevenlabs"),
                    "labels": v.get("labels", {}),
                }
                for v in (payload.get("voices") or [])[:25]
            ]
            return {
                "elevenlabs_configured": True,
                "model_tts": settings.elevenlabs_tts_model,
                "model_stt": settings.elevenlabs_stt_model,
                "default_voice_id": settings.elevenlabs_default_voice_id,
                "voices": voices or FALLBACK_VOICES,
            }
    except Exception as exc:
        return {
            "elevenlabs_configured": True,
            "model_tts": settings.elevenlabs_tts_model,
            "model_stt": settings.elevenlabs_stt_model,
            "default_voice_id": settings.elevenlabs_default_voice_id,
            "voices": FALLBACK_VOICES,
            "warning": f"ElevenLabs voices query failed ({exc.__class__.__name__}); using fallback voice IDs.",
        }


async def transcribe_audio_elevenlabs(
    audio_bytes: bytes,
    filename: str,
    content_type: str,
    language_hint: str = "auto",
) -> dict[str, Any]:
    """Transcribe audio ephemerally via ElevenLabs Scribe STT without writing files to disk."""
    if not settings.elevenlabs_api_key.strip():
        return {
            "elevenlabs_configured": False,
            "text": "",
            "detected_language": normalize_lang_code(language_hint, "en"),
            "detail": "ELEVENLABS_API_KEY missing on server; browser microphone transcript or text fallback required.",
        }

    data: dict[str, str] = {"model_id": settings.elevenlabs_stt_model}
    norm = normalize_lang_code(language_hint, "")
    if language_hint != "auto" and norm in SUPPORTED_LANGUAGES:
        data["language_code"] = SUPPORTED_LANGUAGES[norm]["iso639_3"]

    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            f"{settings.elevenlabs_base_url.rstrip('/')}/speech-to-text",
            headers={"xi-api-key": settings.elevenlabs_api_key.strip()},
            files={"file": (filename or "voice.webm", audio_bytes, content_type or "audio/webm")},
            data=data,
        )
        resp.raise_for_status()
        body = resp.json()
        detected = normalize_lang_code(body.get("language_code"), fallback=norm or "en")
        return {
            "elevenlabs_configured": True,
            "text": str(body.get("text") or "").strip(),
            "detected_language": detected,
            "language_probability": body.get("language_probability"),
            "provider": "elevenlabs_scribe",
        }


async def synthesize_speech_elevenlabs(
    text: str,
    voice_id: Optional[str] = None,
    model_id: Optional[str] = None,
    language: str = "en",
) -> dict[str, Any]:
    """Synthesize multilingual audio via ElevenLabs TTS API; returns base64 MP3 or honest fallback metadata."""
    clean_text = text.strip()
    if not clean_text:
        return {"elevenlabs_configured": bool(settings.elevenlabs_api_key.strip()), "audio_base64": None}

    api_key = settings.elevenlabs_api_key.strip()
    chosen_voice = voice_id or settings.elevenlabs_default_voice_id
    chosen_model = model_id or settings.elevenlabs_tts_model

    if not api_key:
        return {
            "elevenlabs_configured": False,
            "mode": "browser_speech_fallback",
            "voice_id": chosen_voice,
            "model_id": chosen_model,
            "language": language,
            "bcp47": SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["en"])["bcp47"],
            "audio_base64": None,
        }

    url = f"{settings.elevenlabs_base_url.rstrip('/')}/text-to-speech/{chosen_voice}"
    payload: dict[str, Any] = {
        "text": clean_text,
        "model_id": chosen_model,
        "output_format": "mp3_44100_128",
        "voice_settings": {"stability": 0.52, "similarity_boost": 0.78},
    }

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(
                url,
                headers={
                    "xi-api-key": api_key,
                    "Accept": "audio/mpeg",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            resp.raise_for_status()
            b64 = base64.b64encode(resp.content).decode("ascii")
            return {
                "elevenlabs_configured": True,
                "mode": "elevenlabs_tts",
                "voice_id": chosen_voice,
                "model_id": chosen_model,
                "language": language,
                "bcp47": SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["en"])["bcp47"],
                "content_type": "audio/mpeg",
                "audio_base64": b64,
            }
    except Exception as exc:
        return {
            "elevenlabs_configured": True,
            "mode": "browser_speech_fallback",
            "error": f"ElevenLabs TTS call failed ({exc.__class__.__name__}); falling back to browser TTS.",
            "bcp47": SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["en"])["bcp47"],
            "audio_base64": None,
        }


async def _gather_live_context(context: dict[str, Any]) -> dict[str, Any]:
    corridor = str(context.get("corridor") or "bengaluru-central")
    profile_id = str(context.get("profile_id") or "dna-wheelchair")
    state_code = context.get("state_code")
    page = str(context.get("page") or "/workspace")

    profiles = list_profiles()
    profile_dict = next((p for p in profiles if p["id"] == profile_id), profiles[0] if profiles else {})
    profile_obj = AccessibilityDNA(**profile_dict) if profile_dict else AccessibilityDNA()

    nodes = list_nodes(corridor)
    edges = list_edges(corridor)
    barriers = list_barriers(corridor, include_resolved=False)

    route_summary = None
    reverse_summary = None
    if nodes and edges:
        try:
            routes, rev, _, _, active_b = compute_routes(
                corridor=corridor,
                origin_id=context.get("origin_id"),
                destination_id=context.get("destination_id"),
                nodes=nodes,
                edges=edges,
                barriers=barriers,
                profile=profile_obj,
                reference_profiles=[AccessibilityDNA(**p) for p in profiles],
            )
            rec = next((r for r in routes if r.is_recommended), routes[0] if routes else None)
            if rec:
                route_summary = {
                    "title": rec.title,
                    "distance_m": int(round(rec.total_distance_m)),
                    "minutes": rec.estimated_minutes,
                    "confidence_pct": int(round(rec.metrics.journey_completion_confidence_pct)),
                    "steps": rec.metrics.steps_count,
                    "unknown_pct": int(round(rec.metrics.unknown_infrastructure_pct)),
                }
            reverse_summary = {
                "journey_possible": rev.journey_possible,
                "minimum_fix_summary": rev.minimum_fix_summary,
                "recovery_titles": [o.title for o in rev.recovery_options[:3]],
            }
            barriers = active_b
        except Exception:
            pass

    state_detail = None
    if state_code:
        state_detail = await get_india_state_detail(str(state_code), fetch_live_osm=False)

    return {
        "page": page,
        "corridor": corridor,
        "profile_name": profile_obj.persona_label,
        "route": route_summary,
        "reverse": reverse_summary,
        "barriers": barriers,
        "state": state_detail,
    }


def _build_deterministic_multilingual_reply(
    lang: str,
    user_msg: str,
    ctx: dict[str, Any],
) -> tuple[str, list[dict[str, str]]]:
    """Generate a factual, same-language response grounded directly in live WAYORA context."""
    tpl = GREETING_TEMPLATES.get(lang, GREETING_TEMPLATES["en"])
    lower = user_msg.lower()
    actions: list[dict[str, str]] = []

    is_greeting = any(
        w in lower or w in user_msg
        for w in ("hello", "hi", "vanakkam", "வணக்கம்", "namaste", "नमस्ते", "namaskara", "ನಮಸ್ಕಾರ", "ನಮಸ್ಕಾರ", "hola", "நமஸ்காரம்")
    )
    wants_barrier = any(
        w in lower or w in user_msg
        for w in ("barrier", "obstacle", "broken", "lift", "elevator", "தடை", "लिफ्ट", "अवरोध", "ಅಡಚಣೆ", "అడ్డంకి", "barrera")
    )
    wants_reverse = any(
        w in lower or w in user_msg
        for w in ("reverse", "recovery", "alternative", "help", "assistance", "மாற்று", "உதவி", "वैकल्पिक", "सहायता", "ಪರ್ಯಾಯ", "सहाय")
    )
    wants_state = ctx.get("state") is not None and any(
        w in lower or w in user_msg
        for w in ("state", "india", "district", "மாநிலம்", "மாவட்டம்", "राज्य", "जिला", "ರಾಜ್ಯ", "జిల్లా", ctx["state"]["name"].lower())
    )

    parts: list[str] = []
    if is_greeting:
        parts.append(tpl["greeting"])

    if wants_state and ctx.get("state"):
        st = ctx["state"]
        parts.append(
            tpl["india_state"].format(
                state_name=st["name"],
                admin_type=st["admin_type"],
                districts=st["district_count"],
                hubs=len(st.get("hubs") or []),
                barriers=len([b for b in (st.get("barriers") or []) if b.get("resolution_status") not in ("resolved", "expired")]),
            )
        )
        actions.append({"label": f"Inspect {st['name']}", "route": "/workspace"})

    if wants_barrier:
        b_list = ctx.get("barriers") or []
        place = ctx["corridor"].replace("-", " ").title()
        if b_list:
            top = b_list[0]["title"]
            parts.append(tpl["barrier_info"].format(place=place, count=len(b_list), top_barrier=top))
        else:
            parts.append(tpl["no_barriers"].format(place=place))
        actions.append({"label": "Report or Verify Barriers", "route": "/report"})

    if wants_reverse and ctx.get("reverse"):
        rev = ctx["reverse"]
        parts.append(tpl["reverse_hint"].format(fix_summary=rev["minimum_fix_summary"]))
        actions.append({"label": "Open Reverse Accessibility", "route": "/reverse"})

    if not parts or any(w in lower or w in user_msg for w in ("route", "path", "way", "walk", "wheelchair", "பாதை", "வழி", "मार्ग", "रास्ता", "ಮಾರ್ಗ", "దారి", "ruta")):
        rt = ctx.get("route")
        if rt:
            parts.append(
                tpl["route_summary"].format(
                    route_title=rt["title"],
                    distance=rt["distance_m"],
                    minutes=rt["minutes"],
                    conf=rt["confidence_pct"],
                    steps=rt["steps"],
                )
            )
            if rt["unknown_pct"] > 0:
                parts.append(tpl["unknown_warning"])
            actions.append({"label": "Compare Routes", "route": "/compare"})

    if not parts:
        parts.append(tpl["help"])

    if not actions:
        actions.append({"label": "Journey Workspace", "route": "/workspace"})
        actions.append({"label": "Accessibility Center", "route": "/accessibility"})

    return " ".join(parts), actions


async def _optional_llm_rephrase(
    lang: str,
    user_msg: str,
    deterministic_facts: str,
    ctx: dict[str, Any],
) -> Optional[str]:
    """Only runs when OPENAI_API_KEY is configured server-side; strictly bound to same language & facts."""
    if not settings.openai_api_key.strip():
        return None
    lang_info = SUPPORTED_LANGUAGES.get(lang, SUPPORTED_LANGUAGES["en"])
    prompt = (
        f"You are WAYORA's multilingual accessibility voice assistant. "
        f"CRITICAL RULE: Respond EXCLUSIVELY in {lang_info['label']} ({lang_info['native']}). "
        f"Do NOT translate away from the user's language unless they explicitly asked to switch. "
        f"Use ONLY these verified backend facts (never invent elevator status or unknown metrics):\n"
        f"{deterministic_facts}\n"
        f"Context corridor: {ctx.get('corridor')}, profile: {ctx.get('profile_name')}, page: {ctx.get('page')}."
    )
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.openai_api_key.strip()}"},
                json={
                    "model": "gpt-4o-mini",
                    "temperature": 0.3,
                    "max_tokens": 220,
                    "messages": [
                        {"role": "system", "content": prompt},
                        {"role": "user", "content": user_msg},
                    ],
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = (data.get("choices") or [{}])[0].get("message", {}).get("content", "").strip()
            return text or None
    except Exception:
        return None


async def handle_voice_chat(
    session_id: str,
    message: str,
    preferred_language: str = "auto",
    voice_id: Optional[str] = None,
    speak_response: bool = False,
    recording_consent: bool = False,
    store_history: bool = True,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    session = get_voice_session(session_id)
    prev_lang = session.get("detected_language") or "en"

    if preferred_language and preferred_language != "auto":
        target_lang = normalize_lang_code(preferred_language, prev_lang)
        detected_lang = detect_language(message, fallback_lang=target_lang)
    else:
        detected_lang = detect_language(message, fallback_lang=prev_lang)
        target_lang = detected_lang

    ctx = await _gather_live_context(context or {})
    reply_text, suggested_actions = _build_deterministic_multilingual_reply(target_lang, message, ctx)

    llm_reply = await _optional_llm_rephrase(target_lang, message, reply_text, ctx)
    final_reply = llm_reply or reply_text

    turns = list(session.get("turns") or [])
    turns.append({"role": "user", "text": message, "language": target_lang})
    turns.append({"role": "assistant", "text": final_reply, "language": target_lang})

    save_voice_session(
        session_id=session_id,
        preferred_language=preferred_language or "auto",
        detected_language=target_lang,
        recording_consent=recording_consent or bool(session.get("recording_consent")),
        store_history=store_history,
        turns=turns,
    )

    tts_result = None
    if speak_response:
        tts_result = await synthesize_speech_elevenlabs(
            final_reply,
            voice_id=voice_id,
            language=target_lang,
        )

    lang_info = SUPPORTED_LANGUAGES.get(target_lang, SUPPORTED_LANGUAGES["en"])
    return {
        "session_id": session_id,
        "reply": final_reply,
        "language": target_lang,
        "language_label": f"{lang_info['native']} ({lang_info['label']})",
        "bcp47": lang_info["bcp47"],
        "detected_language": detected_lang,
        "suggested_actions": suggested_actions,
        "context_used": {
            "corridor": ctx["corridor"],
            "page": ctx["page"],
            "state": ctx["state"]["name"] if ctx.get("state") else None,
            "barriers_count": len(ctx.get("barriers") or []),
        },
        "tts": tts_result,
        "elevenlabs_configured": bool(settings.elevenlabs_api_key.strip()),
        "history_stored": store_history,
    }
