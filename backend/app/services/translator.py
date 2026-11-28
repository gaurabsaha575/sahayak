"""Bidirectional clinical phrase & sentence translator for ASHA worker <-> Patient communication."""
import asyncio
import json
import urllib.parse
import urllib.request

try:
    import edge_tts
except ImportError:  # pragma: no cover - optional at local dev before pip install
    edge_tts = None

from app.services.i18n import SUPPORTED_LANGUAGES

# Best-in-class Microsoft Azure Neural Indian Female Voices (natural, warm, human-like)
NEURAL_FEMALE_VOICES = {
    "en": "en-IN-NeerjaNeural",
    "hi": "hi-IN-SwaraNeural",
    "kn": "kn-IN-SapnaNeural",
    "ta": "ta-IN-PallaviNeural",
    "te": "te-IN-ShrutiNeural",
}

LANGUAGE_META = {
    "en": {"name": "English", "native": "English", "locale": "en-IN"},
    "hi": {"name": "Hindi", "native": "हिन्दी", "locale": "hi-IN"},
    "kn": {"name": "Kannada", "native": "ಕನ್ನಡ", "locale": "kn-IN"},
    "ta": {"name": "Tamil", "native": "தமிழ்", "locale": "ta-IN"},
    "te": {"name": "Telugu", "native": "తెలుగు", "locale": "te-IN"},
}

