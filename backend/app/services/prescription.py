"""Auto-filled clinical prescription & ASHA care plan generator (multilingual)."""
from datetime import date, timedelta

from app.services import narration
from app.services.i18n import SUPPORTED_LANGUAGES

RX_STR = {
    "disclaimer": {
        "en": "Auto-generated per NHM/ASHA clinical protocol. Prescriptive drugs require PHC Medical Officer verification.",
        "hi": "NHM/ASHA प्रोटोकॉल के अनुसार स्वतः तैयार। दवा देने से पहले PHC डॉक्टर की पुष्टि आवश्यक है।",
        "kn": "NHM/ASHA ಮಾರ್ಗಸೂಚಿಯಂತೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ರಚಿಸಲಾಗಿದೆ. ಔಷಧ ನೀಡುವ ಮೊದಲು PHC ವೈದ್ಯರ ದೃಢೀಕರಣ ಅಗತ್ಯ.",
        "ta": "NHM/ASHA நெறிமுறையின்படி தானாக உருவாக்கப்பட்டது. மருந்துகளுக்கு PHC மருத்துவரின் உறுதிப்படுத்தல் தேவை.",
        "te": "NHM/ASHA ప్రోటోకాల్ ప్రకారం రూపొందించబడింది. మందుల కోసం PHC వైద్యుల నిర్ధారణ అవసరం.",
    },
    "referral_red": {
        "en": "URGENT: Refer to PHC / CHC today (Call 108/102 if transport needed)",
        "hi": "अति आवश्यक: आज ही PHC/CHC भेजें (एम्बुलेंस के लिए 108/102 कॉल करें)",
        "kn": "ತುರ್ತು: ಇಂದೇ PHC / CHC ಗೆ ಕಳುಹಿಸಿ (ವಾಹನಕ್ಕೆ 108/102 ಕರೆ ಮಾಡಿ)",
        "ta": "அவசரம்: இன்றே PHC / CHC க்கு அனுப்பவும் (108/102 அழைக்கவும்)",
        "te": "అత్యవసరం: ఈరోజే PHC / CHC కు పంపండి (108/102 కు కాల్ చేయండి)",
    },
    "referral_amber": {
        "en": "PHC follow-up recommended within 3 days",
        "hi": "3 दिनों के भीतर PHC में जाँच की सलाह",
        "kn": "3 ದಿನಗಳಲ್ಲಿ PHC ತಪಾಸಣೆ ಶಿಫಾರಸು ಮಾಡಲಾಗಿದೆ",
        "ta": "3 நாட்களுக்குள் PHC பரிசோதனை பரிந்துரைக்கப்படுகிறது",
        "te": "3 రోజుల్లో PHC వద్ద పరీక్ష చేయించుకోవాలి",
    },
    "referral_green": {
        "en": "Routine home follow-up",
        "hi": "नियमित गृह भेंट जारी रखें",
        "kn": "ನಿಯಮಿತ ಮನೆ ಭೇಟಿ ಮುಂದುವರಿಸಿ",
        "ta": "வழக்கமான வீட்டுப் பார்வை",
        "te": "సాధారణ ఇంటి సందర్శన కొనసాగించండి",
    },
    "ifa_name": {
        "en": "IFA Tablet (60mg Iron + 500mcg Folic Acid)",
        "hi": "आयरन और फोलिक एसिड गोली (IFA 60mg + 500mcg)",
        "kn": "ಐರನ್ ಮತ್ತು ಫೋಲಿಕ್ ಆಸಿಡ್ ಮಾತ್ರೆ (IFA)",
        "ta": "இரும்புச்சத்து மற்றும் போலிக் அமில மாத்திரை (IFA)",
        "te": "ఐరన్ మరియు ఫోలిక్ యాసిడ్ మాత్ర (IFA)",
    },
    "ifa_dose": {
        "en": "1 tablet · Once daily after dinner · 30 days",
        "hi": "1 गोली · रोज़ रात के खाने के बाद · 30 दिन",
        "kn": "1 ಮಾತ್ರೆ · ಪ್ರತಿದಿನ ರಾತ್ರಿ ಊಟದ ನಂತರ · 30 ದಿನ",
        "ta": "1 மாத்திரை · தினமும் இரவு உணவுக்குப் பின் · 30 நாட்கள்",
        "te": "1 మాత్ర · రోజూ రాత్రి భోజనం తర్వాత · 30 రోజులు",
    },
    "ifa_note_ok": {
        "en": "Take with lemon water; avoid tea/milk for 1 hour.",
        "hi": "नींबू पानी के साथ लें; 1 घंटे तक चाय/दूध न लें।",
        "kn": "ನಿಂಬೆ ನೀರಿನೊಂದಿಗೆ ತೆಗೆದುಕೊಳ್ಳಿ; 1 ಗಂಟೆ ಚಹಾ/ಹಾಲು ಬೇಡ.",
        "ta": "எலுமிச்சை நீருடன் சாப்பிடவும்; 1 மணி நேரம் தேநீர்/பால் தவிர்க்கவும்.",
        "te": "నిమ్మరసంతో తీసుకోండి; 1 గంట వరకు టీ/పాలు తాగవద్దు.",
    },
    "ifa_note_missed": {
        "en": "Missed {w} wk(s) — counsel on adherence & restart today.",
        "hi": "{w} हफ्ते छूटी — नियमित सेवन समझाकर आज ही शुरू करें।",
        "kn": "{w} ವಾರ ತಪ್ಪಿದೆ — ನಿಯಮಿತ ಸೇವನೆ ವಿವರಿಸಿ ಇಂದೇ ಆರಂಭಿಸಿ.",
        "ta": "{w} வாரம் தவறியது — இன்றே மீண்டும் தொடங்கவும்.",
        "te": "{w} వారాలు మిస్ అయింది — ఈరోజే మళ్ళీ ప్రారంభించండి.",
    },
    "ca_name": {
        "en": "Calcium + Vitamin D3 (500mg / 250 IU)",
        "hi": "कैल्शियम + विटामिन D3 गोली (500mg)",
        "kn": "ಕ್ಯಾಲ್ಸಿಯಂ + ವಿಟಮಿನ್ D3 ಮಾತ್ರೆ (500mg)",
        "ta": "கால்சியம் + வைட்டமின் D3 மாத்திரை (500mg)",
        "te": "కాల్షియం + విటమిన్ D3 మాత్ర (500mg)",
    },
    "ca_dose": {
        "en": "1 tablet · Twice daily after meals · 30 days",
        "hi": "1 गोली · दिन में 2 बार भोजन के बाद · 30 दिन",
        "kn": "1 ಮಾತ್ರೆ · ದಿನಕ್ಕೆ 2 ಬಾರಿ ಊಟದ ನಂತರ · 30 ದಿನ",
        "ta": "1 மாத்திரை · தினமும் 2 முறை உணவுக்குப் பின் · 30 நாட்கள்",
        "te": "1 మాత్ర · రోజుకు 2 సార్లు భోజనం తర్వాత · 30 రోజులు",
    },
    "ca_note": {
        "en": "Take at least 2 hours apart from IFA tablet.",
        "hi": "आयरन की गोली से कम से कम 2 घंटे के अंतर पर लें।",
        "kn": "ಐರನ್ ಮಾತ್ರೆಯಿಂದ ಕನಿಷ್ಠ 2 ಗಂಟೆ ಅಂತರದಲ್ಲಿ ತೆಗೆದುಕೊಳ್ಳಿ.",
        "ta": "IFA மாத்திரையிலிருந்து 2 மணி நேர இடைவெளியில் சாப்பிடவும்.",
        "te": "IFA మాత్రకు కనీసం 2 గంటల తేడాతో తీసుకోండి.",
    },
    "pcm_name": {
        "en": "Paracetamol (500mg / pediatric syrup per weight)",
        "hi": "पैरासिटामोल (500mg / वजन अनुसार सिरप)",
        "kn": "ಪ್ಯಾರಾಸಿಟಮಾಲ್ (500mg / ತೂಕದ ಪ್ರಕಾರ ಸಿರಪ್)",
        "ta": "பாராசிட்டமால் (500mg / எடைக்கேற்ப சிரப்)",
        "te": "పారాసెటమాల్ (500mg / బరువు ప్రకారం సిరప్)",
    },
    "pcm_dose": {
        "en": "ASHA kit dosing · Every 6–8h if fever > 100.4°F · Max 3 days",
        "hi": "आशा किट अनुसार · बुखार > 100.4°F पर हर 6–8 घंटे · अधिकतम 3 दिन",
        "kn": "ಆಶಾ ಕಿಟ್ ಪ್ರಕಾರ · ಜ್ವರ > 100.4°F ಇದ್ದರೆ ಪ್ರತಿ 6–8 ಗಂಟೆ · ಗರಿಷ್ಠ 3 ದಿನ",
        "ta": "ஆஷா கிட் அளவுப்படி · காய்ச்சல் > 100.4°F எனில் 6–8 மணிக்கு ஒருமுறை",
        "te": "ఆశా కిట్ ప్రకారం · జ్వరం > 100.4°F ఉంటే ప్రతి 6–8 గంటలకు",
    },
    "act_preeclampsia": {
        "en": "Urgent PHC/FRU referral today (108/102) + Urine albumin dipstick & 15-min BP recheck.",
        "hi": "आज ही PHC/FRU भेजें (108/102) + यूरिन एल्बुमिन जाँच और 15 मिनट में दोबारा BP देखें।",
        "kn": "ಇಂದೇ PHC/FRU ಗೆ ಕಳುಹಿಸಿ (108/102) + ಮೂತ್ರ ಅಲ್ಬುಮಿನ್ ಪರೀಕ್ಷೆ ಮತ್ತು 15 ನಿಮಿಷಕ್ಕೆ BP ಪರೀಕ್ಷೆ.",
        "ta": "இன்றே PHC/FRU க்கு அனுப்பவும் (108/102) + சிறுநீர் பரிசோதனை & BP மறுபரிசோதனை.",
        "te": "ఈరోజే PHC/FRU కు పంపండి (108/102) + యూరిన్ అల్బుమిన్ మరియు BP మళ్ళీ పరీక్షించండి.",
    },
    "act_bleeding": {
        "en": "Immediate obstetric emergency transport to FRU/CHC — keep mother resting left-lateral.",
        "hi": "तुरंत अस्पताल भेजें — माँ को बाईं करवट लिटाकर शांत रखें।",
        "kn": "ತಕ್ಷಣ ಆಸ್ಪತ್ರೆಗೆ ಕಳುಹಿಸಿ — ತಾಯಿಯನ್ನು ಎಡ ಮಗ್ಗುಲಲ್ಲಿ ಮಲಗಿಸಿ ವಿಶ್ರಾಂತಿ ನೀಡಿ.",
        "ta": "உடனடி மருத்துவமனை பரிமாற்றம் — இடது பக்கமாக படுக்க வைக்கவும்.",
        "te": "తక్షణమే ఆసుపత్రికి తరలించండి — ఎడమ వైపు పడుకోబెట్టండి.",
    },
    "act_movement": {
        "en": "Same-day PHC referral for Fetal Heart Sound (FHS) & NST evaluation.",
        "hi": "आज ही PHC में बच्चे की धड़कन (FHS) की जाँच कराएँ।",
        "kn": "ಇಂದೇ PHC ಯಲ್ಲಿ ಮಗುವಿನ ಹೃದಯ ಬಡಿತ (FHS) ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ.",
        "ta": "இன்றே PHC இல் குழந்தையின் இதயத் துடிப்பு (FHS) பரிசோதனை செய்யவும்.",
        "te": "ఈరోజే PHC లో బిడ్డ గుండె చప్పుడు (FHS) పరీక్ష చేయించండి.",
    },
    "act_newborn_fever": {
        "en": "IMMEDIATE SNCU/PHC referral — do NOT give home fever syrup; keep baby warm & breastfeeding.",
        "hi": "तुरंत अस्पताल (SNCU/PHC) भेजें — घर की दवा न दें, माँ का दूध पिलाते रहें।",
        "kn": "ತಕ್ಷಣ SNCU/PHC ಗೆ ಕಳುಹಿಸಿ — ಮನೆ ಔಷಧ ಬೇಡ, ಎದೆಹಾಲು ಮುಂದುವರಿಸಿ.",
        "ta": "உடனடியாக SNCU/PHC அனுப்பவும் — வீட்டு மருந்து வேண்டாம், தாய்ப்பால் தொடரவும்.",
        "te": "తక్షణమే SNCU/PHC కు పంపండి — ఇంటి మందులు ఇవ్వవద్దు, తల్లిపాలు కొనసాగించండి.",
    },
    "act_elder_bp": {
        "en": "Refer to PHC NCD clinic for BP & blood sugar review; counsel low-salt diet.",
        "hi": "PHC NCD क्लिनिक में BP और शुगर की जाँच कराएँ; कम नमक वाला भोजन लें।",
        "kn": "PHC NCD ಕ್ಲಿನಿಕ್‌ನಲ್ಲಿ BP ಮತ್ತು ಸಕ್ಕರೆ ಪರೀಕ್ಷೆ ಮಾಡಿಸಿ; ಕಡಿಮೆ ಉಪ್ಪು ಸೇವಿಸಿ.",
        "ta": "PHC NCD கிளினிக்கில் BP & சர்க்கரை பரிசோதனை செய்யவும்; உப்பை குறைக்கவும்.",
        "te": "PHC NCD క్లినిక్‌లో BP & షుగర్ పరీక్ష చేయించండి; ఉప్పు తగ్గించండి.",
    },
    "act_vaccine_due": {
        "en": "Schedule immunization at upcoming VHND/Sub-centre; bring MCP card.",
        "hi": "आगामी VHND टीकाकरण सत्र में टीका लगवाएँ; MCP कार्ड साथ लाएँ।",
        "kn": "ಮುಂದಿನ VHND ಲಸಿಕಾ ದಿನದಂದು ಲಸಿಕೆ ಹಾಕಿಸಿ; MCP ಕಾರ್ಡ್ ತನ್ನಿ.",
        "ta": "அடுத்த VHND முகாமில் தடுப்பூசி போடவும்; MCP அட்டை கொண்டு வரவும்.",
        "te": "రాబోయే VHND లో టీకా వేయించండి; MCP కార్డు తీసుకురండి.",
    },
    "act_routine": {
        "en": "Routine wellness check completed; record weight and vitals in RCH register.",
        "hi": "नियमित स्वास्थ्य जाँच पूर्ण; RCH रजिस्टर में वजन और BP दर्ज करें।",
        "kn": "ನಿಯಮಿತ ಆರೋಗ್ಯ ತಪಾಸಣೆ ಪೂರ್ಣ; RCH ನಲ್ಲಿ ತೂಕ ಮತ್ತು BP ದಾಖಲಿಸಿ.",
        "ta": "வழக்கமான நலப் பரிசோதனை முடிந்தது; RCH பதிவேட்டில் பதிவு செய்யவும்.",
        "te": "సాధారణ ఆరోగ్య పరీక్ష పూర్తయింది; RCH లో వివరాలు నమోదు చేయండి.",
    },
    "coun_routine": {
        "en": "Maintain iron-rich balanced diet, clean water, and attend monthly VHND.",
        "hi": "संतुलित पौष्टिक आहार व स्वच्छ पानी लें, और मासिक VHND में भाग लें।",
        "kn": "ಪೌಷ್ಟಿಕ ಆಹಾರ, ಶುದ್ಧ ನೀರು ಸೇವಿಸಿ ಮತ್ತು ಮಾಸಿಕ VHND ಗೆ ಹಾಜರಾಗಿ.",
        "ta": "சத்தான உணவு, சுத்தமான நீர் எடுத்துக் கொள்ளவும்.",
        "te": "పోషకాహారం, శుభ్రమైన నీరు తీసుకోండి మరియు నెలవారీ VHND కి వెళ్ళండి.",
    },
}


