from fastapi.testclient import TestClient

from app.main import app
from app.services.store import store

client = TestClient(app)


def setup_function():
    store.reset()


def test_patients_seeded_red_first():
    data = client.get("/api/patients").json()
    assert len(data) == 6 and data[0]["risk"]["level"] == "red"
    assert data[0]["phone"]
    assert "visit_history" in data[0]


def test_extract_then_confirm_flow():
    r = client.post("/api/visits/extract", json={"transcript": "Lakshmi, seven months, BP high, feet swollen", "language": "kn"})
    body = r.json()
    assert body["risk"]["level"] == "red" and "ಸರಿಯೇ" in body["readback"]
    assert "care_plan" in body and body["care_plan"]["protocol_steps"]
    assert body["care_plan"]["requires_clinician_verification"] is True
    c = client.post("/api/visits/confirm", json={"fields": body["fields"], "language": "en"}).json()
    assert c["patient"]["id"] == "p1"
    assert "care_plan" in c


def test_correction_endpoint():
    body = client.post("/api/visits/extract", json={"transcript": "Lakshmi, seven months, BP high, feet swollen"}).json()
    g = client.post("/api/visits/correct", json={"fields": body["fields"], "correction": "no, eight months"}).json()
    assert g["fields"]["pregnancy_month"] == 8


def test_briefing_and_supervisor():
    b = client.get("/api/briefing").json()
    assert "Good morning" in b["text"]
    assert "counts" in b and "text_en" in b
    b_ta = client.get("/api/briefing?language=ta").json()
    assert "காலை வணக்கம்" in b_ta["text"]
    alerts = client.get("/api/supervisor/alerts").json()
    assert alerts and client.post(f"/api/supervisor/alerts/{alerts[0]['id']}/action").json()["action_taken"]
    assert client.get("/api/supervisor/summary").json()["total_visits"] > 0


def test_delete_patient():
    assert client.delete("/api/patients/p3").status_code == 200
    assert client.get("/api/patients/p3").status_code == 404


def test_sos_referral_rules_and_sync():
    rules = client.get("/api/supervisor/rules").json()
    assert len(rules["rules"]) == 18

    sos = client.post(
        "/api/supervisor/alerts/sos",
        json={"patient_id": "p1", "reason": "Severe preeclampsia referral", "helpline": "108"},
    )
    assert sos.status_code == 200
    assert sos.json()["severity"] == "sos"

    sync_res = client.post(
        "/api/visits/sync",
        json={
            "operations": [
                {
                    "id": "op1",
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
        },
    )
    assert sync_res.status_code == 200
    assert sync_res.json()["synced"] == 1


def test_auto_care_plan_and_translator_endpoints():
    plan_res = client.post(
        "/api/visits/care-plan",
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

    phrases = client.get("/api/translator/phrases").json()
    assert "kn" in phrases["languages"] and len(phrases["phrases"]) >= 10

    tr = client.post(
        "/api/translator/translate",
        json={"text": "Have you been taking your iron tablets daily?", "source_lang": "en", "target_lang": "kn"},
    ).json()
    assert "ಐರನ್" in tr["translated"]

    tr_terms = client.post(
        "/api/translator/translate",
        json={"text": "high bp and swelling today", "source_lang": "en", "target_lang": "hi"},
    ).json()
    assert "ब्लड प्रेशर" in tr_terms["translated"] and "सूजन" in tr_terms["translated"]


def test_create_patient_login_and_patient_checkin():
    created = client.post(
        "/api/patients",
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

    asha_login = client.post("/api/auth/login", json={"role": "asha", "language": "hi"})
    assert asha_login.status_code == 200 and asha_login.json()["user"]["role"] == "asha"

    pt_login = client.post("/api/auth/login", json={"role": "patient", "identifier": "Savitha", "language": "kn"})
    assert pt_login.status_code == 200 and pt_login.json()["patient"]["id"] == p["id"]

    checkin = client.post(
        f"/api/patients/{p['id']}/checkin",
        json={"iron_taken": True, "symptoms": ["headache"], "language": "hi"},
    )
    assert checkin.status_code == 200
    assert "headache" in checkin.json()["patient"]["symptoms"]

    b_hi = client.get("/api/briefing?language=hi").json()
    assert "सुप्रभात" in b_hi["text"] and "Suprabhat" in b_hi["text_roman"]
