"""Authentication routes: registration, hashed PINs, 6-digit Phone OTP, Google OAuth verification, rate limiting, and signed JWT."""
import hmac
import json
import os
import re
import secrets
import time
import urllib.parse
import urllib.request

from fastapi import APIRouter, Depends, HTTPException, Request

from app.config import settings
from app.models.schemas import (
    DoctorRegisterRequest,
    GoogleAuthRequest,
    LoginRequest,
    OtpRequest,
    RegisterAccountRequest,
)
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

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_VALID_ROLES = ("asha", "doctor", "supervisor", "patient")

# In-memory hashed OTP store keyed by "{role}:{account_id}":
# {"otp_hash": str, "expires_at": float, "attempts": int}
_PENDING_OTPS: dict[str, dict] = {}


def _find_account(role: str, identifier: str) -> dict | None:
    if role in ("asha", "supervisor"):
        return store.find_staff_user(role, identifier)
    if role == "doctor":
        return store.find_doctor(identifier)
    if role == "patient":
        return store.find_patient_auth(identifier)
    return None


def _account_key(role: str, account: dict) -> str:
    return account.get("sahayak_id") or account.get("id") or ""


def _build_auth_response(role: str, account: dict, language: str = "en") -> dict:
    sahayak_id = account.get("sahayak_id") or account.get("id")
    if role == "patient":
        from app.services import care_plan as cp_svc

        patient_payload = dict(account)
        patient_payload.pop("pin_hash", None)
        if not patient_payload.get("last_care_plan"):
            patient_payload["last_care_plan"] = cp_svc.generate_care_plan(
                patient_payload,
                patient_payload.get("risk") or {"level": "green", "reason_codes": [], "next_visit_days": 7},
                language,
            )
        asha_acct = store.find_staff_user("asha", "SHK-A-1001") or {}
        asha_public = {k: v for k, v in asha_acct.items() if k != "pin_hash"}
        user_info = {
            "id": account["id"],
            "sahayak_id": sahayak_id,
            "name": account["name"],
            "role": "patient",
            "village": account.get("village", ""),
            "phone": account.get("phone", ""),
            "email": account.get("email", ""),
        }
        token = create_access_token({
            "sub": account["id"],
            "sahayak_id": sahayak_id,
            "role": "patient",
            "name": account["name"],
        })
        return {
            "authenticated": True,
            "sahayak_id": sahayak_id,
            "user": user_info,
            "patient": patient_payload,
            "asha_contact": asha_public,
            "language": language,
            "token": token,
        }

    user_info = {k: v for k, v in account.items() if k != "pin_hash"}
    user_info["role"] = role
    user_info["sahayak_id"] = sahayak_id
    if role == "doctor":
        user_info["id"] = sahayak_id
    token_claims = {
        "sub": user_info.get("id") or sahayak_id,
        "sahayak_id": sahayak_id,
        "role": role,
        "name": user_info["name"],
    }
    if role == "doctor":
        token_claims["specialty"] = user_info.get("specialty", "")
    token = create_access_token(token_claims)
    return {
        "authenticated": True,
        "sahayak_id": sahayak_id,
        "user": user_info,
        "language": language,
        "token": token,
    }


def _verify_otp_for_account(role: str, account: dict, supplied_otp: str) -> bool:
    otp_key = f"{role}:{_account_key(role, account)}"
    entry = _PENDING_OTPS.get(otp_key)
    if not entry:
        return False
    if time.time() > entry["expires_at"]:
        _PENDING_OTPS.pop(otp_key, None)
        return False
    if entry["attempts"] >= 5:
        _PENDING_OTPS.pop(otp_key, None)
        return False
    entry["attempts"] += 1
    if verify_pin(supplied_otp, entry["otp_hash"]):
        _PENDING_OTPS.pop(otp_key, None)
        return True
    if entry["attempts"] >= 5:
        _PENDING_OTPS.pop(otp_key, None)
    return False


