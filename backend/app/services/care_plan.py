"""ASHA care plan generator (multilingual, protocol-driven, no drug dosing)."""
from datetime import date, timedelta

from app.services import narration, risk
from app.services.i18n import SUPPORTED_LANGUAGES

_TEXT = risk.PROTOCOLS["care_plan_text"]


def _s(key: str, lang: str) -> str:
    l = lang if lang in SUPPORTED_LANGUAGES else "en"
    entry = _TEXT[key]
    return entry.get(l, entry["en"])


def generate_care_plan(fields: dict, risk_result: dict, lang: str = "en") -> dict:
    """Build a localized structured care plan without drug doses, guarded by category and age."""
    symptoms = set(fields.get("symptoms", []))
    danger_signs = set(fields.get("danger_signs", []))
    all_signs = symptoms | danger_signs

    cat = fields.get("category", "unknown")
    age = fields.get("age")
    child_days = fields.get("child_age_days")

    # Category and age guards so adult/maternal guidance is never shown to infants or elderly patients.
    is_infant = cat == "infant" or child_days is not None or (age is not None and age < 12)
    is_elderly = cat == "elderly" or (age is not None and age >= 60)
    is_pregnant = cat == "pregnant" and not is_infant and not is_elderly
    is_newborn = is_infant and child_days is not None and child_days <= 28

    level = risk_result.get("level", "green")
    rules = set(risk_result.get("rules", []))
    bp_sys = fields.get("bp_systolic")
    bp_dia = fields.get("bp_diastolic")
    iron_missed = fields.get("iron_missed_weeks") or 0

    protocol_steps: list[str] = []
    counseling: list[str] = []
    tags: list[str] = []

    if is_pregnant:
        mo = fields.get("pregnancy_month")
        tags.append(f"ANC ({mo} mo)" if mo else "ANC")
    elif is_infant:
        tags.append("Newborn (<28d)" if is_newborn else "Infant")
    elif is_elderly:
        tags.append("Elderly Care")

    if bp_sys and bp_dia:
        tags.append(f"BP {bp_sys}/{bp_dia} mmHg")

    if is_pregnant:
        if "R1" in rules or "R5" in rules or "R6" in rules or "R7" in rules:
            protocol_steps.append(_s("step_preeclampsia", lang))
        if "R2" in rules:
            protocol_steps.append(_s("step_bleeding", lang))
        if "R3" in rules:
            protocol_steps.append(_s("step_movement", lang))
        if {"R8", "R9", "R10"} & rules:
            protocol_steps.append(_s("step_pregnancy_danger", lang))
        if "A3" in rules:
            protocol_steps.append(_s("step_bp_recheck", lang))
        if iron_missed >= 1:
            tags.append(f"IFA Missed ({iron_missed}w)")
            protocol_steps.append(_s("step_iron_counsel", lang))
        counseling.append(_s("coun_pregnant", lang))
    elif is_infant:
        if {"R4", "R11", "R12", "R13", "R14"} & rules:
            protocol_steps.append(_s("step_newborn_danger", lang))
        elif "fever" in all_signs or "high_fever" in all_signs:
            protocol_steps.append(_s("step_fever_followup", lang))
        counseling.append(_s("coun_infant", lang))
    else:
        if "high_bp" in all_signs or "A3" in rules:
            protocol_steps.append(_s("step_bp_recheck", lang))
        if "fever" in all_signs or "high_fever" in all_signs:
            protocol_steps.append(_s("step_fever_followup", lang))
        counseling.append(_s("coun_elderly", lang) if is_elderly else _s("coun_pregnant", lang))

    if fields.get("vaccine_due"):
        tags.append("Vaccine Due")
        protocol_steps.append(_s("step_vaccine_due", lang))

    if not protocol_steps:
        protocol_steps.append(_s("step_routine", lang))

    # Deduplicate while preserving order
    protocol_steps = list(dict.fromkeys(protocol_steps))

    next_days = risk_result.get("next_visit_days", 14)
    follow_up_date = (date.today() + timedelta(days=next_days)).isoformat()
    referral_urgency = _s(f"referral_{level}", lang)
    supplements_guidance = _s("supplements_line", lang)

    spoken_parts = [narration.risk_message(risk_result, lang), protocol_steps[0], supplements_guidance]

    return {
        "patient_name": fields.get("patient_name") or "Patient",
        "date": date.today().isoformat(),
        "follow_up_date": follow_up_date,
        "risk_level": level,
        "tags": tags or ["Routine"],
        "referral_urgency": referral_urgency,
        "protocol_steps": protocol_steps,
        "counseling": counseling,
        "supplements_guidance": supplements_guidance,
        "requires_clinician_verification": True,
        "protocol_version": risk.PROTOCOLS["version"],
        "spoken_summary": " ".join(spoken_parts),
        "disclaimer": _s("disclaimer", lang),
    }
