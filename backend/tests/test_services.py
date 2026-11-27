from app.services import extractor, narration, risk
from app.services.store import Store

P = Store().list_patients()


def ex(text):
    return extractor.extract(text, P)


def test_kannada_english_demo_entry():
    f = ex("Lakshmi, seven months, BP jaasti ide, feet swelling, iron tablet two weeks nahi")
    assert f["patient_id"] == "p1" and f["category"] == "pregnant"
    assert f["pregnancy_month"] == 7
    assert set(f["symptoms"]) == {"high_bp", "swelling"}
    assert f["iron_missed_weeks"] == 2


def test_red_rule_high_bp_plus_swelling():
    r = risk.assess(ex("Lakshmi, seven months, BP high, feet swollen"))
    assert r["level"] == "red" and "R1" in r["rules"]


def test_negation_is_respected():
    f = ex("Meena, four months, no fever, no bleeding, all fine")
    assert f["symptoms"] == []
    assert risk.assess(f)["level"] == "green"


def test_bp_reading_flags_high_bp():
    f = ex("Meena four months pregnant BP 150/95")
    assert "high_bp" in f["symptoms"] and f["bp_systolic"] == 150


def test_newborn_fever_is_red():
    r = risk.assess(ex("Baby Diya, 20 days old, fever"))
    assert r["level"] == "red" and "R4" in r["rules"]


def test_vaccine_due_is_amber():
    r = risk.assess(ex("Baby Arun, two months, vaccine due"))
    assert r["level"] == "amber"


def test_iron_two_weeks_amber_one_week_green():
    assert risk.assess(ex("Meena, four months, not taking iron two weeks"))["level"] == "amber"
    assert risk.assess(ex("Meena, four months, iron missed one week"))["level"] == "green"


def test_hindi_script_and_hinglish():
    f = ex("सुनीता आठ महीने गर्भवती खून आ रहा है bleeding")
    assert f["pregnancy_month"] == 8 and "bleeding" in f["symptoms"]
    assert risk.assess(f)["level"] == "red"


def test_correction_changes_only_that_field():
    f = ex("Lakshmi, seven months, BP high, feet swollen")
    g = extractor.merge_correction(f, "no, eight months", P)
    assert g["pregnancy_month"] == 8
    assert set(g["symptoms"]) == {"high_bp", "swelling"} and g["patient_id"] == "p1"


def test_low_confidence_and_missing_fields():
    assert ex("hmm")["low_confidence"] is True
    f = ex("seven months swelling bp high")
    assert "patient_name" in extractor.missing_fields(f)


def test_new_patient_is_created_by_name():
    f = ex("Radha, five months, BP high")
    assert f["patient_id"] is None and f["patient_name"] == "Radha"


def test_narration_in_kannada():
    r = risk.assess(ex("Lakshmi, seven months, BP high, feet swollen"))
    assert narration.risk_message(r, "kn").startswith("ಹೆಚ್ಚಿನ ಅಪಾಯ")


def test_store_confirm_creates_alert_and_delete_removes_it():
    s = Store()
    n = len(s.alerts)
    p = s.save_visit(extractor.extract("Radha, five months pregnant, BP high, swelling", list(s.patients.values())))
    assert p["risk"]["level"] == "red" and len(s.alerts) == n + 1
    assert s.delete_patient(p["id"]) and len(s.alerts) == n
