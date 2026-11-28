"""Multilingual translation layer supporting English, Hindi, Kannada, Tamil, and Telugu."""

SUPPORTED_LANGUAGES = ("en", "hi", "kn", "ta", "te")

LABELS = {
    "high_bp": {
        "en": "high BP",
        "hi": "ब्लड प्रेशर ज़्यादा",
        "kn": "ಬಿಪಿ ಹೆಚ್ಚು",
        "ta": "அதிக இரத்த அழுத்தம்",
        "te": "అధిక రక్తపోటు",
    },
    "swelling": {
        "en": "swelling",
        "hi": "सूजन",
        "kn": "ಊತ",
        "ta": "வீக்கம்",
        "te": "వాపు",
    },
    "bleeding": {
        "en": "bleeding",
        "hi": "खून बहना",
        "kn": "ರಕ್ತಸ್ರಾವ",
        "ta": "இரத்தப்போக்கு",
        "te": "రక్తస్రావం",
    },
    "reduced_movement": {
        "en": "baby moving less",
        "hi": "बच्चा कम हिल रहा है",
        "kn": "ಮಗು ಕಡಿಮೆ ಚಲಿಸುತ್ತಿದೆ",
        "ta": "குழந்தை அசைவு குறைவு",
        "te": "బిడ్డ కదలిక తక్కువగా ఉంది",
    },
    "fever": {
        "en": "fever",
        "hi": "बुखार",
        "kn": "ಜ್ವರ",
        "ta": "காய்ச்சல்",
        "te": "జ్వరం",
    },
    "headache": {
        "en": "headache",
        "hi": "सिरदर्द",
        "kn": "ತಲೆನೋವು",
        "ta": "தலைவலி",
        "te": "తలనొప్పి",
    },
    "severe_headache": {
        "en": "severe headache",
        "hi": "तेज़ सिरदर्द",
        "kn": "ತೀವ್ರ ತಲೆನೋವು",
        "ta": "கடுமையான தலைவலி",
        "te": "తీవ్రమైన తలనొప్పి",
    },
    "blurred_vision": {
        "en": "blurred vision",
        "hi": "धुंधला दिखना",
        "kn": "ಮಸುಕು ದೃಷ್ಟಿ",
        "ta": "மங்கலான பார்வை",
        "te": "మసకబారిన చూపు",
    },
    "convulsions": {
        "en": "fits / convulsions",
        "hi": "दौरे पड़ना",
        "kn": "ಸೆಳೆತ / ಮೂರ್ಛೆ",
        "ta": "வலிப்பு",
        "te": "ఫిట్స్ / మూర్ఛ",
    },
    "not_feeding": {
        "en": "not able to feed",
        "hi": "दूध नहीं पी रहा",
        "kn": "ಹಾಲು ಕುಡಿಯುತ್ತಿಲ್ಲ",
        "ta": "பால் குடிக்கவில்லை",
        "te": "పాలు తాగడం లేదు",
    },
    "fast_breathing": {
        "en": "fast breathing",
        "hi": "तेज़ सांस",
        "kn": "ವೇಗದ ಉಸಿರಾಟ",
        "ta": "வேகமாக மூச்சு",
        "te": "వేగంగా శ్వాస",
    },
    "chest_indrawing": {
        "en": "severe chest indrawing",
        "hi": "पसली चलना / छाती धंसना",
        "kn": "ಎದೆ ಒಳಗೆ ಎಳೆಯುವುದು",
        "ta": "மார்பு உள்ளிழுப்பு",
        "te": "ఛాతీ లోపలికి పోవడం",
    },
    "water_bag_burst": {
        "en": "water bag burst",
        "hi": "पानी की थैली फटना",
        "kn": "ನೀರಿನ ಚೀಲ ಒಡೆದಿದೆ",
        "ta": "பனிக்குடம் உடைந்தது",
        "te": "ఉమ్మనీరు పోవడం",
    },
    "preterm_labour": {
        "en": "preterm labour pains",
        "hi": "समय से पहले प्रसव पीड़ा",
        "kn": "ಅಕಾಲಿಕ ಹೆರಿಗೆ ನೋವು",
        "ta": "குறைப்பிரசவ வலி",
        "te": "ముందస్తు ప్రసవ నొప్పులు",
    },
    "high_fever": {
        "en": "high fever",
        "hi": "तेज़ बुखार",
        "kn": "ಅಧಿಕ ಜ್ವರ",
        "ta": "அதிக காய்ச்சல்",
        "te": "తీవ్ర జ్వరం",
    },
    "breathlessness": {
        "en": "breathlessness",
        "hi": "सांस फूलना",
        "kn": "ಉಸಿರಾಟದ ತೊಂದರೆ",
        "ta": "மூச்சுத் திணறல்",
        "te": "శ్వాస ఆడకపోవడం",
    },
    "lethargy": {
        "en": "lethargy / limpness",
        "hi": "सुस्ती / निढाल",
        "kn": "ಸೊರಗಿರುವುದು",
        "ta": "சோர்வு",
        "te": "నీరసం",
    },
    "iron_missed": {
        "en": "iron tablets missed",
        "hi": "आयरन की गोली छूटी",
        "kn": "ಐರನ್ ಮಾತ್ರೆ ತಪ್ಪಿದೆ",
        "ta": "இரும்புச்சத்து மாத்திரை தவறியது",
        "te": "ఐరన్ మాత్రలు మిస్ అయ్యాయి",
    },
    "vaccine_due": {
        "en": "vaccine due",
        "hi": "टीका बाकी",
        "kn": "ಲಸಿಕೆ ಬಾಕಿ",
        "ta": "தடுப்பூசி நிலுவை",
        "te": "టీకా బాకీ ఉంది",
    },
}

