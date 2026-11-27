"""Builds the short sentences the app speaks and shows."""
from app.services import i18n
from app.services.i18n import t, label


def _who(f: dict, lang: str) -> str:
    name = f.get("patient_name") or "?"
    if f.get("category") == "pregnant" and f.get("pregnancy_month"):
        return f"{name}, " + t("months_pregnant", lang, n=f["pregnancy_month"])
    if f.get("category") == "infant" and f.get("child_age_days") is not None:
        d = f["child_age_days"]
        return f"{name}, " + (t("days_old", lang, n=d) if d < 60 else t("months_old", lang, n=round(d / 30)))
    return name


def summary(f: dict, lang: str = "en") -> str:
    """One short readback line, e.g. 'Lakshmi, 7 months pregnant. high BP, swelling.'"""
    parts = [_who(f, lang)]
    codes = list(f.get("symptoms", []))
    if (f.get("iron_missed_weeks") or 0) >= 1:
        codes.append("iron_missed")
    if f.get("vaccine_due"):
        codes.append("vaccine_due")
    if codes:
        parts.append(", ".join(label(c, lang) for c in codes))
    return ". ".join(parts) + "."


def risk_message(risk: dict, lang: str = "en") -> str:
    if risk["level"] == "green":
        return t("green", lang)
    reasons = ", ".join(label(c, lang) for c in risk["reason_codes"])
    return f"{t(risk['level'], lang)} {reasons}."


def reason_text(risk: dict, lang: str = "en") -> str:
    return ", ".join(label(c, lang) for c in risk["reason_codes"])


def ask_for(missing: list[str], lang: str = "en") -> str | None:
    """Ask one question at a time."""
    if not missing:
        return None
    return t("ask_name" if missing[0] == "patient_name" else "ask_month", lang)
