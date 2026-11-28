from fastapi.testclient import TestClient

from app.main import app
from app.routers.supervisor import _csv_safe
from app.services import security

client = TestClient(app)


def test_pin_guessing_cannot_dodge_lockout_by_changing_name():
    codes = []
    for i in range(7):
        r = client.post("/api/auth/login", json={"role": "supervisor", "identifier": f"user{i}", "pin": "0000"})
        codes.append(r.status_code)
    assert codes[:5] == [401] * 5 and 429 in codes[5:]


def test_correct_pin_is_blocked_while_locked():
    for i in range(5):
        client.post("/api/auth/login", json={"role": "asha", "identifier": f"x{i}", "pin": "0000"})
    r = client.post("/api/auth/login", json={"role": "asha", "pin": "1234"})
    assert r.status_code == 429


def test_partial_name_or_short_digits_do_not_find_a_patient():
    for ident in ("lak", "1", "3101", "a"):
        assert client.post("/api/auth/otp/request", json={"identifier": ident}).status_code == 404


def test_patient_sos_is_forced_to_own_identity():
    otp = client.post("/api/auth/otp/request", json={"identifier": "Lakshmi"}).json()["demo_otp"]
    tok = client.post("/api/auth/login", json={"role": "patient", "identifier": "Lakshmi", "otp": otp}).json()["token"]
    r = client.post("/api/supervisor/alerts/sos", json={"patient_id": "p3", "patient_name": "Someone Else"},
                    headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 200 and r.json()["patient_id"] == "p1"


def test_csv_formula_injection_is_neutralised():
    assert _csv_safe("=HYPERLINK(\"x\")").startswith("'")
    assert _csv_safe("+1") == "'+1" and _csv_safe("Meena") == "Meena"


def test_forged_and_expired_tokens_are_rejected():
    assert client.get("/api/patients", headers={"Authorization": "Bearer a.b.c"}).status_code == 401
    old = security.create_access_token({"sub": "x", "role": "supervisor"}, expires_minutes=-1)
    assert client.get("/api/supervisor/summary", headers={"Authorization": f"Bearer {old}"}).status_code == 401
