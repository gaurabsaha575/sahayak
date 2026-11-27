"""Risk engine. A fixed, visible list of rules, not a black box."""

RULES = [
    # (id, level, plain description)
    ("R1", "red", "High BP with swelling in pregnancy"),
    ("R2", "red", "Bleeding in pregnancy"),
    ("R3", "red", "Baby moving less in pregnancy"),
    ("R4", "red", "Fever in a newborn (under 28 days)"),
    ("R5", "red", "Severe BP (160/110 or higher) in pregnancy"),
    ("A1", "amber", "Iron tablets missed for 2 weeks or more"),
    ("A2", "amber", "Vaccine due or overdue"),
    ("A3", "amber", "High BP (alone, or in an elderly patient)"),
    ("A4", "amber", "Fever, or bleeding outside pregnancy"),
]
NEXT_VISIT_DAYS = {"red": 1, "amber": 3, "green": 14}


def assess(f: dict) -> dict:
    s = set(f.get("symptoms", []))
    cat = f.get("category", "unknown")
    pregnant = cat == "pregnant"
    newborn = cat == "infant" and f.get("child_age_days") is not None and f["child_age_days"] <= 28
    sys_, dia = f.get("bp_systolic"), f.get("bp_diastolic")

    red, amber = [], []  # (rule id, reason codes)
    if pregnant and "high_bp" in s and "swelling" in s:
        red.append(("R1", ["high_bp", "swelling"]))
    if pregnant and "bleeding" in s:
        red.append(("R2", ["bleeding"]))
    if pregnant and "reduced_movement" in s:
        red.append(("R3", ["reduced_movement"]))
    if newborn and "fever" in s:
        red.append(("R4", ["fever"]))
    if pregnant and sys_ and dia and (sys_ >= 160 or dia >= 110):
        red.append(("R5", ["high_bp"]))

    if (f.get("iron_missed_weeks") or 0) >= 2:
        amber.append(("A1", ["iron_missed"]))
    if f.get("vaccine_due"):
        amber.append(("A2", ["vaccine_due"]))
    if "high_bp" in s and not red:
        amber.append(("A3", ["high_bp"]))
    if ("fever" in s and not newborn) or ("bleeding" in s and not pregnant):
        amber.append(("A4", [c for c in ("fever", "bleeding") if c in s]))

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
