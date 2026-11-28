"""Rule-based extractor. Turns spoken/typed clinical notes (English, Hindi, Kannada, Tamil, Telugu, mixed) into structured fields."""
import re

NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "ondu": 1, "eradu": 2, "mooru": 3, "muru": 3, "naalku": 4, "nalku": 4, "aidu": 5, "aaru": 6, "elu": 7,
    "entu": 8, "ombattu": 9, "hattu": 10,
    "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "che": 6,
    "saat": 7, "aath": 8, "nau": 9, "das": 10,
    "ಒಂದು": 1, "ಎರಡು": 2, "ಮೂರು": 3, "ನಾಲ್ಕು": 4, "ಐದು": 5, "ಆರು": 6, "ಏಳು": 7, "ಎಂಟು": 8, "ಒಂಬತ್ತು": 9,
    "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पाँच": 5, "पांच": 5, "छह": 6, "सात": 7, "आठ": 8, "नौ": 9,
}
_NUM = r"(\d+|" + "|".join(sorted(NUMBER_WORDS, key=len, reverse=True)) + r")"

MONTH_WORDS = r"(?:months?|mahine|mahina|maheene|maheena|tingalu|thingalu|ತಿಂಗಳು|ತಿಂಗಳ|महीने|महीना|மாதம்|నెలలు)"
WEEK_WORDS = r"(?:weeks?|hafte|hafta|vaara|vaaravu|ವಾರ|हफ्ते|हफ़्ते|सप्ताह|வாரம்|వారాలు)"
DAY_WORDS = r"(?:days?|din|dina|ದಿನ|दिन|நாட்கள்|రోజులు)"

