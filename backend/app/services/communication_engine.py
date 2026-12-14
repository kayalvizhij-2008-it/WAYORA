"""Adaptive Communication Engine: simplified plain language, regional translations, and pictograms."""

from __future__ import annotations

from typing import Any


LANGUAGE_LABELS = {
    "en": "English",
    "ta": "தமிழ் (Tamil)",
    "hi": "हिन्दी (Hindi)",
    "kn": "ಕನ್ನಡ (Kannada)",
    "te": "తెలుగు (Telugu)",
    "ml": "മലയാളം (Malayalam)",
    "mr": "मराठी (Marathi)",
    "bn": "বাংলা (Bengali)",
    "gu": "ગુજરાતી (Gujarati)",
    "es": "Español (Spanish)",
}

TEMPLATES = {
    "en": {
        "step_prefix": "Step",
        "safe_go": "Go straight along",
        "caution_go": "Proceed with care on",
        "blocked": "Barrier present — take recovery route at",
        "unknown": "Unverified segment ahead — check curb before crossing",
        "distance": "Distance",
        "rest_note": "Rest seating available here.",
        "arrival": "Arrive at accessible ground-floor service desk.",
    },
    "hi": {
        "step_prefix": "चरण",
        "safe_go": "सीधे आगे बढ़ें:",
        "caution_go": "सावधानी से चलें:",
        "blocked": "अवरोध मौजूद है — वैकल्पिक सुगम मार्ग लें:",
        "unknown": "असत्यापित भाग आगे — पार करने से पहले किनारा जाँचें",
        "distance": "दूरी",
        "rest_note": "यहाँ बैठने और विश्राम की सुविधा उपलब्ध है।",
        "arrival": "सुगम भूतल सेवा केंद्र पर पहुँचें।",
    },
    "kn": {
        "step_prefix": "ಹಂತ",
        "safe_go": "ನೇರವಾಗಿ ಮುಂದುವರಿಯಿರಿ:",
        "caution_go": "ಎಚ್ಚರಿಕೆಯಿಂದ ಸಾಗಿರಿ:",
        "blocked": "ಅಡಚಣೆ ಇದೆ — ಪರ್ಯಾಯ ಸುಗಮ ಮಾರ್ಗ ಬಳಸಿ:",
        "unknown": "ಪರಿಶೀಲಿಸದ ಮಾರ್ಗ ಮುಂದಿದೆ — ದಾಟುವ ಮೊದಲು ಗಮನಿಸಿ",
        "distance": "ದೂರ",
        "rest_note": "ಇಲ್ಲಿ ವಿಶ್ರಾಂತಿ ಆಸನ ಲಭ್ಯವಿದೆ.",
        "arrival": "ಸುಗಮ ನೆಲಮಹಡಿ ಸೇವಾ ಕೇಂದ್ರವನ್ನು ತಲುಪಿ.",
    },
    "ta": {
        "step_prefix": "படி",
        "safe_go": "நேராகச் செல்லவும்:",
        "caution_go": "கவனத்துடன் செல்லவும்:",
        "blocked": "தடை உள்ளது — மாற்று அணுகல் பாதையைப் பயன்படுத்தவும்:",
        "unknown": "சரிபார்க்கப்படாத பாதை — கடப்பதற்கு முன் சரிபார்க்கவும்",
        "distance": "தூரம்",
        "rest_note": "இங்கு ஓய்வு இருக்கை வசதி உள்ளது.",
        "arrival": "தரைத்தள அணுகல் சேவை மையத்தை அடையவும்.",
    },
    "es": {
        "step_prefix": "Paso",
        "safe_go": "Continúa recto por",
        "caution_go": "Avanza con precaución por",
        "blocked": "Barrera detectada — usa la ruta alternativa en",
        "unknown": "Tramo sin verificar adelante — revisa el bordillo antes de cruzar",
        "distance": "Distancia",
        "rest_note": "Área de descanso con asiento disponible aquí.",
        "arrival": "Llega al mostrador accesible en planta baja.",
    },
    "te": {
        "step_prefix": "దశ",
        "safe_go": "నేరుగా ముందుకు వెళ్లండి:",
        "caution_go": "జాగ్రత్తగా వెళ్లండి:",
        "blocked": "అడ్డంకి ఉంది — ప్రత్యామ్నాయ సుగమ మార్గం తీసుకోండి:",
        "unknown": "ధృవీకరించని భాగం ముందుంది — దాటే ముందు సరిచూసుకోండి",
        "distance": "దూరం",
        "rest_note": "ఇక్కడ విశ్రాంతి సీటు అందుబాటులో ఉంది.",
        "arrival": "నేల అంతస్తు యాక్సెస్ సహాయ కేంద్రానికి చేరుకోండి.",
    },
    "ml": {
        "step_prefix": "ഘട്ടം",
        "safe_go": "നേരെ മുന്നോട്ട് പോകുക:",
        "caution_go": "ശ്രദ്ധയോടെ പോകുക:",
        "blocked": "തടസ്സം ഉണ്ട് — ബദൽ സുഗമ പാത തിരഞ്ഞെടുക്കുക:",
        "unknown": "പരിശോധിക്കാത്ത ഭാഗം മുന്നിലുണ്ട് — കടക്കുന്നതിന് മുൻപ് പരിശോധിക്കുക",
        "distance": "ദൂരം",
        "rest_note": "ഇവിടെ വിശ്രമ ഇരിപ്പിടം ലഭ്യമാണ്.",
        "arrival": "താഴത്തെ നിലയിലെ ആക്സസ് സഹായ ഡെസ്കിൽ എത്തുക.",
    },
    "mr": {
        "step_prefix": "टप्पा",
        "safe_go": "सरळ पुढे चला:",
        "caution_go": "काळजीपूर्वक पुढे जा:",
        "blocked": "अडथळा आहे — पर्यायी सुलभ मार्ग वापरा:",
        "unknown": "अपरीक्षित भाग पुढे आहे — ओलांडण्यापूर्वी कडा तपासा",
        "distance": "अंतर",
        "rest_note": "येथे बसण्याची विश्रांती सोय उपलब्ध आहे.",
        "arrival": "तळमजल्यावरील सुलभ मदत केंद्रावर पोहोचा.",
    },
    "bn": {
        "step_prefix": "ধাপ",
        "safe_go": "সোজা এগিয়ে যান:",
        "caution_go": "সতর্কতার সাথে চলুন:",
        "blocked": "বাধা রয়েছে — বিকল্প সহজ পথ ব্যবহার করুন:",
        "unknown": "যাচাই না করা অংশ সামনে — পার হওয়ার আগে কিনারা পরীক্ষা করুন",
        "distance": "দূরত্ব",
        "rest_note": "এখানে বসার ও বিশ্রামের সুবিধা আছে।",
        "arrival": "নিচতলার অ্যাক্সেসিবল সহায়তা ডেস্কে পৌঁছান।",
    },
    "gu": {
        "step_prefix": "પગલું",
        "safe_go": "સીધા આગળ વધો:",
        "caution_go": "સાવચેતીથી આગળ વધો:",
        "blocked": "અવરોધ છે — વૈકલ્પિક સુગમ માર્ગ લો:",
        "unknown": "અપ્રમાણિત ભાગ આગળ છે — ઓળંગતા પહેલાં કિનારી તપાસો",
        "distance": "અંતર",
        "rest_note": "અહીં બેસવા અને આરામ કરવાની સુવિધા ઉપલબ્ધ છે.",
        "arrival": "ગ્રાઉન્ડ ફ્લોર એક્સેસિબલ હેલ્પ ડેસ્ક પર પહોંચો.",
    },
}


