"""Doctor panel routes: specialty queue, emergency prioritization, and Sahayak ID medical history lookup."""
from fastapi import APIRouter, Depends, HTTPException

from app.models.schemas import DoctorPrescribeRequest, DoctorQueueUpdateRequest
from app.services.security import require_clinical, require_doctor
from app.services.store import DOCTOR_SPECIALTIES, store

router = APIRouter(prefix="/doctors", tags=["doctors"])


@router.get("/specialties")
def list_specialties():
    return {"specialties": DOCTOR_SPECIALTIES}


@router.get("/directory")
def list_directory(user: dict = Depends(require_clinical)):
    return {"doctors": store.list_doctors()}


@router.get("/queue")
def get_queue(
    mine: bool = True,
    priority: str | None = None,
    status: str | None = None,
    user: dict = Depends(require_doctor),
):
    doctor_id = user.get("sub") if (mine and user.get("role") == "doctor") else None
    items = store.list_doctor_queue(doctor_id=doctor_id, show_all=not mine)

    if priority in ("emergency", "routine"):
        items = [q for q in items if q.get("priority") == priority]
    if status in ("waiting", "in_consultation", "completed"):
        items = [q for q in items if q.get("status") == status]

    all_for_doc = store.list_doctor_queue(doctor_id=doctor_id, show_all=not mine)
    counts = {
        "emergency_waiting": sum(1 for q in all_for_doc if q.get("priority") == "emergency" and q.get("status") == "waiting"),
        "total_waiting": sum(1 for q in all_for_doc if q.get("status") == "waiting"),
        "in_consultation": sum(1 for q in all_for_doc if q.get("status") == "in_consultation"),
        "completed": sum(1 for q in all_for_doc if q.get("status") == "completed"),
        "total": len(all_for_doc),
    }
    return {"queue": items, "counts": counts}


@router.get("/lookup")
def lookup_patient(q: str, user: dict = Depends(require_doctor)):
    if not q or not q.strip():
        raise HTTPException(status_code=400, detail="Enter a Patient Sahayak ID, name, or phone")
    patient = store.find_patient_by_query(q)
    if not patient:
        raise HTTPException(status_code=404, detail="No patient found for that Sahayak ID")
    store.record_audit(user["sub"], user["role"], "DOCTOR_LOOKUP", patient.get("sahayak_id") or patient["id"])
    return {"patient": patient}


@router.post("/queue/{assignment_id}/update")
def update_queue_item(
    assignment_id: str,
    req: DoctorQueueUpdateRequest,
    user: dict = Depends(require_doctor),
):
    updated = store.update_doctor_queue(
        assignment_id,
        req.status,
        req.doctor_note,
        req.prescribed_medicines,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Queue assignment not found")
    store.record_audit(
        user["sub"],
        user["role"],
        "DOCTOR_CONSULT_UPDATE",
        updated.get("sahayak_id") or updated["patient_id"],
        f"Status={updated['status']}",
    )
    return {"assignment": updated}


@router.post("/patient/{patient_id}/prescribe")
def prescribe_for_patient(
    patient_id: str,
    req: DoctorPrescribeRequest,
    user: dict = Depends(require_doctor),
):
    saved = store.save_doctor_prescription(
        patient_id=patient_id,
        doctor_user=user,
        doctor_note=req.doctor_note,
        prescribed_medicines=req.prescribed_medicines,
        status=req.status,
    )
    if not saved:
        raise HTTPException(status_code=404, detail="Patient not found")
    store.record_audit(
        user["sub"],
        user["role"],
        "DOCTOR_PRESCRIPTION_SAVED",
        saved.get("sahayak_id") or patient_id,
        f"Doctor={user.get('name', user['sub'])}",
    )
    return {"assignment": saved, "patient": store.get_patient(patient_id)}
