from fastapi.testclient import TestClient

from app.main import app
from app.services.security import _failed_attempts, _locked_until
from app.services.store import store

client = TestClient(app)


def setup_function():
    store.reset()
    _failed_attempts.clear()
    _locked_until.clear()


def _auth_headers(role: str = "asha", pin: str = "1234") -> dict:
    r = client.post("/api/auth/login", json={"role": role, "pin": pin, "language": "en"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['token']}"}


def test_unauthenticated_requests_rejected():
    assert client.get("/api/patients").status_code == 401
    assert client.get("/api/briefing").status_code == 401
    assert client.get("/api/supervisor/alerts").status_code == 401
    assert client.delete("/api/patients/p3").status_code == 401
    assert client.get("/api/health").status_code == 200


def test_role_isolation_and_patient_login_no_fallback():
    asha_h = _auth_headers("asha", "1234")
    sup_h = _auth_headers("supervisor", "9999")

    # Wrong PIN fails with 401
    assert client.post("/api/auth/login", json={"role": "asha", "pin": "0000"}).status_code == 401

    # Unknown patient must NOT fall back to patients[0]
    assert client.post("/api/auth/login", json={"role": "patient", "identifier": "nonexistent", "otp": "1234"}).status_code == 401
    assert client.post("/api/auth/login", json={"role": "patient", "identifier": "", "otp": "1234"}).status_code == 401

    # ASHA cannot access supervisor-only endpoints or delete patients
    assert client.get("/api/supervisor/alerts", headers=asha_h).status_code == 403
    assert client.delete("/api/patients/p3", headers=asha_h).status_code == 403

    # Supervisor can access admin endpoints and delete patients
    assert client.get("/api/supervisor/team", headers=sup_h).status_code == 200
    assert client.get("/api/supervisor/audit", headers=sup_h).status_code == 200
    assert client.get("/api/supervisor/export", headers=sup_h).status_code == 200


def test_patients_seeded_red_first():
    h = _auth_headers("asha", "1234")
    data = client.get("/api/patients", headers=h).json()
    assert len(data) == 6 and data[0]["risk"]["level"] == "red"
    assert data[0]["phone"]
    assert "visit_history" in data[0]


def test_extract_then_confirm_flow():
    h = _auth_headers("asha", "1234")
    r = client.post(
        "/api/visits/extract",
        headers=h,
        json={"transcript": "Lakshmi, seven months, BP high, feet swollen", "language": "kn"},
    )
    body = r.json()
    assert body["risk"]["level"] == "red" and "ಸರಿಯೇ" in body["readback"]
    assert "care_plan" in body and body["care_plan"]["protocol_steps"]
    assert body["care_plan"]["requires_clinician_verification"] is True
    c = client.post("/api/visits/confirm", headers=h, json={"fields": body["fields"], "language": "en"}).json()
    assert c["patient"]["id"] == "p1"
    assert "care_plan" in c


def test_correction_endpoint():
    h = _auth_headers("asha", "1234")
    body = client.post("/api/visits/extract", headers=h, json={"transcript": "Lakshmi, seven months, BP high, feet swollen"}).json()
    g = client.post("/api/visits/correct", headers=h, json={"fields": body["fields"], "correction": "no, eight months"}).json()
    assert g["fields"]["pregnancy_month"] == 8


def test_briefing_and_supervisor():
    asha_h = _auth_headers("asha", "1234")
    sup_h = _auth_headers("supervisor", "9999")

    b = client.get("/api/briefing", headers=asha_h).json()
    assert "Good morning" in b["text"]
    assert "counts" in b and "text_en" in b
    b_ta = client.get("/api/briefing?language=ta", headers=asha_h).json()
    assert "காலை வணக்கம்" in b_ta["text"]

    alerts = client.get("/api/supervisor/alerts", headers=sup_h).json()
    assert alerts and client.post(
        f"/api/supervisor/alerts/{alerts[0]['id']}/action",
        headers=sup_h,
        json={"note": "Referred to PHC"},
    ).json()["action_taken"]
    assert client.get("/api/supervisor/summary", headers=sup_h).json()["total_visits"] > 0


def test_delete_patient():
    sup_h = _auth_headers("supervisor", "9999")
    assert client.delete("/api/patients/p3", headers=sup_h).status_code == 200
    assert client.get("/api/patients/p3", headers=sup_h).status_code == 404


def test_sos_referral_rules_and_idempotent_sync():
    asha_h = _auth_headers("asha", "1234")
    rules = client.get("/api/supervisor/rules", headers=asha_h).json()
    assert len(rules["rules"]) == 18

    sos = client.post(
        "/api/supervisor/alerts/sos",
        headers=asha_h,
        json={"patient_id": "p1", "reason": "Severe preeclampsia referral", "helpline": "108"},
    )
    assert sos.status_code == 200
    assert sos.json()["severity"] == "sos"

    batch = {
        "operations": [
            {
                "id": "op-idempotent-1",
                "type": "confirm_visit",
                "payload": {
                    "fields": {
                        "patient_name": "Kavita",
                        "category": "pregnant",
                        "pregnancy_month": 6,
                        "symptoms": ["fever"],
                    },
                    "language": "en",
                    "village": "Ward 4",
                },
            }
        ]
    }
    sync_1 = client.post("/api/visits/sync", headers=asha_h, json=batch)
    assert sync_1.status_code == 200
    assert sync_1.json()["results"][0]["status"] == "synced"
    visit_count_after_first = len(store.visits)

    # Replay the exact same batch twice more — must NOT duplicate visits!
    sync_2 = client.post("/api/visits/sync", headers=asha_h, json=batch)
    sync_3 = client.post("/api/visits/sync", headers=asha_h, json=batch)
    assert sync_2.json()["results"][0]["status"] == "duplicate"
    assert sync_3.json()["results"][0]["status"] == "duplicate"
    assert len(store.visits) == visit_count_after_first


def test_auto_care_plan_and_translator_endpoints():
    h = _auth_headers("asha", "1234")
    plan_res = client.post(
        "/api/visits/care-plan",
        headers=h,
        json={"transcript": "Radha 7 months pregnant bp 150 95 feet swelling iron tablets not taken 2 weeks", "language": "en"},
    )
    assert plan_res.status_code == 200
    plan_body = plan_res.json()
    assert plan_body["fields"]["patient_name"] == "Radha"
    assert plan_body["risk"]["level"] == "red"
    plan = plan_body["care_plan"]
    assert plan["requires_clinician_verification"] is True
    assert "Supplements as advised by ANM / PHC doctor" in plan["supplements_guidance"]
    assert "medications" not in plan

    phrases = client.get("/api/translator/phrases", headers=h).json()
    assert "kn" in phrases["languages"] and len(phrases["phrases"]) >= 10

    tr = client.post(
        "/api/translator/translate",
        headers=h,
        json={"text": "Have you been taking your iron tablets daily?", "source_lang": "en", "target_lang": "kn"},
    ).json()
    assert "ಐರನ್" in tr["translated"]

    tr_terms = client.post(
        "/api/translator/translate",
        headers=h,
        json={"text": "high bp and swelling today", "source_lang": "en", "target_lang": "hi"},
    ).json()
    assert "ब्लड प्रेशर" in tr_terms["translated"] and "सूजन" in tr_terms["translated"]


def test_create_patient_otp_login_and_patient_isolation():
    asha_h = _auth_headers("asha", "1234")
    created = client.post(
        "/api/patients",
        headers=asha_h,
        json={
            "name": "Savitha",
            "age": 26,
            "category": "pregnant",
            "pregnancy_month": 6,
            "village": "Ward 8",
            "phone": "+91 98450 99887",
            "bp_systolic": 145,
            "bp_diastolic": 92,
            "symptoms": ["swelling"],
        },
    )
    assert created.status_code == 200
    p = created.json()
    assert p["name"] == "Savitha" and p["risk"]["level"] == "red"

    otp_req = client.post("/api/auth/otp/request", json={"identifier": "Savitha"})
    assert otp_req.status_code == 200
    otp_code = otp_req.json()["demo_otp"]

    pt_login = client.post("/api/auth/login", json={"role": "patient", "identifier": "Savitha", "otp": otp_code, "language": "kn"})
    assert pt_login.status_code == 200
    pt_body = pt_login.json()
    assert pt_body["patient"]["id"] == p["id"]
    pt_h = {"Authorization": f"Bearer {pt_body['token']}"}

    # Patient can read/check in own record, but gets 403 on another patient's record
    assert client.get(f"/api/patients/{p['id']}", headers=pt_h).status_code == 200
    assert client.get("/api/patients/p1", headers=pt_h).status_code == 403

    checkin = client.post(
        f"/api/patients/{p['id']}/checkin",
        headers=pt_h,
        json={"iron_taken": True, "symptoms": ["headache"], "language": "hi"},
    )
    assert checkin.status_code == 200
    assert "headache" in checkin.json()["patient"]["symptoms"]

    b_hi = client.get("/api/briefing?language=hi", headers=asha_h).json()
    assert "सुप्रभात" in b_hi["text"] and "Suprabhat" in b_hi["text_roman"]