SYMPTOMS = {
    "high_bp": [
        "bp high", "high bp", "bp is high", "bp jaasti", "bp jasti", "bp zyada", "bp zyaada", "bp jyada",
        "blood pressure high", "high blood pressure", "blood pressure is high", "bp ज्यादा", "बीपी ज्यादा",
        "बीपी हाई", "ಬಿಪಿ ಜಾಸ್ತಿ", "ಬಿಪಿ ಹೆಚ್ಚು", "ಬಿಪಿ ಹೈ", "bp hai", "bp elevated", "hypertension",
        "அதிக இரத்த அழுத்தம்", "అధిక రక్తపోటు",
    ],
    "swelling": [
        "swelling", "swollen", "swell", "soojan", "sujan", "ootha", "uta ide", "feet swelling",
        "swollen feet", "edema", "oedema", "ಊತ", "सूजन", "सूज", "வீக்கம்", "వాపు",
    ],
    "bleeding": [
        "bleeding", "bleed", "blood coming", "spotting", "rakt", "khoon", "raktasrava", "raktha",
        "ರಕ್ತಸ್ರಾವ", "रक्तस्राव", "खून", "இரத்தப்போக்கு", "రక్తస్రావం",
    ],
    "reduced_movement": [
        "not moving", "less movement", "reduced movement", "movement less", "movement kam",
        "baby movement low", "hilna kam", "magu alugadtilla", "alugaduttilla",
        "बच्चा कम हिल", "हलचल कम", "குழந்தை அசைவு குறைவு", "బిడ్డ కదలిక తక్కువ",
    ],
    "severe_headache": [
        "severe headache", "bad headache", "intense headache", "tez sir dard", "tez sardard",
        "teevra thale novu", "तेज़ सिरदर्द", "तेज सिरदर्द", "बहुत सिरदर्द",
        "ತೀವ್ರ ತಲೆನೋವು", "ಕಡು ತಲೆನೋವು", "கடுமையான தலைவலி", "తీవ్రమైన తలనొప్పి",
    ],
    "headache": [
        "headache", "head ache", "sir dard", "sardard", "thale novu", "migraine",
        "ತಲೆನೋವು", "सिरदर्द", "सर दर्द", "தலைவலி", "తలనొప్పి",
    ],
    "blurred_vision": [
        "blurred vision", "blurry vision", "blurring", "vision blurred", "dhundhla", "dhundla",
        "ankhon mein dhundhla", "kannu masaku", "masaku", "धुंधला दिखना", "धुंधला",
        "ಮಸುಕು ದೃಷ್ಟಿ", "ಕಣ್ಣು ಮಂಜು", "மங்கலான பார்வை", "మసకబారిన చూపు",
    ],
    "convulsions": [
        "convulsions", "convulsion", "fits", "seizure", "seizures", "daura", "daure", "mirgi", "jhatke",
        "दौरा", "दौरे", "मिर्गी", "झटके", "ಸೆಳೆತ", "ಮೂರ್ಛೆ", "ಫಿಟ್ಸ್", "வலிப்பு", "ఫిట్స్", "మూర్ఛ",
    ],
    "not_feeding": [
        "not feeding", "not able to feed", "unable to feed", "cannot feed", "refusing feed",
        "doodh nahi", "dudh nahi", "haalu kudiyuttilla", "kudiyalla",
        "दूध नहीं पी", "दूध नहीं", "ಹಾಲು ಕುಡಿಯುತ್ತಿಲ್ಲ", "பால் குடிக்கவில்லை", "పాలు తాగడం లేదు",
    ],
    "fast_breathing": [
        "fast breathing", "rapid breathing", "breathing fast", "tez saans", "saans tez",
        "vegavagi usirata", "usirata jasti", "तेज़ सांस", "तेज सांस",
        "ವೇಗದ ಉಸಿರಾಟ", "வேகமாக மூச்சு", "వేగంగా శ్వాస",
    ],
    "chest_indrawing": [
        "chest indrawing", "severe chest indrawing", "chest drawing in", "ribs pulling in",
        "pasli chalna", "pasli", "पसली चलना", "छाती धंसना",
        "ಎದೆ ಒಳಗೆ ಎಳೆಯುವುದು", "ಮார்பு உள்ளிழுப்பு", "மார்பு உள்ளிழுப்பு", "ఛాతీ లోపలికి",
    ],
    "water_bag_burst": [
        "water bag burst", "water broke", "bag burst", "leaking fluid", "paani ki thaili", "pani chhootna",
        "पानी की थैली", "पानी छूटना", "ನೀರು ಒಡೆದಿದೆ", "ನೀರಿನ ಚೀಲ", "பனிக்குடம் உடைந்தது", "ఉమ్మనీరు పోవడం",
    ],
    "preterm_labour": [
        "preterm labour", "preterm labor", "early labour", "early labor", "samay se pehle dard",
        "समय से पहले दर्द", "ಅಕಾಲಿಕ ಹೆರಿಗೆ ನೋವು", "குறைப்பிரசவ வலி", "ముందస్తు ప్రసవ నొప్పులు",
    ],
    "high_fever": [
        "high fever", "very high fever", "tez bukhar", "tez bukhaar", "jasti jwara", "ati jwara",
        "तेज़ बुखार", "तेज बुखार", "ಅಧಿಕ ಜ್ವರ", "ವಿಪರೀತ ಜ್ವರ", "அதிக காய்ச்சல்", "తీవ్ర జ్వరం",
    ],
    "fever": [
        "fever", "high temperature", "temperature", "jwara", "jvara", "bukhar", "bukhaar",
        "ಜ್ವರ", "बुखार", "காய்ச்சல்", "జ్వరం",
    ],
    "breathlessness": [
        "breathlessness", "shortness of breath", "difficulty breathing", "saans phoolna", "saans lene mein dikkat",
        "उसिराट कष्ट", "usirugatta", "सांस फूलना", "ಉಸಿರಾಟದ ತೊಂದರೆ", "மூச்சுத் திணறல்", "శ్వాச ఆడకపోవడం",
    ],
    "lethargy": [
        "lethargy", "lethargic", "limp", "unresponsive", "movement only on stimulation",
        "sust", "nidde", "behoosh", "सुस्त", "निढाल", "ಸೊರಗಿದೆ", "ನಿತ್ರಾಣ", "சோர்வு", "నీరసం",
    ],
}

DANGER_SIGN_CODES = {
    "severe_headache",
    "blurred_vision",
    "convulsions",
    "bleeding",
    "reduced_movement",
    "high_fever",
    "breathlessness",
    "water_bag_burst",
    "preterm_labour",
    "not_feeding",
    "fast_breathing",
    "chest_indrawing",
    "lethargy",
}

NEGATIONS = {
    "no", "not", "without", "never", "normal", "nahi", "nahin", "illa", "alla", "illai", "ledu",
    "ಇಲ್ಲ", "ಅಲ್ಲ", "नहीं", "ना", "இல்லை", "లేదు", "nope",
}