def _verify_google_id_token(credential: str) -> dict:
    """Verify Google ID token server-side via Google's tokeninfo endpoint."""
    if not settings.google_client_id:
        raise HTTPException(
            status_code=503,
            detail="Google Sign-In is not configured on this server (missing SAHAYAK_GOOGLE_CLIENT_ID).",
        )
    if not credential or len(credential) < 20:
        raise HTTPException(status_code=400, detail="Missing Google credential token")
    try:
        q = urllib.parse.urlencode({"id_token": credential})
        url = f"https://oauth2.googleapis.com/tokeninfo?{q}"
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=5.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Could not verify Google token")

    if data.get("aud") != settings.google_client_id:
        raise HTTPException(status_code=401, detail="Google token audience mismatch")
    if data.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid Google token issuer")
    if str(data.get("email_verified", "")).lower() != "true":
        raise HTTPException(status_code=401, detail="Google email is not verified")
    try:
        if int(data.get("exp", 0)) < int(time.time()):
            raise HTTPException(status_code=401, detail="Google token has expired")
    except (TypeError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid Google token expiry")

    email = (data.get("email") or "").strip().lower()
    sub = (data.get("sub") or "").strip()
    if not email or not sub:
        raise HTTPException(status_code=401, detail="Incomplete Google profile")
    return {
        "sub": sub,
        "email": email,
        "name": (data.get("name") or email.split("@")[0]).strip(),
    }


def _check_admin_code(supplied: str, ip: str):
    expected = settings.admin_invite_code
    if not supplied or not hmac.compare_digest(supplied.strip(), expected):
        record_failed_attempt(f"admin_reg:{ip}")
        raise HTTPException(
            status_code=403,
            detail="Valid PHC Admin authorization code is required to create an Admin account",
        )


@router.get("/config")
def auth_config():
    """Public auth capabilities so the frontend knows if Google Sign-In and Demo mode are enabled."""
    return {
        "demo_mode": settings.demo_mode,
        "google_enabled": bool(settings.google_client_id),
        "google_client_id": settings.google_client_id,
    }


@router.post("/otp/request")
def request_otp(req: OtpRequest, request: Request):
    role = (req.role or "patient").lower().strip()
    if role not in _VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    ip = client_ip(request)
    rate_key = f"otp:{ip}"
    check_rate_limit(rate_key)

    match = _find_account(role, req.identifier)
    if not match:
        record_failed_attempt(rate_key)
        if settings.demo_mode:
            raise HTTPException(status_code=404, detail=f"No {role} account found for that phone or Sahayak ID")
        return {"sent": True, "expires_in": 300}

    code = f"{secrets.randbelow(900000) + 100000}"
    acct_id = _account_key(role, match)
    _PENDING_OTPS[f"{role}:{acct_id}"] = {
        "otp_hash": hash_pin(code),
        "expires_at": time.time() + 300,
        "attempts": 0,
    }
    clear_failed_attempts(rate_key)
    store.record_audit(acct_id, role, "OTP_REQUESTED", acct_id, f"Role={role}")

    resp = {"sent": True, "account_id": acct_id, "expires_in": 300}
    if settings.demo_mode:
        resp["demo_otp"] = code
    return resp


@router.post("/register")
def register_account(req: RegisterAccountRequest, request: Request):
    role = req.role.lower().strip()
    if role not in _VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    ip = client_ip(request)
    rate_key = f"reg:{ip}"
    check_rate_limit(rate_key)
    if role == "supervisor":
        check_rate_limit(f"admin_reg:{ip}")

    name = req.name.strip()
    phone = req.phone.strip()
    email = req.email.strip().lower()
    pin = req.pin.strip()

    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Full name is required (min 2 characters)")
    if len(pin) < 4 or len(pin) > 32:
        raise HTTPException(status_code=400, detail="PIN / Password must be 4 to 32 characters")

    phone_digits = "".join(ch for ch in phone if ch.isdigit())
    if not phone_digits and not email:
        raise HTTPException(status_code=400, detail="Phone number or email address is required")
    if phone_digits and len(phone_digits) < 10:
        raise HTTPException(status_code=400, detail="Enter a valid 10-digit mobile number")
    if email and not _EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid email address")

    if role == "supervisor":
        _check_admin_code(req.admin_code, ip)

    pin_hash = hash_pin(pin)
    try:
        if role == "doctor":
            if not req.specialty.strip():
                raise HTTPException(status_code=400, detail="Medical specialty is required")
            created = store.register_doctor(
                name=name,
                specialty=req.specialty,
                hospital=req.hospital,
                phone=phone,
                pin_hash=pin_hash,
                email=email,
            )
        elif role in ("asha", "supervisor"):
            created = store.register_staff_user(
                role=role,
                name=name,
                phone=phone,
                pin_hash=pin_hash,
                email=email,
                hospital=req.hospital,
            )
        else:
            created = store.register_patient_account(
                name=name,
                phone=phone,
                pin_hash=pin_hash,
                village=req.village,
                category=req.category,
                age=req.age,
                email=email,
            )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc))

    sid = created.get("sahayak_id") or created.get("id")
    store.record_audit(sid, role, "REGISTER_ACCOUNT", sid, f"Role={role}")
    return _build_auth_response(role, created, req.language)


