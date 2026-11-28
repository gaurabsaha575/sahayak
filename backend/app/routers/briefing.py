from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from app.services.i18n import t, t_roman
from app.services.security import require_staff
from app.services.store import _today, store

router = APIRouter(tags=["briefing"], dependencies=[Depends(require_staff)])


def _build_text(due: list[dict], vaccine: list[str], red: list[str], lang: str, roman: bool = False) -> str:
    fn = t_roman if roman else t
    parts = [fn("good_morning", lang)]
    parts.append(fn("visits_today", lang, n=len(due)) if due else fn("no_visits", lang))
    if vaccine:
        parts.append(fn("vaccine_for", lang, names=", ".join(vaccine)))
    if red:
        parts.append(fn("red_case", lang, names=", ".join(red)))
    return " ".join(parts)


@router.get("/briefing")
def briefing(language: str = "en"):
    today = _today().isoformat()
    due = [p for p in store.list_patients() if p["next_visit"] <= today]
    vaccine = [p["name"] for p in due if p.get("vaccine_due")]
    red = [p["name"] for p in due if p["risk"]["level"] == "red"]
    amber = [p["name"] for p in due if p["risk"]["level"] == "amber"]
    green = [p["name"] for p in due if p["risk"]["level"] == "green"]
    return {
        "text": _build_text(due, vaccine, red, language),
        "text_en": _build_text(due, vaccine, red, "en"),
        "text_roman": _build_text(due, vaccine, red, language, roman=True),
        "listener_language": language,
        "visits": due,
        "vaccine_due": vaccine,
        "red_cases": red,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "counts": {
            "total": len(due),
            "red": len(red),
            "amber": len(amber),
            "green": len(green),
            "vaccine_due": len(vaccine),
        },
    }