IRON = ["iron", "ironu", "ifa", "folic", "ಐರನ್", "आयरन", "இரும்புச்சத்து", "ఐరన్"]
IRON_MISSED_HINTS = [
    "not taking", "not taken", "not take", "missed", "stopped", "skipped", "nahi", "nahin",
    "illa", "tagolalla", "tagondilla", "ಇಲ್ಲ", "नहीं", "not eating", "forgot",
]
VACCINE = ["vaccine", "vaccination", "immunization", "immunisation", "teeka", "tika", "lasike", "ಲಸಿಕೆ", "टीका", "टीके", "injection", "தடுப்பூசி", "టీకా"]
VACCINE_DUE_HINTS = ["due", "pending", "overdue", "missed", "baaki", "baki", "bakki", "bali", "ಬಾಕಿ", "बाकी", "not given"]
VACCINE_GIVEN_HINTS = ["given", "done", "completed", "administered", "laga", "lagaya", "hakiside", "hakidru", "ಹಾಕಿ", "लगा"]
PREGNANT_WORDS = ["pregnant", "pregnancy", "anc", "garbha", "garbhini", "garbhavati", "ಗರ್ಭ", "गर्भ", "expecting", "delivery", "கர்ப்பிணி", "గర్భిణి"]
BABY_WORDS = ["baby", "infant", "newborn", "new born", "child", "bachcha", "bacha", "magu", "ಮಗು", "बच्चा", "बच्ची", "குழந்தை", "శిశువు"]
ELDER_WORDS = ["elderly", "old man", "old woman", "grandmother", "grandfather", "ajji", "ajja", "dadi", "dada", "bujurg"]

NAME_STOP = {
    "baby", "the", "patient", "today", "visit", "bp", "iron", "vaccine", "fever", "swelling",
    "she", "he", "pregnant", "high", "low", "no", "not", "months", "month", "days", "day",
    "age", "aged", "blood", "pressure", "headache", "bleeding", "good", "all", "normal",
    "taking", "fits", "convulsions", "severe", "blurred", "vision",
    *NUMBER_WORDS.keys(),
}
_WORD = r"[A-Za-z\u0900-\u097F\u0C80-\u0CFF\u0B80-\u0BFF\u0C00-\u0C7F]+"
_CLAUSE_SPLIT_RE = re.compile(
    r"[,;।|!?]+|\b(?:and|but|aur|lekin|par|magar|mathu|matthu|aadhare|aadare)\b|और|लेकिन|मगर|ಮತ್ತು|ಆದರೆ|மற்றும்|ஆனால்|మరియు|కానీ",
    re.I,
)


def _split_clauses(text: str) -> list[str]:
    return [c.strip().lower() for c in _CLAUSE_SPLIT_RE.split(text or "") if c and c.strip()]


def _tokens(text: str) -> list[str]:
    return re.findall(_WORD + r"|\d+", text.lower())


def _num(s: str) -> int | None:
    s = s.lower()
    return int(s) if s.isdigit() else NUMBER_WORDS.get(s)


def empty_fields() -> dict:
    return {
        "patient_id": None, "patient_name": None, "category": "unknown", "age": None,
        "pregnancy_month": None, "child_age_days": None,
        "symptoms": [], "danger_signs": [],
        "bp_systolic": None, "bp_diastolic": None,
        "temperature_c": None,
        "iron_missed_weeks": None,
        "vaccine_due": False, "vaccine_given": False,
    }


def _find_symptoms(text: str) -> tuple[list[str], list[str]]:
    """Detect symptoms and danger signs with negation scoped strictly per clause."""
    found_symptoms: list[str] = []
    found_danger: list[str] = []
    clauses = _split_clauses(text)

    for clause in clauses:
        for code, variants in SYMPTOMS.items():
            for v in variants:
                idx = clause.find(v)
                if idx == -1:
                    continue
                before = re.findall(r"[^\s]+", clause[:idx])
                after = re.findall(r"[^\s]+", clause[idx + len(v):])
                if any(w in NEGATIONS for w in before[-3:] + after[:3]):
                    continue
                if code == "severe_headache":
                    if "headache" not in found_symptoms:
                        found_symptoms.append("headache")
                    if "severe_headache" not in found_danger:
                        found_danger.append("severe_headache")
                elif code == "high_fever":
                    if "fever" not in found_symptoms:
                        found_symptoms.append("fever")
                    if "high_fever" not in found_danger:
                        found_danger.append("high_fever")
                else:
                    if code not in found_symptoms:
                        found_symptoms.append(code)
                    if code in DANGER_SIGN_CODES and code not in found_danger:
                        found_danger.append(code)
                break
    return found_symptoms, found_danger


