from fastapi import APIRouter, Depends, HTTPException

from app.models.schemas import CreatePatientRequest, PatientCheckinRequest
from app.services import care_plan, narration
from app.services.security import get_current_user, require_clinical, require_staff, require_supervisor
from app.services.store import store

router = APIRouter(prefix="/patients", tags=["patients"])


def _assert_patient_access(pid: str, user: dict):
    if user.get("role") == "patient" and user.get("sub") != pid:
        raise HTTPException(status_code=403, detail="Patients can only access their own record")


@router.get("")
def list_patients(user: dict = Depends(require_clinical)):
    return store.list_patients()


@router.post("")
def create_patient(req: CreatePatientRequest, user: dict = Depends(require_staff)):
    if not req.name.strip():
        raise HTTPException(400, "Patient name is required")
    created = store.create_patient(req.model_dump())
    store.record_audit(user["sub"], user["role"], "CREATE_PATIENT", created["id"], f"Category={created['category']}")
    return created


@router.get("/{pid}")
def get_patient(pid: str, user: dict = Depends(get_current_user)):
    _assert_patient_access(pid, user)
    p = store.get_patient(pid)
    if not p:
        raise HTTPException(404, "Patient not found")
    return p


@router.post("/{pid}/checkin")
def checkin_patient(pid: str, req: PatientCheckinRequest, user: dict = Depends(get_current_user)):
    _assert_patient_access(pid, user)
    updated = store.patient_checkin(
        pid,
        iron_taken=req.iron_taken,
        symptoms=req.symptoms,
        note=req.note,
    )
    if not updated:
        raise HTTPException(404, "Patient not found")
    store.record_audit(user["sub"], user["role"], "PATIENT_CHECKIN", pid, f"Risk={updated['risk']['level']}")
    plan = care_plan.generate_care_plan(updated, updated["risk"], req.language)
    return {
        "patient": updated,
        "guidance": narration.risk_message(updated["risk"], req.language),
        "care_plan": plan,
    }


@router.delete("/{pid}")
def delete_patient(pid: str, user: dict = Depends(require_supervisor)):
    if not store.delete_patient(pid):
        raise HTTPException(404, "Patient not found")
    store.record_audit(user["sub"], user["role"], "DELETE_PATIENT", pid, "Deleted by supervisor")
    return {"deleted": pid}