MSG = {
    "confirm_q": {
        "en": "Is this correct?",
        "hi": "क्या यह सही है?",
        "kn": "ಇದು ಸರಿಯೇ?",
        "ta": "இது சரியா?",
        "te": "ఇది సరైనదేనా?",
    },
    "red": {
        "en": "High risk. Refer to the health centre today.",
        "hi": "ज़्यादा खतरा। आज ही स्वास्थ्य केंद्र भेजें।",
        "kn": "ಹೆಚ್ಚಿನ ಅಪಾಯ. ಇಂದೇ ಆರೋಗ್ಯ ಕೇಂದ್ರಕ್ಕೆ ಕಳುಹಿಸಿ.",
        "ta": "அதிக ஆபத்து. இன்றே சுகாதார நிலையத்திற்கு அனுப்பவும்.",
        "te": "అధిక ప్రమాదం. ఈరోజే ఆరోగ్య కేంద్రానికి పంపండి.",
    },
    "amber": {
        "en": "Needs attention. Visit again in 3 days.",
        "hi": "ध्यान देना है। 3 दिन में फिर जाएँ।",
        "kn": "ಗಮನ ಬೇಕು. 3 ದಿನದಲ್ಲಿ ಮತ್ತೆ ಭೇಟಿ ಮಾಡಿ.",
        "ta": "கவனம் தேவை. 3 நாட்களில் மீண்டும் பார்க்கவும்.",
        "te": "శ్రద్ధ అవసరం. 3 రోజుల్లో మళ్లీ సందర్శించండి.",
    },
    "green": {
        "en": "All good. Next visit in 2 weeks.",
        "hi": "सब ठीक है। 2 हफ़्ते में अगली भेंट।",
        "kn": "ಎಲ್ಲವೂ ಚೆನ್ನಾಗಿದೆ. 2 ವಾರದಲ್ಲಿ ಮುಂದಿನ ಭೇಟಿ.",
        "ta": "எல்லாம் நலம். 2 வாரங்களில் அடுத்த வருகை.",
        "te": "అంతా బాగుంది. 2 వారాల్లో తదుపరి సందర్శన.",
    },
    "not_heard": {
        "en": "I couldn't hear well. Please say it again.",
        "hi": "ठीक से सुनाई नहीं दिया। कृपया फिर बोलें।",
        "kn": "ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
        "ta": "சரியாக கேட்கவில்லை. தயவுசெய்து மீண்டும் சொல்லவும்.",
        "te": "సరిగ్గా వినిపించలేదు. దయచేసి మళ్లీ చెప్పండి.",
    },
    "ask_name": {
        "en": "Which patient is this?",
        "hi": "यह किस मरीज़ के बारे में है?",
        "kn": "ಇದು ಯಾವ ರೋಗಿಯ ಬಗ್ಗೆ?",
        "ta": "இது எந்த நோயாளி பற்றியது?",
        "te": "ఇది ఏ రోగి గురించి?",
    },
    "ask_month": {
        "en": "How many months pregnant?",
        "hi": "कितने महीने की गर्भवती?",
        "kn": "ಎಷ್ಟು ತಿಂಗಳ ಗರ್ಭಿಣಿ?",
        "ta": "எத்தனை மாத கர்ப்பிணி?",
        "te": "ఎన్ని నెలల గర్భిణి?",
    },
    "months_pregnant": {
        "en": "{n} months pregnant",
        "hi": "{n} महीने की गर्भवती",
        "kn": "{n} ತಿಂಗಳ ಗರ್ಭಿಣಿ",
        "ta": "{n} மாத கர்ப்பிணி",
        "te": "{n} నెలల గర్భిణి",
    },
    "months_old": {
        "en": "{n} months old",
        "hi": "{n} महीने का",
        "kn": "{n} ತಿಂಗಳ ಮಗು",
        "ta": "{n} மாத குழந்தை",
        "te": "{n} నెలల శిశువు",
    },
    "days_old": {
        "en": "{n} days old",
        "hi": "{n} दिन का",
        "kn": "{n} ದಿನದ ಮಗು",
        "ta": "{n} நாள் குழந்தை",
        "te": "{n} రోజుల శిశువు",
    },
    "good_morning": {
        "en": "Good morning.",
        "hi": "सुप्रभात।",
        "kn": "ಶುಭೋದಯ.",
        "ta": "காலை வணக்கம்.",
        "te": "శుభోదయం.",
    },
    "visits_today": {
        "en": "{n} visits today.",
        "hi": "आज {n} भेंट हैं।",
        "kn": "ಇಂದು {n} ಭೇಟಿ ಇದೆ.",
        "ta": "இன்று {n} வருகைகள் உள்ளன.",
        "te": "ఈరోజు {n} సందర్శనలు ఉన్నాయి.",
    },
    "no_visits": {
        "en": "No visits due today.",
        "hi": "आज कोई भेंट नहीं है।",
        "kn": "ಇಂದು ಯಾವುದೇ ಭೇಟಿ ಇಲ್ಲ.",
        "ta": "இன்று எந்த வருகையும் இல்லை.",
        "te": "ఈరోజు ఎటువంటి సందర్శనలు లేవు.",
    },
    "vaccine_for": {
        "en": "Vaccine due for {names}.",
        "hi": "{names} का टीका बाकी है।",
        "kn": "{names} ಲಸಿಕೆ ಬಾಕಿ ಇದೆ.",
        "ta": "{names} அவர்களுக்கு தடுப்பூசி நிலுவையில் உள்ளது.",
        "te": "{names} కు టీకా బాకీ ఉంది.",
    },
    "red_case": {
        "en": "Red case: {names}. Visit first.",
        "hi": "ख़तरे का मामला: {names}। पहले जाएँ।",
        "kn": "ಅಪಾಯದ ಪ್ರಕರಣ: {names}. ಮೊದಲು ಭೇಟಿ ಮಾಡಿ.",
        "ta": "அவசர நிலை: {names}. முதலில் பார்க்கவும்.",
        "te": "ప్రమాదకర కేసు: {names}. ముందుగా సందర్శించండి.",
    },
}