def _match_patient(text: str, patients: list[dict]) -> dict | None:
    toks = set(_tokens(text))
    for p in patients:
        for part in p["name"].lower().split():
            if len(part) >= 3 and part != "baby" and part in toks:
                return p
    return None


def _guess_name(text: str) -> str | None:
    # 1. Explicit punctuation after name (e.g. "Radha, five months...")
    m = re.match(r"\s*(?:baby\s+)?(" + _WORD + r"(?:\s" + _WORD + r")?)\s*[,:\-]", text, re.I)
    if m and m.group(1).split()[0].lower() not in NAME_STOP:
        return m.group(1).strip().title()
    # 2. Explicit intro phrases (e.g. "patient Radha", "visit for Radha", "name is Radha")
    m = re.search(r"(?:name is|patient is|patient|visit for|seen|naam|hesaru)\s+(" + _WORD + r")", text, re.I)
    if m and m.group(1).lower() not in NAME_STOP:
        return m.group(1).title()
    # 3. Speech recognition without punctuation: "<Name> <number/age/pregnant/is/has>"
    m = re.match(
        r"\s*(?:baby\s+)?(" + _WORD + r")\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|is|has|age|aged|bp|pregnant|" + MONTH_WORDS + r")",
        text,
        re.I,
    )
    if m and m.group(1).lower() not in NAME_STOP:
        return m.group(1).strip().title()
    return None


def extract(transcript: str, patients: list[dict] | None = None) -> dict:
    """Return a fields dict plus 'low_confidence'."""
    patients = patients or []
    f = empty_fields()
    text = (transcript or "").strip()
    low = text.lower()
    clauses = _split_clauses(text)
    tokens = _tokens(text)
    f["low_confidence"] = len(tokens) < 3

    known = _match_patient(text, patients)
    if known:
        f["patient_id"], f["patient_name"] = known["id"], known["name"]
        f["category"], f["age"] = known["category"], known.get("age")
    else:
        f["patient_name"] = _guess_name(text)

    m = re.search(r"(?:age|aged)\s*(\d{1,2})|(\d{1,2})\s*(?:years?|yrs?|saal|varsha|ವರ್ಷ|साल)", low)
    if m and f["age"] is None:
        f["age"] = int(m.group(1) or m.group(2))

    syms, dangers = _find_symptoms(text)
    f["symptoms"] = syms
    f["danger_signs"] = dangers

    # Support "150/95", "150 over 95", "150 by 95", or "bp 150 95"
    bp = re.search(r"(\d{2,3})\s*(?:/|by|over)\s*(\d{2,3})", low)
    if not bp:
        bp = re.search(r"(?:bp|blood pressure)\s*(?:is|was)?\s*(\d{2,3})\s+(\d{2,3})", low)
    if bp:
        sys_, dia_ = int(bp.group(1)), int(bp.group(2))
        if 70 <= sys_ <= 260 and 40 <= dia_ <= 160:
            f["bp_systolic"], f["bp_diastolic"] = sys_, dia_
            if (sys_ >= 140 or dia_ >= 90) and "high_bp" not in f["symptoms"]:
                f["symptoms"].append("high_bp")

    # Temperature in Celsius (e.g. "38.2 C" or "temp 35.2")
    temp_m = re.search(r"(?:temp(?:erature)?\s*(?:is|was)?\s*)?(\d{2}(?:\.\d)?)\s*(?:°?\s*c\b|celsius)", low)
    if not temp_m:
        temp_m = re.search(r"temp(?:erature)?\s*(?:is|was)?\s*(\d{2}(?:\.\d)?)", low)
    if temp_m:
        t_val = float(temp_m.group(1))
        if 30.0 <= t_val <= 43.0:
            f["temperature_c"] = t_val
            if t_val >= 37.5 and "fever" not in f["symptoms"]:
                f["symptoms"].append("fever")

    # Respiratory rate > 60 bpm -> fast_breathing
    rr_m = re.search(r"(?:breathing|breaths|rr)\s*(?:rate)?\s*(?:is|was)?\s*(\d{2,3})", low)
    if rr_m and int(rr_m.group(1)) > 60:
        if "fast_breathing" not in f["symptoms"]:
            f["symptoms"].append("fast_breathing")
        if "fast_breathing" not in f["danger_signs"]:
            f["danger_signs"].append("fast_breathing")

    # Iron tablets: tie missed hints to the SAME clause as the iron keyword
    for clause in clauses:
        if any(w in clause for w in IRON) and any(h in clause for h in IRON_MISSED_HINTS):
            wk = re.search(_NUM + r"\s*" + WEEK_WORDS, clause)
            f["iron_missed_weeks"] = _num(wk.group(1)) if wk and _num(wk.group(1)) else 1
            break

    # Vaccine: tie hints per clause when possible
    for clause in clauses:
        if any(w in clause for w in VACCINE):
            if any(h in clause for h in VACCINE_GIVEN_HINTS) and "not given" not in clause:
                f["vaccine_given"] = True
            elif any(h in clause for h in VACCINE_DUE_HINTS):
                f["vaccine_due"] = True

    # Category (only if not known from patient record)
    if f["category"] == "unknown":
        if any(w in low for w in PREGNANT_WORDS) or "reduced_movement" in f["symptoms"]:
            f["category"] = "pregnant"
        elif any(w in low for w in BABY_WORDS) or re.search(_NUM + r"\s*" + DAY_WORDS + r"\s*old", low):
            f["category"] = "infant"
        elif any(w in low for w in ELDER_WORDS) or (f["age"] and f["age"] >= 60):
            f["category"] = "elderly"
        elif f["iron_missed_weeks"] or "swelling" in f["symptoms"] or f["bp_systolic"]:
            f["category"] = "pregnant"

    # Preterm labour check (< 37 weeks + labour/pain)
    wk_gest = re.search(r"(\d{2})\s*" + WEEK_WORDS, low)
    if wk_gest and f["category"] == "pregnant" and 20 <= int(wk_gest.group(1)) < 37:
        if any(p in low for p in ("labour", "labor", "pain", "dard", "novu", "दर्द", "ನೋವು", "வலி", "నొప్పి")):
            if "preterm_labour" not in f["danger_signs"]:
                f["danger_signs"].append("preterm_labour")
            if "preterm_labour" not in f["symptoms"]:
                f["symptoms"].append("preterm_labour")

    # Months / days
    mo = re.search(_NUM + r"\s*(?:th|nd|rd|st|ನೇ)?\s*" + MONTH_WORDS, low)
    dy = re.search(_NUM + r"\s*" + DAY_WORDS, low)
    if mo and _num(mo.group(1)):
        n = _num(mo.group(1))
        if f["category"] == "pregnant" and n <= 10:
            f["pregnancy_month"] = n
        elif f["category"] in ("infant", "unknown"):
            f["child_age_days"] = n * 30
            if f["category"] == "unknown":
                f["category"] = "infant"
    elif dy and f["category"] in ("infant", "unknown") and _num(dy.group(1)):
        f["child_age_days"] = _num(dy.group(1))
        f["category"] = "infant"

    f["symptoms"] = sorted(set(f["symptoms"]))
    f["danger_signs"] = sorted(set(f["danger_signs"]))
    return f