@router.post("/google")
def google_auth(req: GoogleAuthRequest, request: Request):
    role = req.role.lower().strip()
    if role not in _VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")

    ip = client_ip(request)
    rate_key = f"google:{ip}"
    check_rate_limit(rate_key)

    guser = _verify_google_id_token(req.credential)
    match = _find_account(role, guser["sub"]) or _find_account(role, guser["email"])

    if not match:
        if role == "supervisor":
            check_rate_limit(f"admin_reg:{ip}")
            _check_admin_code(req.admin_code, ip)

        random_pin_hash = hash_pin(secrets.token_urlsafe(24))
        try:
            if role == "doctor":
                match = store.register_doctor(
                    name=guser["name"],
                    specialty=req.specialty or "General & Emergency Medicine",
                    hospital=req.hospital,
                    phone=req.phone,
                    pin_hash=random_pin_hash,
                    email=guser["email"],
                    google_sub=guser["sub"],
                )
            elif role in ("asha", "supervisor"):
                match = store.register_staff_user(
                    role=role,
                    name=guser["name"],
                    phone=req.phone,
                    pin_hash=random_pin_hash,
                    email=guser["email"],
                    google_sub=guser["sub"],
                    hospital=req.hospital,
                )
            else:
                match = store.register_patient_account(
                    name=guser["name"],
                    phone=req.phone,
                    pin_hash=random_pin_hash,
                    email=guser["email"],
                    google_sub=guser["sub"],
                )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc))
        sid = _account_key(role, match)
        store.record_audit(sid, role, "GOOGLE_REGISTER", sid, f"Role={role}")
    else:
        sid = _account_key(role, match)
        store.record_audit(sid, role, "GOOGLE_LOGIN", sid, f"Role={role}")

    clear_failed_attempts(rate_key)
    return _build_auth_response(role, match, req.language)


@router.post("/login")
def login(req: LoginRequest, request: Request):
    role = req.role.lower().strip()
    if role not in _VALID_ROLES:
        raise HTTPException(status_code=400, detail="Invalid login role")

    ip = client_ip(request)
    rate_key = f"login:{ip}:{role}"
    global_key = f"login:global:{role}"
    check_rate_limit(rate_key)
    check_rate_limit(global_key)

    supplied_pin = (req.pin or "").strip()
    supplied_otp = (req.otp or "").strip()
    ident = (req.identifier or "").strip()

    # Preserve quick role-only staff login when identifier is blank or matches the demo worker
    if role in ("asha", "supervisor") and not ident:
        ident = "SHK-A-1001" if role == "asha" else "SHK-S-1001"

    match = _find_account(role, ident)
    if not match and role in ("asha", "supervisor") and ident.lower() in ("asha", "supervisor", "admin", "anitha", "kavitha"):
        match = _find_account(role, "SHK-A-1001" if role == "asha" else "SHK-S-1001")

    if not match:
        record_failed_attempt(rate_key)
        record_failed_attempt(global_key, limit=_MAX_FAILED_GLOBAL)
        store.record_audit(ident or role, role, "LOGIN_FAILED", role, "Account not found")
        raise HTTPException(status_code=401, detail="Invalid Sahayak ID, phone number, or credentials")

    acct_id = _account_key(role, match)
    acct_rate_key = f"login:{role}:{acct_id}"
    check_rate_limit(acct_rate_key)

    valid = False
    if supplied_otp and _verify_otp_for_account(role, match, supplied_otp):
        valid = True
    elif supplied_pin and match.get("pin_hash") and verify_pin(supplied_pin, match["pin_hash"]):
        valid = True
    elif role == "patient":
        code = supplied_otp or supplied_pin
        if code and _verify_otp_for_account(role, match, code):
            valid = True
        elif settings.demo_mode:
            phone_digits = "".join(ch for ch in (match.get("phone") or "") if ch.isdigit())
            if phone_digits and code == phone_digits[-4:]:
                valid = True

    if not valid:
        record_failed_attempt(rate_key)
        record_failed_attempt(global_key, limit=_MAX_FAILED_GLOBAL)
        record_failed_attempt(acct_rate_key)
        store.record_audit(acct_id, role, "LOGIN_FAILED", acct_id, "Invalid PIN or OTP")
        raise HTTPException(status_code=401, detail="Invalid PIN, password, or OTP")

    clear_failed_attempts(rate_key)
    clear_failed_attempts(global_key)
    clear_failed_attempts(acct_rate_key)

    resp = _build_auth_response(role, match, req.language)
    # Allow ASHA/Supervisor display name override if typed on demo login
    if role in ("asha", "supervisor") and ident and ident.lower() not in (
        "asha", "supervisor", "admin", "anitha", "kavitha", acct_id.lower()
    ) and "@" not in ident and not ident.replace("+", "").replace(" ", "").isdigit():
        resp["user"]["name"] = ident

    store.record_audit(acct_id, role, "LOGIN", acct_id, f"Role={role}")
    return resp


@router.post("/doctor/register")
def register_doctor(req: DoctorRegisterRequest, request: Request):
    """Legacy doctor registration endpoint (kept for backwards compatibility)."""
    return register_account(
        RegisterAccountRequest(
            role="doctor",
            name=req.name,
            specialty=req.specialty,
            hospital=req.hospital,
            phone=req.phone,
            pin=req.pin,
        ),
        request,
    )


@router.get("/me")
def me(user: dict = Depends(get_current_user)):
    return {"authenticated": True, "user": user}
