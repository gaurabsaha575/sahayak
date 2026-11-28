# Sahayak Clinical Triage Rules

Version: `1.0.0-draft`  
Clinical review status: **pending clinical review**  
Machine-readable source: `backend/app/data/protocols.json`

This document lists every rule evaluated by the Sahayak rule-based triage engine (`backend/app/services/risk.py`). Sahayak is a decision-support aid for ASHA workers and has not received regulatory approval as a medical device. All thresholds and rules require sign-off by a qualified Medical Officer before clinical deployment.

## Sources

- **MoHFW MCP Card**: Ministry of Health and Family Welfare, Mother and Child Protection (MCP) Card (National Health Mission, India).
- **MoHFW HBNC Job Aid**: Ministry of Health and Family Welfare, Home Based Newborn Care (HBNC) Operational Guidelines / ASHA Job Aid.
- **MoHFW ANC Guidelines**: Ministry of Health and Family Welfare, Guidelines for Antenatal Care and Skilled Attendance at Birth.
- **MoHFW NCD Guidelines**: Ministry of Health and Family Welfare, Operational Guidelines for Prevention, Screening and Control of Common Non-Communicable Diseases.

## Red (Urgent Same-Day Referral)

### Pregnancy

| Rule ID | Condition | Source | Status |
|---|---|---|---|
| `R1` | BP >= 140/90 mmHg together with headache, visual disturbance (blurred vision), or swelling | MoHFW MCP Card / NHM ANC Guidelines | pending clinical review |
| `R2` | Vaginal bleeding in pregnancy | MoHFW MCP Card | pending clinical review |
| `R3` | Reduced or absent fetal movement in pregnancy | MoHFW MCP Card | pending clinical review |
| `R5` | Severe BP (>= 160/110 mmHg) in pregnancy | MoHFW NHM ANC Guidelines | pending clinical review |
| `R6` | Severe headache or blurred vision in pregnancy (alone is enough to refer) | MoHFW MCP Card | pending clinical review |
| `R7` | Fits or convulsions in pregnancy | MoHFW MCP Card | pending clinical review |
| `R8` | High fever in pregnancy | MoHFW MCP Card | pending clinical review |
| `R9` | Severe anaemia with breathlessness in pregnancy | MoHFW MCP Card | pending clinical review |
| `R10` | Water bag burst or preterm labour pains before 37 weeks | MoHFW MCP Card | pending clinical review |

### Newborn and Infant

| Rule ID | Condition | Source | Status |
|---|---|---|---|
| `R4` | Fever in a newborn (<= 28 days), or temperature >= 37.5 C or < 35.5 C | MoHFW HBNC Operational Guidelines / ASHA Job Aid | pending clinical review |
| `R11` | Newborn or infant not able to feed | MoHFW HBNC Operational Guidelines / ASHA Job Aid | pending clinical review |
| `R12` | Fits or convulsions in newborn or infant | MoHFW HBNC Operational Guidelines / ASHA Job Aid | pending clinical review |
| `R13` | Fast breathing (> 60 breaths per minute) or severe chest indrawing in newborn or infant | MoHFW HBNC Operational Guidelines / ASHA Job Aid | pending clinical review |
| `R14` | Lethargy, limpness, or movement only on stimulation in newborn or infant | MoHFW HBNC Operational Guidelines / ASHA Job Aid | pending clinical review |

## Amber (Follow-up Within 3 Days)

| Rule ID | Condition | Source | Status |
|---|---|---|---|
| `A1` | Iron (IFA) tablets missed for 2 weeks or more | MoHFW NHM ANC Guidelines | pending clinical review |
| `A2` | Immunization vaccine due or overdue | MoHFW MCP Card / Universal Immunization Programme | pending clinical review |
| `A3` | Pregnancy BP 140-159 / 90-109 mmHg with no other danger sign (refer for recheck), or high BP outside pregnancy | MoHFW NHM ANC / NCD Guidelines | pending clinical review |
| `A4` | Fever outside newborn period (and non-high-fever pregnancy), or bleeding outside pregnancy | MoHFW NHM Clinical Guidelines | pending clinical review |

## Green (Routine Follow-up)

- Follow-up in 14 days when no Red or Amber rule is triggered.

## Care Plan Guardrails

- No drug doses are generated or displayed by Sahayak.
- Every generated care plan includes `requires_clinician_verification: true` and the guidance line: `Supplements as advised by ANM / PHC doctor`.
- Category and age guards ensure maternal/pregnancy guidance is never shown for infants or elderly patients.
