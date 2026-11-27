from datetime import date

from fastapi import APIRouter, Body, HTTPException

from app.models.schemas import AlertActionRequest, SosReferralRequest
from app.services import risk
from app.services.store import store

router = APIRouter(prefix="/supervisor", tags=["supervisor"])


@router.get("/alerts")
def alerts():
    # Open alerts first, newest first within each group.
    open_alerts = sorted(
        (a for a in store.alerts if not a["action_taken"]),
        key=lambda a: a["created_at"],
        reverse=True,
    )
    resolved_alerts = sorted(
        (a for a in store.alerts if a["action_taken"]),
        key=lambda a: a["created_at"],
        reverse=True,
    )
    return open_alerts + resolved_alerts


@router.post("/alerts/sos")
def create_sos_alert(req: SosReferralRequest):
    return store.add_sos_alert(
        patient_id=req.patient_id,
        patient_name=req.patient_name,
        village=req.village,
        reason=req.reason,
        helpline=req.helpline,
    )


@router.post("/alerts/{aid}/action")
def action(aid: str, req: AlertActionRequest | None = Body(default=None)):
    a = store.take_action(aid, note=req.note if req else None)
    if not a:
        raise HTTPException(404, "Alert not found")
    return a


@router.get("/summary")
def summary():
    month = date.today().strftime("%Y-%m")
    visits = [v for v in store.visits if v["date"].startswith(month)]
    patients = list(store.patients.values())
    return {
        "month": month,
        "total_visits": len(visits),
        "high_risk_patients": sum(p["risk"]["level"] == "red" for p in patients),
        "open_alerts": sum(not a["action_taken"] for a in store.alerts),
        "vaccines_due": sum(bool(p.get("vaccine_due")) for p in patients),
        "vaccines_done": sum(v["vaccine_given"] for v in visits),
        "note": "Seed history is demo data.",
    }


@router.get("/rules")
def list_rules():
    return {
        "rules": [{"id": rid, "level": lvl, "description": desc} for rid, lvl, desc in risk.RULES],
        "next_visit_days": risk.NEXT_VISIT_DAYS,
    }
