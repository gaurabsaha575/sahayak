"""Security utilities: PBKDF2 PIN hashing, HS256 JWT tokens, rate limiting, and FastAPI role guards."""
import base64
from collections import defaultdict
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Callable

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

# Use env secret in production; generate an ephemeral secret in dev if not set.
_SECRET_KEY = os.getenv("SAHAYAK_SECRET_KEY") or secrets.token_urlsafe(32)
_TOKEN_TTL_MINUTES = int(os.getenv("SAHAYAK_TOKEN_TTL_MINUTES", "720"))
_MAX_FAILED_LOGINS = 5
_MAX_FAILED_GLOBAL = 20  # across all IPs for one role, stops distributed PIN guessing
_LOCKOUT_SECONDS = 300
_MAX_TRACKED_KEYS = 5000

_bearer_scheme = HTTPBearer(auto_error=False)
_failed_attempts: dict[str, list[float]] = defaultdict(list)
_locked_until: dict[str, float] = {}


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_pin(pin: str) -> str:
    """Hash a PIN or password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, 200_000)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


def verify_pin(pin: str, stored: str) -> bool:
    """Verify a PIN against a PBKDF2-SHA256 hash in constant time."""
    try:
        alg, salt_hex, hash_hex = stored.split("$", 2)
        if alg != "pbkdf2_sha256":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        actual = hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, 200_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_access_token(claims: dict, expires_minutes: int = _TOKEN_TTL_MINUTES) -> str:
    """Create a signed HS256 JWT access token."""
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        **claims,
        "iat": now,
        "exp": now + expires_minutes * 60,
        "jti": secrets.token_hex(8),
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    """Verify HS256 JWT signature and expiration."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed token")
        h_b64, p_b64, s_b64 = parts
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(_SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid signature")
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")
        return payload
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired session token")


def check_rate_limit(key: str):
    """Raise 429 if this IP/identifier is temporarily locked out after repeated failures."""
    now = time.time()
    until = _locked_until.get(key, 0)
    if until > now:
        mins = max(1, int((until - now + 59) // 60))
        raise HTTPException(status_code=429, detail=f"Too many failed attempts. Try again in {mins} min.")


def _prune(now: float):
    """Keep the in-memory limiter bounded so random identifiers cannot grow it forever."""
    if len(_failed_attempts) <= _MAX_TRACKED_KEYS:
        return
    for k in [k for k, v in _failed_attempts.items() if not v or now - v[-1] > _LOCKOUT_SECONDS]:
        _failed_attempts.pop(k, None)
    for k in [k for k, t in _locked_until.items() if t < now]:
        _locked_until.pop(k, None)
    if len(_failed_attempts) > _MAX_TRACKED_KEYS:  # still too many: drop the oldest half
        for k in list(_failed_attempts)[: len(_failed_attempts) // 2]:
            _failed_attempts.pop(k, None)


def record_failed_attempt(key: str, limit: int = _MAX_FAILED_LOGINS):
    now = time.time()
    _prune(now)
    recent = [t for t in _failed_attempts[key] if now - t < _LOCKOUT_SECONDS]
    recent.append(now)
    _failed_attempts[key] = recent
    if len(recent) >= limit:
        _locked_until[key] = now + _LOCKOUT_SECONDS


def reset_rate_limits():
    """Clear limiter state (used by tests)."""
    _failed_attempts.clear()
    _locked_until.clear()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "local"


def validate_production_config(demo_mode: bool):
    """Refuse to start a non-demo deployment that still uses default secrets or PINs."""
    if demo_mode:
        return
    missing = [n for n in ("SAHAYAK_SECRET_KEY", "SAHAYAK_ASHA_PIN", "SAHAYAK_ADMIN_PIN") if not os.getenv(n)]
    if missing:
        raise RuntimeError("SAHAYAK_DEMO_MODE is off but these are not set: " + ", ".join(missing))


def clear_failed_attempts(key: str):
    _failed_attempts.pop(key, None)
    _locked_until.pop(key, None)


def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> dict:
    """Require a valid Bearer JWT on protected endpoints."""
    if not creds or creds.scheme.lower() != "bearer" or not creds.credentials:
        raise HTTPException(status_code=401, detail="Authentication required")
    return decode_access_token(creds.credentials)


def require_roles(*roles: str) -> Callable:
    def _dep(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions for this action")
        return user
    return _dep


require_staff = require_roles("asha", "supervisor")
require_supervisor = require_roles("supervisor")
require_doctor = require_roles("doctor", "supervisor")
require_clinical = require_roles("asha", "supervisor", "doctor")