# Verified multi-language clinical phrase bank (works 100% offline without external API keys).
PHRASE_BANK = [
    {
        "id": "greet",
        "role": "asha",
        "en": "Hello, I am your ASHA health worker. How are you feeling today?",
        "hi": "नमस्ते, मैं आपकी आशा स्वास्थ्य कार्यकर्ता हूँ। आज आप कैसा महसूस कर रही हैं?",
        "kn": "ನಮಸ್ಕಾರ, ನಾನು ನಿಮ್ಮ ಆಶಾ ಆರೋಗ್ಯ ಕಾರ್ಯಕರ್ತೆ. ಇಂದು ನಿಮಗೆ ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?",
        "ta": "வணக்கம், நான் உங்கள் ஆஷா சுகாதாரப் பணியாளர். இன்று நீங்கள் எப்படி உணர்கிறீர்கள்?",
        "te": "నమస్కారం, నేను మీ ఆశా ఆరోగ్య కార్యకర్తను. ఈరోజు మీకు ఎలా అనిపిస్తోంది?",
    },
    {
        "id": "bp_check",
        "role": "asha",
        "en": "I am checking your blood pressure now. Please sit calmly.",
        "hi": "मैं अभी आपका ब्लड प्रेशर जाँच रही हूँ। कृपया आराम से बैठें।",
        "kn": "ನಾನು ಈಗ ನಿಮ್ಮ ಬಿಪಿ ಪರೀಕ್ಷಿಸುತ್ತಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ಶಾಂತವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಿ.",
        "ta": "நான் இப்போது உங்கள் இரத்த அழுத்தத்தை பரிசோதிக்கிறேன். அமைதியாக உட்காருங்கள்.",
        "te": "నేను ఇప్పుడు మీ రక్తపోటును తనిఖీ చేస్తున్నాను. దయచేసి ప్రశాంతంగా కూర్చోండి.",
    },
    {
        "id": "iron_ask",
        "role": "asha",
        "en": "Have you been taking your iron tablets daily?",
        "hi": "क्या आप रोज़ आयरन की गोली ले रही हैं?",
        "kn": "ನೀವು ಪ್ರತಿದಿನ ಐರನ್ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೀರಾ?",
        "ta": "தினமும் இரும்புச்சத்து மாத்திரை சாப்பிடுகிறீர்களா?",
        "te": "మీరు రోజూ ఐరన్ మాత్రలు వేసుకుంటున్నారా?",
    },
    {
        "id": "baby_move",
        "role": "asha",
        "en": "Is the baby moving normally inside?",
        "hi": "क्या बच्चा अंदर सामान्य रूप से हिल रहा है?",
        "kn": "ಮಗು ಒಳಗೆ ಸಾಮಾನ್ಯವಾಗಿ ಚಲಿಸುತ್ತಿದೆಯೇ?",
        "ta": "குழந்தை உள்ளே சாதாரணமாக அசைகிறதா?",
        "te": "లోపల బిడ్డ సాధారణంగా కదులుతుందా?",
    },
    {
        "id": "refer_phc",
        "role": "asha",
        "en": "Your risk is high. Please come to the health centre today.",
        "hi": "खतरा ज़्यादा है। कृपया आज ही स्वास्थ्य केंद्र चलें।",
        "kn": "ಅಪಾಯ ಹೆಚ್ಚಿದೆ. ದಯವಿಟ್ಟು ಇಂದೇ ಆರೋಗ್ಯ ಕೇಂದ್ರಕ್ಕೆ ಬನ್ನಿ.",
        "ta": "ஆபத்து அதிகம். தயவுசெய்து இன்றே சுகாதார நிலையத்திற்கு வாருங்கள்.",
        "te": "ప్రమాదం ఎక్కువగా ఉంది. దయచేసి ఈరోజే ఆరోగ్య కేంద్రానికి రండి.",
    },
    {
        "id": "vaccine_remind",
        "role": "asha",
        "en": "Your baby's vaccination is due this week. Bring the MCP card.",
        "hi": "इस हफ्ते आपके बच्चे का टीका बाकी है। एमसीपी कार्ड साथ लाएँ।",
        "kn": "ಈ ವಾರ ನಿಮ್ಮ ಮಗುವಿನ ಲಸಿಕೆ ಬಾಕಿ ಇದೆ. ಎಂಸಿಪಿ ಕಾರ್ಡ್ ತನ್ನಿ.",
        "ta": "இந்த வாரம் உங்கள் குழந்தைக்கு தடுப்பூசி உள்ளது. MCP அட்டையை கொண்டு வாருங்கள்.",
        "te": "ఈ వారం మీ బిడ్డకు టీకా వేయాల్సి ఉంది. MCP కార్డు తీసుకురండి.",
    },
    {
        "id": "p_swelling",
        "role": "patient",
        "en": "My feet are swollen and I have a headache.",
        "hi": "मेरे पैरों में सूजन है और सिर में दर्द है।",
        "kn": "ನನ್ನ ಕಾಲುಗಳಲ್ಲಿ ಊತ ಇದೆ ಮತ್ತು ತಲೆನೋವು ಇದೆ.",
        "ta": "என் கால்களில் வீக்கம் உள்ளது மற்றும் தலைவலி இருக்கிறது.",
        "te": "నా కాళ్లలో వాపు ఉంది మరియు తలనొప్పిగా ఉంది.",
    },
    {
        "id": "p_iron_missed",
        "role": "patient",
        "en": "I missed my iron tablets for two weeks because of nausea.",
        "hi": "जी मिचलाने के कारण दो हफ्ते से आयरन की गोली छूट गई।",
        "kn": "ವಾಕರಿಕೆ ಕಾರಣದಿಂದ ಎರಡು ವಾರಗಳಿಂದ ಐರನ್ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳಲಿಲ್ಲ.",
        "ta": "குமட்டல் காரணமாக இரண்டு வாரங்களாக இரும்புச்சத்து மாத்திரை சாப்பிடவில்லை.",
        "te": "వికారం వల్ల రెండు వారాలుగా ఐరన్ మాత్రలు వేసుకోలేదు.",
    },
    {
        "id": "p_fever",
        "role": "patient",
        "en": "The baby has fever since yesterday night.",
        "hi": "कल रात से बच्चे को बुखार है।",
        "kn": "ನಿನ್ನೆ ರಾತ್ರಿಯಿಂದ ಮಗುವಿಗೆ ಜ್ವರ ಇದೆ.",
        "ta": "நேற்று இரவு முதல் குழந்தைக்கு காய்ச்சல் உள்ளது.",
        "te": "నిన్న రాత్రి నుండి బిడ్డకు జ్వరం ఉంది.",
    },
    {
        "id": "p_less_move",
        "role": "patient",
        "en": "The baby is moving less since morning.",
        "hi": "सुबह से बच्चा कम हिल रहा है।",
        "kn": "ಬೆಳಗಿನಿಂದ ಮಗು ಕಡಿಮೆ ಚಲಿಸುತ್ತಿದೆ.",
        "ta": "காலை முதல் குழந்தை குறைவாக அசைகிறது.",
        "te": "ఉదయం నుండి బిడ్డ తక్కువగా కదులుతోంది.",
    },
    {
        "id": "p_all_good",
        "role": "patient",
        "en": "I am feeling fine and taking my tablets daily.",
        "hi": "मैं ठीक महसूस कर रही हूँ और रोज़ गोली ले रही हूँ।",
        "kn": "ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ ಮತ್ತು ಪ್ರತಿದಿನ ಮಾತ್ರೆ ತೆಗೆದುಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ.",
        "ta": "நான் நலமாக இருக்கிறேன், தினமும் மாத்திரை சாப்பிடுகிறேன்.",
        "te": "నేను బాగానే ఉన్నాను మరియు రోజూ మాత్రలు వేసుకుంటున్నాను.",
    },
]

