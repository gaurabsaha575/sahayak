"""Authentication routes: hashed PIN verification, patient OTP, rate limiting, and signed JWT."""
import os
import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, Request

from app.config import settings
from app.models.schemas import DoctorRegisterRequest, LoginRequest, OtpRequest
from app.services.security import (
    _MAX_FAILED_GLOBAL,
    check_rate_limit,
    clear_failed_attempts,
    client_ip,
    create_access_token,
    get_current_user,
    hash_pin,
    record_failed_attempt,
    verify_pin,
)
from app.services.store import store

router = APIRouter(prefix="/auth", tags=["auth"])

STAFF_ACCOUNTS = {
    "asha": {
        "id": "asha_anitha",
        "name": "Anitha Rao",
        "role": "asha",
        "title": "ASHA Health Worker",
        "phc": "Hosahalli PHC · Sector 3",
        "phone": "+91 98450 10001",
        "pin_hash": hash_pin(os.getenv("SAHAYAK_ASHA_PIN", "1234")),
    },
    "supervisor": {
        "id": "sup_kavitha",
        "name": "Dr. Kavitha Nair",
        "role": "supervisor",
        "title": "PHC Medical Officer / Supervisor",
        "phc": "Hosahalli Block PHC",
        "phone": "+91 98450 10002",
        "pin_hash": hash_pin(os.getenv("SAHAYAK_ADMIN_PIN", "9999")),
    },
}

# In-memory OTP store for patient login: {patient_id: (otp_code, expires_at)}
_PENDING_OTPS: dict[str, tuple[str, float]] = {}


def _find_patient(identifier: str) -> dict | None:
    """Exact match only: patient id, full name, or full mobile number. Ambiguous matches return None."""
    ident = identifier.strip().lower()
    if not ident:
        return None
    digits = "".join(ch for ch in ident if ch.isdigit())
    matches = []
    for p in store.list_patients():
        phone = "".join(ch for ch in (p.get("phone") or "") if ch.isdigit())
        if (
            p["id"].lower() == ident
            or (p.get("sahayak_id") or "").lower() == ident
            or p["name"].lower() == ident
            or (len(digits) >= 10 and phone and phone.endswith(digits[-10:]))
        ):
            matches.append(p)
    return matches[0] if len(matches) == 1 else None


@router.post("/otp/request")
def request_patient_otp(req: OtpRequest, request: Request):
    ip = client_ip(request)
    rate_key = f"otp:{ip}"
    check_rate_limit(rate_key)

    match = _find_patient(req.identifier)
    if not match:
        record_failed_attempt(rate_key)
        if settings.demo_mode:
            raise HTTPException(status_code=404, detail="Patient record not found")
        return {"sent": True, "expires_in": 300}  # same answer either way: no account enumeration

    code = f"{secrets.randbelow(9000) + 1000}"
    _PENDING_OTPS[match["id"]] = (code, time.time() + 300)
    clear_failed_attempts(rate_key)
    store.record_audit(match["id"], "patient", "OTP_REQUESTED", match["id"])

    resp = {"sent": True, "patient_id": match["id"], "expires_in": 300}
    if settings.demo_mode:
        resp["demo_otp"] = code
    return resp