def merge_correction(fields: dict, correction: str, patients: list[dict] | None = None) -> dict:
    """Apply a spoken correction such as 'no, eight months' without wiping the other fields."""
    new = extract(correction, patients)
    merged = dict(fields)
    if new["pregnancy_month"] is not None:
        merged["pregnancy_month"] = new["pregnancy_month"]
    if new["child_age_days"] is not None and merged.get("category") != "pregnant":
        merged["child_age_days"] = new["child_age_days"]
    elif new["child_age_days"] is not None and new["pregnancy_month"] is None and fields.get("category") == "pregnant":
        merged["pregnancy_month"] = new["child_age_days"] // 30
    for key in ("age", "bp_systolic", "bp_diastolic", "iron_missed_weeks", "temperature_c"):
        if new.get(key) is not None:
            merged[key] = new[key]
    if new["patient_id"]:
        merged["patient_id"], merged["patient_name"] = new["patient_id"], new["patient_name"]
    elif new["patient_name"] and not merged.get("patient_name"):
        merged["patient_name"] = new["patient_name"]
    if new["symptoms"]:
        merged["symptoms"] = sorted(set(merged.get("symptoms", [])) | set(new["symptoms"]))
    if new["danger_signs"]:
        merged["danger_signs"] = sorted(set(merged.get("danger_signs", [])) | set(new["danger_signs"]))
    for key in ("vaccine_due", "vaccine_given"):
        if new[key]:
            merged[key] = True
    return merged


def missing_fields(f: dict) -> list[str]:
    """Which key fields are still unknown, in the order we should ask about them."""
    out = []
    if not f.get("patient_name"):
        out.append("patient_name")
    if f.get("category") == "pregnant" and f.get("pregnancy_month") is None:
        out.append("pregnancy_month")
    return out