def _lang(lang: str) -> str:
    return lang if lang in SUPPORTED_LANGUAGES else "en"


def t(key: str, lang: str = "en", **kw) -> str:
    entry = MSG[key]
    return entry.get(_lang(lang), entry["en"]).format(**kw)


def label(code: str, lang: str = "en") -> str:
    entry = LABELS[code]
    return entry.get(_lang(lang), entry["en"])


ROMAN_BRIEFING = {
    "good_morning": {
        "en": "Good morning.",
        "hi": "Suprabhat.",
        "kn": "Shubhodaya.",
        "ta": "Kaalai vanakkam.",
        "te": "Shubhodayam.",
    },
    "visits_today": {
        "en": "{n} visits today.",
        "hi": "Aaj {n} bhent hain.",
        "kn": "Indu {n} bheti ide.",
        "ta": "Indru {n} varugaigal ullana.",
        "te": "Eeroju {n} sandarsanalu unnayi.",
    },
    "no_visits": {
        "en": "No visits due today.",
        "hi": "Aaj koi bhent nahi hai.",
        "kn": "Indu yaavude bheti illa.",
        "ta": "Indru endha varugaiyum illai.",
        "te": "Eeroju etuvanti sandarsanalu levu.",
    },
    "vaccine_for": {
        "en": "Vaccine due for {names}.",
        "hi": "{names} ka teeka baaki hai.",
        "kn": "{names} lasike baaki ide.",
        "ta": "{names} avargalukku thaduppusi niluvaiyil ulladhu.",
        "te": "{names} ku teeka baaki undi.",
    },
    "red_case": {
        "en": "Red case: {names}. Visit first.",
        "hi": "Khatre ka maamla: {names}. Pehle jaayein.",
        "kn": "Apaayada prakarana: {names}. Modalu bheti maadi.",
        "ta": "Avasara nilai: {names}. Mudhalil paarkavum.",
        "te": "Pramaadakara kesu: {names}. Munduga sandarsinchandi.",
    },
}


def t_roman(key: str, lang: str = "en", **kw) -> str:
    entry = ROMAN_BRIEFING[key]
    return entry.get(_lang(lang), entry["en"]).format(**kw)