# Term-level dictionary for translating arbitrary mixed clinical utterances offline
TERM_MAP = [
    (("high blood pressure", "high bp", "bp high", "bp jaasti", "bp zyada", "बीपी ज्यादा", "ಬಿಪಿ ಹೆಚ್ಚು", "ಬಿಪಿ ಜಾಸ್ತಿ", "அதிக இரத்த அழுத்தம்", "అధిక రక్తపోటు"),
     {"en": "high blood pressure", "hi": "ब्लड प्रेशर ज़्यादा", "kn": "ಬಿಪಿ ಹೆಚ್ಚು", "ta": "அதிக இரத்த அழுத்தம்", "te": "అధిక రక్తపోటు"}),
    (("feet swelling", "swollen feet", "swelling", "soojan", "सूजन", "ಊತ", "வீக்கம்", "వాపు"),
     {"en": "swelling", "hi": "सूजन", "kn": "ಊತ", "ta": "வீக்கம்", "te": "వాపు"}),
    (("bleeding", "blood", "khoon", "खून", "ರಕ್ತಸ್ರಾವ", "இரத்தப்போக்கு", "రక్తస్రావం"),
     {"en": "bleeding", "hi": "खून बहना", "kn": "ರಕ್ತಸ್ರಾವ", "ta": "இரத்தப்போக்கு", "te": "రక్తస్రావం"}),
    (("baby moving less", "less movement", "reduced movement", "बच्चा कम हिल", "ಮಗು ಕಡಿಮೆ ಚಲಿಸುತ್ತಿದೆ", "குழந்தை அசைவு குறைவு", "బిడ్డ కదలిక తక్కువ"),
     {"en": "baby moving less", "hi": "बच्चा कम हिल रहा है", "kn": "ಮಗು ಕಡಿಮೆ ಚಲಿಸುತ್ತಿದೆ", "ta": "குழந்தை அசைவு குறைவு", "te": "బిడ్డ కదలిక తక్కువ"}),
    (("fever", "bukhar", "बुखार", "ಜ್ವರ", "காய்ச்சல்", "జ్వరం"),
     {"en": "fever", "hi": "बुखार", "kn": "ಜ್ವರ", "ta": "காய்ச்சல்", "te": "జ్వరం"}),
    (("headache", "sir dard", "सिरदर्द", "ತಲೆನೋವು", "தலைவலி", "తలనొప్పి"),
     {"en": "headache", "hi": "सिरदर्द", "kn": "ತಲೆನೋವು", "ta": "தலைவலி", "te": "తలనొప్పి"}),
    (("iron tablets", "iron tablet", "iron", "आयरन की गोली", "ಐರನ್ ಮಾತ್ರೆ", "இரும்புச்சத்து மாத்திரை", "ఐరన్ మాత్రలు"),
     {"en": "iron tablets", "hi": "आयरन की गोली", "kn": "ಐರನ್ ಮಾತ್ರೆ", "ta": "இரும்புச்சத்து மாத்திரை", "te": "ఐరన్ మాత్రలు"}),
    (("vaccine", "vaccination", "टीका", "ಲಸಿಕೆ", "தடுப்பூசி", "టీకా"),
     {"en": "vaccine", "hi": "टीका", "kn": "ಲಸಿಕೆ", "ta": "தடுப்பூசி", "te": "టీకా"}),
    (("health centre", "hospital", "phc", "स्वास्थ्य केंद्र", "ಆರೋಗ್ಯ ಕೇಂದ್ರ", "ಸುಖாதார நிலையம்", "ಆಸ್ಪತ್ರೆ", "ఆరోగ్య కేంద్రం"),
     {"en": "health centre", "hi": "स्वास्थ्य केंद्र", "kn": "ಆರೋಗ್ಯ ಕೇಂದ್ರ", "ta": "சுகாதார நிலையம்", "te": "ఆరోగ్య కేంద్రం"}),
    (("pregnant", "pregnancy", "गर्भवती", "ಗರ್ಭಿಣಿ", "கர்ப்பிணி", "గర్భిణి"),
     {"en": "pregnant", "hi": "गर्भवती", "kn": "ಗರ್ಭಿಣಿ", "ta": "கர்ப்பிணி", "te": "గర్భిణి"}),
    (("yes", "haan", "haudu", "हाँ", "ಹೌದು", "ஆம்", "అవును"),
     {"en": "yes", "hi": "हाँ", "kn": "ಹೌದು", "ta": "ஆம்", "te": "అవును"}),
    (("no", "nahi", "illa", "नहीं", "ಇಲ್ಲ", "இல்லை", "లేదు"),
     {"en": "no", "hi": "नहीं", "kn": "ಇಲ್ಲ", "ta": "இல்லை", "te": "లేదు"}),
    (("today", "aaj", "indhu", "आज", "ಇಂದು", "இன்று", "ఈరోజు"),
     {"en": "today", "hi": "आज", "kn": "ಇಂದು", "ta": "இன்று", "te": "ఈరోజు"}),
    (("pain", "dard", "novu", "दर्द", "ನೋವು", "வலி", "నొప్పి"),
     {"en": "pain", "hi": "दर्द", "kn": "ನೋವು", "ta": "வலி", "te": "నొప్పి"}),
    (("dizziness", "dizzy", "chakkar", "चक्कर", "ತಲೆಸುತ್ತು", "தலைச்சுற்றல்", "తలతిరగడం"),
     {"en": "dizziness", "hi": "चक्कर आना", "kn": "ತಲೆಸುತ್ತು", "ta": "தலைச்சுற்றல்", "te": "తలతిరగడం"}),
]


