"""Parametrised clinical triage regression tests for M1."""
import json
import re
import pytest

from app.services import care_plan, extractor, risk
from app.services.store import Store

P = Store().list_patients()


@pytest.mark.parametrize(
    "transcript,expected_level,expected_rules",
    [
        # 1. Pregnant, BP 150/95, severe headache and blurred vision -> RED
        ("Pregnant, BP 150/95, severe headache and blurred vision", "red", ["R1", "R6"]),
        # 2. Pregnant, fits last night -> RED
        ("Pregnant, fits last night", "red", ["R7"]),
        # 3. Baby 10 days old, not feeding, fast breathing -> RED
        ("Baby 10 days old, not feeding, fast breathing", "red", ["R11", "R13"]),
        # 4. Taking iron regularly, bleeding nahi -> GREEN (clause-scoped negation)
        ("taking iron regularly, bleeding nahi", "green", []),
        # 5. Severe headache alone in pregnancy -> RED
        ("Lakshmi, 7 months pregnant, severe headache", "red", ["R6"]),
        # 6. Blurred vision alone in pregnancy -> RED
        ("Sunita, 8 months pregnant, blurred vision", "red", ["R6"]),
        # 7. High fever in pregnancy -> RED
        ("Meena, 5 months pregnant, high fever", "red", ["R8"]),
        # 8. Severe anaemia with breathlessness in pregnancy -> RED
        ("Radha, 6 months pregnant, breathlessness", "red", ["R9"]),
        # 9. Water bag burst in pregnancy -> RED
        ("Kavita, 8 months pregnant, water bag burst", "red", ["R10"]),
        # 10. Preterm labour pains before 37 weeks -> RED
        ("Kavita, 34 weeks pregnant, labour pain", "red", ["R10"]),
        # 11. Newborn hypothermia (<35.5 C) -> RED
        ("Baby Diya, 10 days old, temp 35.1 C", "red", ["R4"]),
        # 12. Newborn chest indrawing & lethargy -> RED
        ("Baby 5 days old, chest indrawing, lethargy", "red", ["R13", "R14"]),
        # 13. Pregnancy BP 140-159 / 90-109 with no other sign -> AMBER
        ("Radha, 6 months pregnant, BP 145/92", "amber", ["A3"]),
        # 14. Boundary BPs in pregnancy
        ("Radha, 6 months pregnant, BP 139/89", "green", []),
        ("Radha, 6 months pregnant, BP 140/90", "amber", ["A3"]),
        ("Radha, 6 months pregnant, BP 159/109", "amber", ["A3"]),
        ("Radha, 6 months pregnant, BP 160/110", "red", ["R5"]),
    ],
)
def test_triage_regression_cases(transcript, expected_level, expected_rules):
    fields = extractor.extract(transcript, P)
    res = risk.assess(fields)
    assert res["level"] == expected_level
    for rule_id in expected_rules:
        assert rule_id in res["rules"]


@pytest.mark.parametrize(
    "transcript,expected_symptoms,expected_iron_missed",
    [
        # English clause-scoped negation
        ("Meena, 4 months pregnant, taking iron regularly, no bleeding and no fever", [], None),
        # Hindi clause-scoped negation
        ("Meena, 4 months pregnant, iron le rahi hai, bleeding nahi, bukhar nahi", [], None),
        # Kannada clause-scoped negation
        ("Meena, 4 months pregnant, iron tagotiddale, rakthasrava illa, jwara illa", [], None),
        # Iron missed in same clause still detected even if another clause has negation
        ("Meena, 4 months pregnant, iron missed 2 weeks, bleeding nahi", [], 2),
        # Taking iron regularly + swelling in next clause -> swelling detected, iron_missed stays None
        ("Meena, 4 months pregnant, taking iron regularly, feet swelling", ["swelling"], None),
    ],
)
def test_clause_scoped_negation_multilingual(transcript, expected_symptoms, expected_iron_missed):
    fields = extractor.extract(transcript, P)
    assert fields["symptoms"] == expected_symptoms
    assert fields["iron_missed_weeks"] == expected_iron_missed


def test_danger_signs_field_populated():
    fields = extractor.extract("Pregnant, BP 150/95, severe headache and blurred vision", P)
    assert "severe_headache" in fields["danger_signs"]
    assert "blurred_vision" in fields["danger_signs"]
    assert "headache" in fields["symptoms"]


@pytest.mark.parametrize(
    "fields",
    [
        {"patient_name": "Baby Arun", "category": "infant", "child_age_days": 90, "iron_missed_weeks": 2, "symptoms": []},
        {"patient_name": "Kamalamma", "category": "elderly", "age": 70, "iron_missed_weeks": 2, "bp_systolic": 160, "bp_diastolic": 100, "symptoms": ["high_bp"]},
        {"patient_name": "Lakshmi", "category": "pregnant", "pregnancy_month": 7, "bp_systolic": 150, "bp_diastolic": 95, "symptoms": ["high_bp", "swelling"], "iron_missed_weeks": 3},
    ],
)
def test_care_plan_has_no_drug_doses_and_respects_category_guards(fields):
    r = risk.assess(fields)
    plan = care_plan.generate_care_plan(fields, r, "en")
    assert plan["requires_clinician_verification"] is True
    assert plan["supplements_guidance"] == "Supplements as advised by ANM / PHC doctor"
    assert "medications" not in plan

    serialized = json.dumps(plan)
    # Ensure no drug dosing strings appear anywhere in the API output
    assert not re.search(r"\b\d+\s*(?:mg|mcg|iu|tablet|tablets)\b", serialized, re.I)

    # Infant and elderly plans must never include ANC or IFA/pregnancy wording
    if fields["category"] in ("infant", "elderly"):
        assert "ANC" not in serialized
        assert "IFA" not in serialized
        assert "breastfeeding" in serialized or fields["category"] != "infant"
