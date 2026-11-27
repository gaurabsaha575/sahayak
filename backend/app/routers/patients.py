from fastapi import APIRouter, HTTPException

from app.models.schemas import CreatePatientRequest, PatientCheckinRequest
from app.services import narration, prescription
from app.services.store import store

router = APIRouter(prefix="/patients", tags=["patients"])


@router.get("")
def list_patients():
    return store.list_patients()


@router.post("")
def create_patient(req: CreatePatientRequest):
    if not req.name.strip():
        raise HTTPException(400, "Patient name is required")
    return store.create_patient(req.model_dump())


@router.get("/{pid}")
def get_patient(pid: str):
    p = store.get_patient(pid)
    if not p:
        raise HTTPException(404, "Patient not found")
    return p


@router.post("/{pid}/checkin")
def checkin_patient(pid: str, req: PatientCheckinRequest):
    updated = store.patient_checkin(
        pid,
        iron_taken=req.iron_taken,
        symptoms=req.symptoms,
        note=req.note,
    )
    if not updated:
        raise HTTPException(404, "Patient not found")
    rx = prescription.generate_prescription(updated, updated["risk"], req.language)
    return {
        "patient": updated,
        "guidance": narration.risk_message(updated["risk"], req.language),
        "prescription": rx,
    }


@router.delete("/{pid}")
def delete_patient(pid: str):
    if not store.delete_patient(pid):
        raise HTTPException(404, "Patient not found")
    return {"deleted": pid}