def _normalize(s: str) -> str:
    return " ".join((s or "").strip().lower().rstrip("?.!।,").split())


def _fuzzy_phrase_match(norm: str) -> dict | None:
    """Match a spoken utterance against PHRASE_BANK if word overlap is high (>= 65%)."""
    words = set(norm.split())
    if len(words) < 3:
        return None
    best_item = None
    best_score = 0.0
    for item in PHRASE_BANK:
        for lang_code in SUPPORTED_LANGUAGES:
            p_words = set(_normalize(item[lang_code]).split())
            if not p_words:
                continue
            overlap = len(words & p_words) / max(len(words), len(p_words))
            if overlap > best_score:
                best_score = overlap
                best_item = item
    return best_item if best_score >= 0.65 else None


def _online_translate(text: str, src: str, tgt: str) -> str | None:
    """Best-effort free translation for arbitrary spoken sentences; returns None if offline."""
    try:
        q = urllib.parse.quote(text)
        url = f"https://translate.googleapis.com/translate_a/single?client=gtx&sl={src}&tl={tgt}&dt=t&q={q}"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"
            },
        )
        with urllib.request.urlopen(req, timeout=2.5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if isinstance(data, list) and data and isinstance(data[0], list):
            translated = "".join(part[0] for part in data[0] if part and part[0])
            return translated.strip() or None
    except Exception:
        return None
    return None


def translate_text(text: str, source_lang: str, target_lang: str) -> dict:
    src = source_lang if source_lang in SUPPORTED_LANGUAGES else "en"
    tgt = target_lang if target_lang in SUPPORTED_LANGUAGES else "en"
    clean = (text or "").strip()
    if not clean:
        return {"translated": "", "source_lang": src, "target_lang": tgt, "mode": "empty"}
    if src == tgt:
        return {"translated": clean, "source_lang": src, "target_lang": tgt, "mode": "passthrough"}

    norm = _normalize(clean)

    # 1. Exact or near-exact clinical phrase bank match
    for item in PHRASE_BANK:
        for lang_code in SUPPORTED_LANGUAGES:
            if _normalize(item[lang_code]) == norm:
                return {
                    "translated": item[tgt],
                    "source_lang": src,
                    "target_lang": tgt,
                    "mode": "clinical-phrase",
                    "english_gloss": item["en"],
                }

    # 2. Fuzzy clinical phrase match (for slight variations when speaking)
    fuzzy = _fuzzy_phrase_match(norm)
    if fuzzy:
        return {
            "translated": fuzzy[tgt],
            "source_lang": src,
            "target_lang": tgt,
            "mode": "clinical-phrase",
            "english_gloss": fuzzy["en"],
        }

    # 3. Full-sentence translation when online (for arbitrary spoken mic input)
    online = _online_translate(clean, src, tgt)
    if online and _normalize(online) != norm:
        en_gloss = clean if src == "en" else (_online_translate(clean, src, "en") or clean)
        return {
            "translated": online,
            "source_lang": src,
            "target_lang": tgt,
            "mode": "live-translate",
            "english_gloss": en_gloss,
        }

    # 4. Offline clinical term-level composition
    low = clean.lower()
    matched_terms = []
    matched_en = []
    for triggers, translations in TERM_MAP:
        if any(trig in low for trig in triggers):
            val = translations[tgt]
            if val not in matched_terms:
                matched_terms.append(val)
                matched_en.append(translations["en"])

    if matched_terms:
        prefix = {
            "en": "Clinical note: ",
            "hi": "मरीज़ की बात: ",
            "kn": "ರೋಗಿಯ ಮಾಹಿತಿ: ",
            "ta": "மருத்துவ குறிப்பு: ",
            "te": "వైద్య గమనిక: ",
        }[tgt]
        return {
            "translated": prefix + ", ".join(matched_terms) + ".",
            "source_lang": src,
            "target_lang": tgt,
            "mode": "clinical-terms",
            "english_gloss": ", ".join(matched_en),
        }

    # 5. Graceful offline fallback preserving original utterance
    return {
        "translated": clean,
        "source_lang": src,
        "target_lang": tgt,
        "mode": "verbatim",
        "english_gloss": clean,
    }


def _chunk_tts_text(text: str, limit: int = 180) -> list[str]:
    """Split text into <= limit char chunks on sentence or word boundaries."""
    clean = " ".join((text or "").split())
    if not clean:
        return []
    if len(clean) <= limit:
        return [clean]
    chunks: list[str] = []
    cur = ""
    for word in clean.split(" "):
        if len(cur) + len(word) + 1 <= limit:
            cur = f"{cur} {word}".strip()
        else:
            if cur:
                chunks.append(cur)
            cur = word[:limit]
    if cur:
        chunks.append(cur)
    return chunks


def synthesize_tts(text: str, lang: str = "en") -> bytes | None:
    """Fetch natural female Indian TTS MP3 audio for en-IN, hi, kn, ta, te."""
    tl_map = {
        "en": "en-IN",
        "hi": "hi",
        "kn": "kn",
        "ta": "ta",
        "te": "te",
    }
    tl = tl_map.get(lang, "en-IN")
    chunks = _chunk_tts_text(text, 180)
    if not chunks:
        return None

    audio_parts: list[bytes] = []
    headers = {
        "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36"
    }
    for chunk in chunks:
        q = urllib.parse.quote(chunk)
        part_bytes = None
        for client in ("tw-ob", "gtx"):
            url = f"https://translate.googleapis.com/translate_tts?ie=UTF-8&client={client}&tl={tl}&q={q}"
            try:
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=4.0) as resp:
                    data = resp.read()
                if data and len(data) > 100:
                    part_bytes = data
                    break
            except Exception:
                continue
        if not part_bytes:
            return None
        audio_parts.append(part_bytes)
    return b"".join(audio_parts)


async def synthesize_tts_async(text: str, lang: str = "en") -> bytes | None:
    """
    Generate studio-quality, human-like Indian female neural speech via edge-tts
    (NeerjaNeural for en-IN, SwaraNeural for hi, SapnaNeural for kn, PallaviNeural for ta, ShrutiNeural for te).
    Falls back to Google translate_tts if edge-tts is unavailable or fails.
    """
    clean = " ".join((text or "").split())
    if not clean:
        return None

    if edge_tts is not None:
        voice = NEURAL_FEMALE_VOICES.get(lang, NEURAL_FEMALE_VOICES["en"])
        try:
            communicate = edge_tts.Communicate(
                clean,
                voice=voice,
                rate="-3%",
                pitch="+2Hz",
            )
            buf = bytearray()
            async for chunk in communicate.stream():
                if chunk.get("type") == "audio" and chunk.get("data"):
                    buf.extend(chunk["data"])
            if len(buf) > 100:
                return bytes(buf)
        except Exception:
            pass

    return await asyncio.to_thread(synthesize_tts, clean, lang)
