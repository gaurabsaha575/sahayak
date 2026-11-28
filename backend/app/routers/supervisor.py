import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import Response

from app.models.schemas import AlertActionRequest, ContactResolveRequest, SosReferralRequest
from app.services import risk
from app.services.security import get_current_user, require_supervisor
from app.services.store import _today, store

router = APIRouter(prefix="/supervisor", tags=["supervisor"])


def _csv_safe(value):
    """Stop spreadsheet formula injection: cells starting with = + - @ are prefixed with a quote."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


@router.get("/alerts")
def alerts(user: dict = Depends(require_supervisor)):
    now = datetime.now(timezone.utc)
    def _enrich(a: dict) -> dict:
        overdue = False
        elapsed_mins = 0
        try:
            created = datetime.fromisoformat(a["created_at"])
            elapsed_mins = max(0, int((now - created).total_seconds() // 60))
            overdue = (not a["action_taken"]) and elapsed_mins >= 120
        except Exception:
            pass
        return {**a, "elapsed_minutes": elapsed_mins, "overdue": overdue}

    open_alerts = sorted(
        (_enrich(a) for a in store.alerts if not a["action_taken"]),
        key=lambda a: a["created_at"],
        reverse=True,
    )
    resolved_alerts = sorted(
        (_enrich(a) for a in store.alerts if a["action_taken"]),
        key=lambda a: a["created_at"],
        reverse=True,
    )
    return open_alerts + resolved_alerts


@router.post("/alerts/sos")
def create_sos_alert(req: SosReferralRequest, user: dict = Depends(get_current_user)):
    patient_id, patient_name = req.patient_id, req.patient_name
    if user.get("role") == "patient":  # patients can only raise an SOS for themselves
        patient_id, patient_name = user["sub"], user.get("name", "")
    alert = store.add_sos_alert(
        patient_id=patient_id,
        patient_name=patient_name[:80],
        village=req.village[:80],
        reason=req.reason[:200],
        helpline=req.helpline[:20],
    )
    store.record_audit(user["sub"], user["role"], "SOS_ALERT", alert["id"], f"Helpline={req.helpline}")
    return alert


@router.post("/alerts/{aid}/action")
def action(aid: str, req: AlertActionRequest | None = Body(default=None), user: dict = Depends(require_supervisor)):
    a = store.take_action(aid, note=req.note if req else None)
    if not a:
        raise HTTPException(404, "Alert not found")
    store.record_audit(user["sub"], user["role"], "ALERT_ACTION", aid, "Resolved")
    return a


@router.get("/summary")
def summary(user: dict = Depends(require_supervisor)):
    today = _today()
    month = today.strftime("%Y-%m")
    visits = [v for v in store.visits if v["date"].startswith(month)]
    patients = list(store.patients.values())
    now = datetime.now(timezone.utc)
    overdue_count = 0
    for a in store.alerts:
        if not a["action_taken"]:
            try:
                if (now - datetime.fromisoformat(a["created_at"])).total_seconds() >= 7200:
                    overdue_count += 1
            except Exception:
                pass
    return {
        "month": month,
        "total_patients": len(patients),
        "total_visits": len(visits),
        "high_risk_patients": sum(p["risk"]["level"] == "red" for p in patients),
        "amber_patients": sum(p["risk"]["level"] == "amber" for p in patients),
        "open_alerts": sum(not a["action_taken"] for a in store.alerts),
        "overdue_alerts": overdue_count,
        "vaccines_due": sum(bool(p.get("vaccine_due")) for p in patients),
        "vaccines_done": sum(v["vaccine_given"] for v in visits),
        "note": "Seed history is demo data.",
    }


@router.get("/team")
def team_overview(user: dict = Depends(require_supervisor)):
    patients = list(store.patients.values())
    villages = sorted({p.get("village", "—") for p in patients if p.get("village")})
    workers = [
        {
            "id": "asha_anitha",
            "name": "Anitha Rao",
            "sector": "Hosahalli & Kanakapura Road",
            "phone": "+91 98450 10001",
            "villages": villages,
            "patients_assigned": len(patients),
            "high_risk_cases": sum(p["risk"]["level"] == "red" for p in patients),
            "visits_logged": len(store.visits),
            "status": "Active",
        }
    ]
    return {"workers": workers, "villages": villages}


@router.get("/audit")
def audit_log(user: dict = Depends(require_supervisor)):
    return {"entries": store.list_audit(limit=100)}


@router.get("/export")
def export_rch_csv(user: dict = Depends(require_supervisor)):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Patient ID", "Name", "Category", "Age", "Pregnancy Month",
        "Village", "Risk Level", "BP Systolic", "BP Diastolic",
        "Iron Missed Weeks", "Vaccine Due", "Last Visit", "Next Visit",
    ])
    for p in store.list_patients():
        writer.writerow([_csv_safe(v) for v in (
            p["id"], p["name"], p["category"], p.get("age") or "",
            p.get("pregnancy_month") or "", p.get("village", ""),
            p["risk"]["level"], p.get("bp_systolic") or "", p.get("bp_diastolic") or "",
            p.get("iron_missed_weeks") or 0, "Yes" if p.get("vaccine_due") else "No",
            p.get("last_visit", ""), p.get("next_visit", ""),
        )])
    store.record_audit(user["sub"], user["role"], "EXPORT_RCH_CSV", "patients")
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="sahayak-rch-{_today().isoformat()}.csv"'},
    )


@router.get("/messages")
def list_contact_messages(user: dict = Depends(require_supervisor)):
    msgs = sorted(
        store.contact_messages,
        key=lambda m: (0 if m.get("status") == "open" else 1, -(datetime.fromisoformat(m["created_at"]).timestamp() if m.get("created_at") else 0)),
    )
    return {"messages": msgs, "open_count": sum(1 for m in msgs if m.get("status") == "open")}


@router.post("/messages/{msg_id}/resolve")
def resolve_contact_message(
    msg_id: str,
    req: ContactResolveRequest | None = Body(default=None),
    user: dict = Depends(require_supervisor),
):
    m = store.resolve_contact_message(
        msg_id,
        reply=req.reply if req else "",
        resolved_by=user.get("name") or "PHC Admin",
    )
    if not m:
        raise HTTPException(404, "Message not found")
    store.record_audit(user["sub"], user["role"], "CONTACT_RESOLVED", msg_id, m.get("sahayak_id", ""))
    return m


@router.get("/accounts")
def list_registered_accounts(user: dict = Depends(require_supervisor)):
    accounts = store.list_all_accounts()
    return {"accounts": accounts, "total": len(accounts)}


@router.get("/rules")
def list_rules(user: dict = Depends(get_current_user)):
    return {
        "version": risk.PROTOCOLS["version"],
        "reviewed_by": risk.PROTOCOLS["reviewed_by"],
        "rules": risk.RULE_DETAILS,
        "next_visit_days": risk.NEXT_VISIT_DAYS,
    }