def _s(key: str, lang: str, **kw) -> str:
    l = lang if lang in SUPPORTED_LANGUAGES else "en"
    entry = RX_STR[key]
    return entry.get(l, entry["en"]).format(**kw)


def generate_prescription(fields: dict, risk_result: dict, lang: str = "en") -> dict:
    """Build a localized structured Rx & care plan automatically from extracted fields and risk."""
    symptoms = set(fields.get("symptoms", []))
    cat = fields.get("category", "unknown")
    level = risk_result.get("level", "green")
    rules = set(risk_result.get("rules", []))
    bp_sys = fields.get("bp_systolic")
    bp_dia = fields.get("bp_diastolic")
    iron_missed = fields.get("iron_missed_weeks") or 0
    child_days = fields.get("child_age_days")
    is_newborn = cat == "infant" and child_days is not None and child_days <= 28

    medications: list[dict] = []
    clinical_actions: list[str] = []
    counseling: list[str] = []
    diagnosis_tags: list[str] = []

    if cat == "pregnant":
        mo = fields.get("pregnancy_month")
        diagnosis_tags.append(f"ANC ({mo} mo)" if mo else "ANC")
    elif cat == "infant":
        diagnosis_tags.append("Newborn (<28d)" if is_newborn else "Infant")
    elif cat == "elderly":
        diagnosis_tags.append("NCD Follow-up")

    if bp_sys and bp_dia:
        diagnosis_tags.append(f"BP {bp_sys}/{bp_dia} mmHg")

    if level == "red" and cat == "pregnant":
        if "high_bp" in symptoms or "R5" in rules or "R1" in rules:
            diagnosis_tags.append("Pre-eclampsia Risk")
            clinical_actions.append(_s("act_preeclampsia", lang))
        if "bleeding" in symptoms:
            diagnosis_tags.append("Bleeding Alert")
            clinical_actions.append(_s("act_bleeding", lang))
        if "reduced_movement" in symptoms:
            diagnosis_tags.append("Reduced Movement")
            clinical_actions.append(_s("act_movement", lang))

    if is_newborn and "fever" in symptoms:
        diagnosis_tags.append("Neonatal Sepsis Risk")
        clinical_actions.append(_s("act_newborn_fever", lang))

    if "high_bp" in symptoms and cat != "pregnant":
        diagnosis_tags.append("High BP")
        clinical_actions.append(_s("act_elder_bp", lang))

    if cat == "pregnant" or iron_missed >= 1:
        if iron_missed >= 2:
            diagnosis_tags.append(f"IFA Missed ({iron_missed}w)")
        dose_parts = _s("ifa_dose", lang).split(" · ")
        medications.append({
            "name": _s("ifa_name", lang),
            "dosage": dose_parts[0],
            "frequency": dose_parts[1] if len(dose_parts) > 1 else "",
            "duration": dose_parts[2] if len(dose_parts) > 2 else "",
            "note": _s("ifa_note_ok", lang) if iron_missed == 0 else _s("ifa_note_missed", lang, w=iron_missed),
        })

    if cat == "pregnant":
        ca_parts = _s("ca_dose", lang).split(" · ")
        medications.append({
            "name": _s("ca_name", lang),
            "dosage": ca_parts[0],
            "frequency": ca_parts[1] if len(ca_parts) > 1 else "",
            "duration": ca_parts[2] if len(ca_parts) > 2 else "",
            "note": _s("ca_note", lang),
        })

    if "fever" in symptoms and not is_newborn:
        diagnosis_tags.append("Fever")
        pcm_parts = _s("pcm_dose", lang).split(" · ")
        medications.append({
            "name": _s("pcm_name", lang),
            "dosage": pcm_parts[0],
            "frequency": pcm_parts[1] if len(pcm_parts) > 1 else "",
            "duration": pcm_parts[2] if len(pcm_parts) > 2 else "",
            "note": "",
        })

    if fields.get("vaccine_due"):
        diagnosis_tags.append("Vaccine Due")
        clinical_actions.append(_s("act_vaccine_due", lang))

    if not medications and not clinical_actions:
        clinical_actions.append(_s("act_routine", lang))

    counseling.append(_s("coun_routine", lang))

    next_days = risk_result.get("next_visit_days", 14)
    follow_up_date = (date.today() + timedelta(days=next_days)).isoformat()
    referral = _s(f"referral_{level}", lang)

    spoken_parts = [narration.risk_message(risk_result, lang)]
    if medications:
        spoken_parts.append(medications[0]["name"] + ". " + medications[0]["dosage"] + ".")
    if clinical_actions:
        spoken_parts.append(clinical_actions[0])

    return {
        "patient_name": fields.get("patient_name") or "Patient",
        "date": date.today().isoformat(),
        "follow_up_date": follow_up_date,
        "risk_level": level,
        "diagnosis_tags": diagnosis_tags or ["Routine"],
        "medications": medications,
        "clinical_actions": clinical_actions,
        "counseling": counseling,
        "referral": referral,
        "spoken_summary": " ".join(spoken_parts),
        "disclaimer": _s("disclaimer", lang),
    }
