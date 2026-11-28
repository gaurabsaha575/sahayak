"""Risk engine. Rules and thresholds are loaded from data/protocols.json for clinical reviewability."""
import json
from pathlib import Path

_PROTOCOLS_PATH = Path(__file__).resolve().parent.parent / "data" / "protocols.json"
PROTOCOLS = json.loads(_PROTOCOLS_PATH.read_text(encoding="utf-8"))
THRESHOLDS = PROTOCOLS["thresholds"]
NEXT_VISIT_DAYS = PROTOCOLS["next_visit_days"]
RULE_DETAILS = PROTOCOLS["rules"]
RULES = [(r["id"], r["level"], r["description"]) for r in RULE_DETAILS]


def assess(f: dict) -> dict:
    s = set(f.get("symptoms", []))
    d = set(f.get("danger_signs", []))
    all_signs = s | d

    cat = f.get("category", "unknown")
    pregnant = cat == "pregnant"
    infant = cat == "infant"
    child_days = f.get("child_age_days")
    newborn = infant and child_days is not None and child_days <= THRESHOLDS["newborn_max_days"]

    sys_, dia = f.get("bp_systolic"), f.get("bp_diastolic")
    elevated_bp = (
        sys_ is not None
        and dia is not None
        and (
            sys_ >= THRESHOLDS["pregnancy_elevated_bp_systolic"]
            or dia >= THRESHOLDS["pregnancy_elevated_bp_diastolic"]
        )
    )
    severe_bp = (
        sys_ is not None
        and dia is not None
        and (
            sys_ >= THRESHOLDS["pregnancy_severe_bp_systolic"]
            or dia >= THRESHOLDS["pregnancy_severe_bp_diastolic"]
        )
    )
    has_high_bp = "high_bp" in all_signs or elevated_bp

    temp_c = f.get("temperature_c")
    temp_danger = temp_c is not None and (
        temp_c >= THRESHOLDS["newborn_temp_high_c"] or temp_c < THRESHOLDS["newborn_temp_low_c"]
    )

    red: list[tuple[str, list[str]]] = []
    amber: list[tuple[str, list[str]]] = []

    # --- Red, Pregnancy (MCP Card / NHM ANC Guidelines) ---
    preeclampsia_signs = [c for c in ("swelling", "severe_headache", "headache", "blurred_vision") if c in all_signs]
    if pregnant and has_high_bp and preeclampsia_signs:
        red.append(("R1", ["high_bp", *preeclampsia_signs]))
    if pregnant and "bleeding" in all_signs:
        red.append(("R2", ["bleeding"]))
    if pregnant and "reduced_movement" in all_signs:
        red.append(("R3", ["reduced_movement"]))
    if pregnant and severe_bp:
        red.append(("R5", ["high_bp"]))
    if pregnant and ({"severe_headache", "blurred_vision"} & all_signs):
        red.append(("R6", [c for c in ("severe_headache", "blurred_vision") if c in all_signs]))
    if pregnant and "convulsions" in all_signs:
        red.append(("R7", ["convulsions"]))
    if pregnant and "high_fever" in all_signs:
        red.append(("R8", ["high_fever"]))
    if pregnant and "breathlessness" in all_signs:
        red.append(("R9", ["breathlessness"]))
    if pregnant and ({"water_bag_burst", "preterm_labour"} & all_signs):
        red.append(("R10", [c for c in ("water_bag_burst", "preterm_labour") if c in all_signs]))

    # --- Red, Newborn and Infant (HBNC Job Aid) ---
    if newborn and ("fever" in all_signs or "high_fever" in all_signs or temp_danger):
        red.append(("R4", ["fever"]))
    if infant and "not_feeding" in all_signs:
        red.append(("R11", ["not_feeding"]))
    if infant and "convulsions" in all_signs:
        red.append(("R12", ["convulsions"]))
    if infant and ({"fast_breathing", "chest_indrawing"} & all_signs):
        red.append(("R13", [c for c in ("fast_breathing", "chest_indrawing") if c in all_signs]))
    if infant and "lethargy" in all_signs:
        red.append(("R14", ["lethargy"]))

    # --- Amber ---
    if (f.get("iron_missed_weeks") or 0) >= THRESHOLDS["iron_missed_amber_weeks"]:
        amber.append(("A1", ["iron_missed"]))
    if f.get("vaccine_due"):
        amber.append(("A2", ["vaccine_due"]))
    if has_high_bp and not red:
        amber.append(("A3", ["high_bp"]))
    if (
        (("fever" in all_signs or "high_fever" in all_signs) and not newborn and not (pregnant and "high_fever" in all_signs))
        or ("bleeding" in all_signs and not pregnant)
    ):
        amber.append(("A4", [c for c in ("fever", "high_fever", "bleeding") if c in all_signs]))

    hits = red or amber
    level = "red" if red else "amber" if amber else "green"
    codes: list[str] = []
    for _, cs in hits:
        for c in cs:
            if c not in codes:
                codes.append(c)
    return {
        "level": level,
        "rules": [r for r, _ in hits],
        "reason_codes": codes,
        "next_visit_days": NEXT_VISIT_DAYS[level],
    }