def build_communication_pack(route_segments: list[dict[str, Any]], language: str = "en", simplified: bool = True) -> dict[str, Any]:
    lang = language if language in TEMPLATES else "en"
    t = TEMPLATES[lang]

    steps = []
    for idx, seg in enumerate(route_segments, start=1):
        if not isinstance(seg, dict):
            continue
        compat = seg.get("compatibility", "compatible")
        try:
            dist = int(round(float(seg.get("length_m") or 0)))
        except (TypeError, ValueError):
            dist = 0
        name = str(seg.get("name") or "Pathway")

        if compat == "blocked":
            pictogram = "barrier_detour"
            text = f"{t['step_prefix']} {idx}: {t['blocked']} {name} ({dist}m)."
        elif compat == "unknown":
            pictogram = "unknown_caution"
            text = f"{t['step_prefix']} {idx}: {t['unknown']} — {name} ({dist}m)."
        elif compat == "caution":
            pictogram = "caution_ahead"
            text = f"{t['step_prefix']} {idx}: {t['caution_go']} {name} ({dist}m)."
        else:
            pictogram = "step_free_forward"
            text = f"{t['step_prefix']} {idx}: {t['safe_go']} {name} ({dist}m)."

        if not simplified and seg.get("instruction"):
            text = f"{text} {seg['instruction']}"

        steps.append(
            {
                "step": idx,
                "pictogram": pictogram,
                "text": text,
                "distance_m": dist,
                "compatibility": compat,
            }
        )

    steps.append(
        {
            "step": len(steps) + 1,
            "pictogram": "accessible_destination",
            "text": t["arrival"],
            "distance_m": 0,
            "compatibility": "compatible",
        }
    )

    return {
        "language": lang,
        "language_label": LANGUAGE_LABELS[lang],
        "simplified": simplified,
        "steps": steps,
        "tts_script": " ".join(s["text"] for s in steps),
    }
