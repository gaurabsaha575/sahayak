from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from app.models.schemas import (
    CarePlanPreviewRequest,
    ConfirmRequest,
    CorrectRequest,
    ExtractRequest,
    SyncBatchRequest,
)
from app.services import care_plan, extractor, i18n, narration, risk
from app.services.security import require_staff
from app.services.store import store

router = APIRouter(prefix="/visits", tags=["visits"], dependencies=[Depends(require_staff)])

DEMO_TRANSCRIPT = "Lakshmi, seven months, BP jaasti ide, feet swelling, iron tablet two weeks nahi"


def _package(fields: dict, lang: str, low_confidence: bool = False) -> dict:
    r = risk.assess(fields)
    missing = extractor.missing_fields(fields)
    ask = narration.ask_for(missing, lang)
    summary = narration.summary(fields, lang)
    readback = i18n.t("not_heard", lang) if low_confidence else f"{summary} {i18n.t('confirm_q', lang)}"
    plan = care_plan.generate_care_plan(fields, r, lang)
    return {
        "fields": fields,
        "risk": r,
        "summary": summary,
        "readback": readback,
        "alert_text": narration.risk_message(r, lang),
        "reason": narration.reason_text(r, lang),
        "missing": missing,
        "ask": ask,
        "low_confidence": low_confidence,
        "engine": "rule-based",
        "care_plan": plan,
    }


@router.get("/demo")
def demo_visit():
    return {"transcript": DEMO_TRANSCRIPT, "language": "kn"}


@router.post("/extract")
def extract(req: ExtractRequest):
    fields = extractor.extract(req.transcript, list(store.patients.values()))
    low = fields.pop("low_confidence")
    return _package(fields, req.language, low)


@router.post("/correct")
def correct(req: CorrectRequest):
    fields = extractor.merge_correction(req.fields, req.correction, list(store.patients.values()))
    return _package(fields, req.language)


@router.post("/care-plan")
def preview_care_plan(req: CarePlanPreviewRequest):
    if req.fields:
        fields = req.fields
    else:
        fields = extractor.extract(req.transcript, list(store.patients.values()))
        fields.pop("low_confidence", None)
    r = risk.assess(fields)
    return {
        "fields": fields,
        "risk": r,
        "care_plan": care_plan.generate_care_plan(fields, r, req.language),
    }


@router.post("/confirm")
def confirm(req: ConfirmRequest, user: dict = Depends(require_staff)):
    plan = req.care_plan or care_plan.generate_care_plan(
        req.fields, risk.assess(req.fields), req.language
    )
    patient = store.save_visit(
        req.fields,
        transcript=req.transcript,
        village=req.village,
        phone=req.phone,
        care_plan=plan,
    )
    store.record_audit(user["sub"], user["role"], "CONFIRM_VISIT", patient["id"], f"Risk={patient['risk']['level']}")
    return {
        "patient": patient,
        "alert_text": narration.risk_message(patient["risk"], req.language),
        "reason": narration.reason_text(patient["risk"], req.language),
        "care_plan": plan,
    }


@router.post("/sync")
def sync_offline_batch(req: SyncBatchRequest, user: dict = Depends(require_staff)):
    results = []
    for op in req.operations:
        existing = store.is_op_processed(op.id)
        if existing:
            results.append(existing)
            continue

        if op.type == "confirm_visit":
            fields = op.payload.get("fields", {})
            patient = store.save_visit(
                fields,
                transcript=op.payload.get("transcript"),
                village=op.payload.get("village"),
                phone=op.payload.get("phone"),
                care_plan=op.payload.get("care_plan"),
            )
            res = {"id": op.id, "status": "synced", "patient_id": patient["id"]}
            store.mark_op_processed(op.id, res)
            results.append(res)
        elif op.type == "alert_action":
            aid = op.payload.get("alert_id", "")
            updated = store.take_action(aid, note=op.payload.get("note"))
            res = {"id": op.id, "status": "synced" if updated else "skipped"}
            if updated:
                store.mark_op_processed(op.id, res)
            results.append(res)
        elif op.type == "sos_referral":
            alert = store.add_sos_alert(
                patient_id=op.payload.get("patient_id"),
                patient_name=op.payload.get("patient_name", ""),
                village=op.payload.get("village", ""),
                reason=op.payload.get("reason", "Urgent medical referral"),
                helpline=op.payload.get("helpline", "108"),
            )
            res = {"id": op.id, "status": "synced", "alert_id": alert["id"]}
            store.mark_op_processed(op.id, res)
            results.append(res)
        else:
            results.append({"id": op.id, "status": "ignored"})
    store.record_audit(user["sub"], user["role"], "OFFLINE_SYNC", f"{len(results)} ops")
    return {
        "synced": sum(1 for r in results if r["status"] in ("synced", "duplicate")),
        "results": results,
        "server_time": datetime.now(timezone.utc).isoformat(),
    }