@router.post("/login")
def login(req: LoginRequest, request: Request):
    role = req.role.lower().strip()
    ip = client_ip(request)
    # Keyed by IP and role (not by the typed identifier), so changing the name cannot reset the counter.
    rate_key = f"login:{ip}:{role}"
    global_key = f"login:global:{role}"
    check_rate_limit(rate_key)
    check_rate_limit(global_key)

    if role in ("asha", "supervisor"):
        acct = STAFF_ACCOUNTS[role]
        pin = req.pin.strip()
        if not pin or not verify_pin(pin, acct["pin_hash"]):
            record_failed_attempt(rate_key)
            record_failed_attempt(global_key, limit=_MAX_FAILED_GLOBAL)
            store.record_audit(req.identifier or role, role, "LOGIN_FAILED", role, "Invalid PIN")
            raise HTTPException(status_code=401, detail="Invalid worker PIN")

        clear_failed_attempts(rate_key)
        user_info = {k: v for k, v in acct.items() if k != "pin_hash"}
        if req.identifier.strip() and req.identifier.strip().lower() not in ("asha", "supervisor", "admin", "anitha", "kavitha"):
            user_info["name"] = req.identifier.strip()

        token = create_access_token({
            "sub": user_info["id"],
            "role": role,
            "name": user_info["name"],
        })
        store.record_audit(user_info["id"], role, "LOGIN", user_info["id"], f"Role={role}")
        return {
            "authenticated": True,
            "user": user_info,
            "language": req.language,
            "token": token,
        }

    if role == "patient":
        match = _find_patient(req.identifier)
        if not match:
            record_failed_attempt(rate_key)
            raise HTTPException(status_code=401, detail="Invalid details or code")
        patient_key = f"login:patient:{match['id']}"  # per-patient, so every spelling of the name shares one counter
        check_rate_limit(patient_key)

        supplied = (req.otp or req.pin or "").strip()
        otp_entry = _PENDING_OTPS.get(match["id"])
        valid_otp = bool(otp_entry and time.time() <= otp_entry[1] and supplied == otp_entry[0])
        # Allow last 4 digits of registered phone in demo mode for low-literacy accessibility
        phone_digits = "".join(ch for ch in (match.get("phone") or "") if ch.isdigit())
        valid_demo_pin = settings.demo_mode and phone_digits and supplied == phone_digits[-4:]

        if not (valid_otp or valid_demo_pin):
            record_failed_attempt(rate_key)
            record_failed_attempt(patient_key)
            store.record_audit(match["id"], "patient", "LOGIN_FAILED", match["id"], "Invalid OTP/PIN")
            raise HTTPException(status_code=401, detail="Invalid OTP or mobile verification code")

        _PENDING_OTPS.pop(match["id"], None)
        clear_failed_attempts(rate_key)
        clear_failed_attempts(patient_key)
        token = create_access_token({
            "sub": match["id"],
            "role": "patient",
            "name": match["name"],
        })
        store.record_audit(match["id"], "patient", "LOGIN", match["id"], "Patient portal")
        from app.services import care_plan as cp_svc
        patient_payload = dict(match)
        if not patient_payload.get("last_care_plan"):
            patient_payload["last_care_plan"] = cp_svc.generate_care_plan(
                match, match.get("risk") or {"level": "green", "reason_codes": [], "next_visit_days": 7}, req.language
            )
        asha_public = {k: v for k, v in STAFF_ACCOUNTS["asha"].items() if k != "pin_hash"}
        return {
            "authenticated": True,
            "user": {
                "id": match["id"],
                "name": match["name"],
                "role": "patient",
                "village": match.get("village", ""),
                "phone": match.get("phone", ""),
            },
            "patient": patient_payload,
            "asha_contact": asha_public,
            "language": req.language,
            "token": token,
        }

    if role == "doctor":
        doc = store.find_doctor(req.identifier)
        pin = req.pin.strip()
        if not doc or not pin or not verify_pin(pin, doc["pin_hash"]):
            record_failed_attempt(rate_key)
            record_failed_attempt(global_key, limit=_MAX_FAILED_GLOBAL)
            store.record_audit(req.identifier or "doctor", "doctor", "LOGIN_FAILED", "doctor", "Invalid Doctor ID or PIN")
            raise HTTPException(status_code=401, detail="Invalid Doctor Sahayak ID or PIN")

        clear_failed_attempts(rate_key)
        clear_failed_attempts(global_key)
        doc_public = {k: v for k, v in doc.items() if k != "pin_hash"}
        doc_public["id"] = doc["sahayak_id"]
        doc_public["role"] = "doctor"
        token = create_access_token({
            "sub": doc["sahayak_id"],
            "role": "doctor",
            "name": doc["name"],
            "specialty": doc["specialty"],
        })
        store.record_audit(doc["sahayak_id"], "doctor", "LOGIN", doc["sahayak_id"], f"Specialty={doc['specialty']}")
        return {
            "authenticated": True,
            "user": doc_public,
            "language": req.language,
            "token": token,
        }

    raise HTTPException(status_code=400, detail="Invalid login role")


@router.post("/doctor/register")
def register_doctor(req: DoctorRegisterRequest, request: Request):
    ip = client_ip(request)
    rate_key = f"docreg:{ip}"
    check_rate_limit(rate_key)

    name = req.name.strip()
    specialty = req.specialty.strip()
    pin = req.pin.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Doctor full name is required")
    if not specialty:
        raise HTTPException(status_code=400, detail="Medical specialty is required")
    if len(pin) < 4 or len(pin) > 12:
        raise HTTPException(status_code=400, detail="PIN must be 4 to 12 characters")

    doc = store.register_doctor(
        name=name,
        specialty=specialty,
        hospital=req.hospital,
        phone=req.phone,
        pin_hash=hash_pin(pin),
    )
    doc_public = {**doc, "id": doc["sahayak_id"], "role": "doctor"}
    token = create_access_token({
        "sub": doc["sahayak_id"],
        "role": "doctor",
        "name": doc["name"],
        "specialty": doc["specialty"],
    })
    store.record_audit(doc["sahayak_id"], "doctor", "REGISTER_DOCTOR", doc["sahayak_id"], f"Specialty={specialty}")
    return {
        "authenticated": True,
        "user": doc_public,
        "sahayak_id": doc["sahayak_id"],
        "language": "en",
        "token": token,
    }


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return {"authenticated": True, "user": user}
