"""Clinical data store with optional JSON file persistence and demo seed data."""
from datetime import date, datetime, timedelta, timezone
from itertools import count
import json
import os
from pathlib import Path
import sys
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from app.services import extractor, risk

try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    IST = timezone(timedelta(hours=5, minutes=30))


def _today() -> date:
    return datetime.now(IST).date()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _default_persist_path() -> Path | None:
    if "pytest" in sys.modules or os.getenv("PYTEST_CURRENT_TEST") or os.getenv("SAHAYAK_PERSIST") == "0":
        return None
    env_path = os.getenv("SAHAYAK_DATA_FILE")
    if env_path:
        return Path(env_path)
    return Path(__file__).resolve().parent.parent / "data" / "state.json"


def _seed_patients() -> list[dict]:
    base = [
        # id, sahayak_id, name, age, category, pregnancy_month, child_age_days, village, phone, symptoms, bp, iron weeks, vaccine due
        ("p1", "SHK-P-0001", "Lakshmi", 28, "pregnant", 7, None, "Hosahalli", "+91 98450 23101", ["high_bp", "swelling"], (150, 95), 3, False),
        ("p2", "SHK-P-0002", "Sunita", 24, "pregnant", 8, None, "Hosahalli", "+91 98450 23102", ["reduced_movement"], (122, 78), None, False),
        ("p3", "SHK-P-0003", "Meena", 22, "pregnant", 4, None, "Kanakapura Road", "+91 98450 23103", [], (110, 70), None, False),
        ("p4", "SHK-P-0004", "Baby Arun", None, "infant", None, 70, "Kanakapura Road", "+91 98450 23104", [], (None, None), None, True),
        ("p5", "SHK-P-0005", "Baby Diya", None, "infant", None, 20, "Hosahalli", "+91 98450 23105", [], (None, None), None, False),
        ("p6", "SHK-P-0006", "Kamalamma", 68, "elderly", None, None, "Ward 12", "+91 98450 23106", ["high_bp"], (160, 100), None, False),
    ]
    out = []
    for pid, shk_id, name, age, cat, pm, cd, village, phone, sym, bp, iron, vac in base:
        fields = extractor.empty_fields() | {
            "patient_id": pid, "patient_name": name, "category": cat, "age": age,
            "pregnancy_month": pm, "child_age_days": cd, "symptoms": sym,
            "bp_systolic": bp[0], "bp_diastolic": bp[1], "iron_missed_weeks": iron, "vaccine_due": vac,
        }
        r = risk.assess(fields)
        out.append({
            "id": pid,
            "sahayak_id": shk_id,
            "name": name,
            "age": age,
            "category": cat,
            "pregnancy_month": pm,
            "child_age_days": cd,
            "village": village,
            "phone": phone,
            "symptoms": sym,
            "bp_systolic": bp[0],
            "bp_diastolic": bp[1],
            "iron_missed_weeks": iron,
            "vaccine_due": vac,
            "risk": r,
            "last_visit": (_today() - timedelta(days=2)).isoformat(),
            "next_visit": (_today() + timedelta(days=0 if r["level"] != "green" else 6)).isoformat(),
        })
    return out


DOCTOR_SPECIALTIES = [
    "Obstetrics & Gynecology",
    "Pediatrics & Neonatology",
    "General & Emergency Medicine",
    "Cardiology & Hypertension",
    "Community Medicine",
]


def _seed_doctors() -> dict[str, dict]:
    from app.services.security import hash_pin
    default_pin = os.getenv("SAHAYAK_DOCTOR_PIN", "5678")
    pin_hash = hash_pin(default_pin)
    docs = [
        {
            "sahayak_id": "SHK-D-1001",
            "name": "Dr. Meera Iyer",
            "specialty": "Obstetrics & Gynecology",
            "hospital": "Hosahalli Block PHC",
            "phone": "+91 98450 20001",
            "pin_hash": pin_hash,
            "created_at": _now_iso(),
        },
        {
            "sahayak_id": "SHK-D-1002",
            "name": "Dr. Arjun Verma",
            "specialty": "Pediatrics & Neonatology",
            "hospital": "Hosahalli Block PHC",
            "phone": "+91 98450 20002",
            "pin_hash": pin_hash,
            "created_at": _now_iso(),
        },
        {
            "sahayak_id": "SHK-D-1003",
            "name": "Dr. Ramesh Rao",
            "specialty": "General & Emergency Medicine",
            "hospital": "District Referral Hospital",
            "phone": "+91 98450 20003",
            "pin_hash": pin_hash,
            "created_at": _now_iso(),
        },
    ]
    return {d["sahayak_id"]: d for d in docs}


def _seed_staff_users() -> dict[str, dict]:
    from app.services.security import hash_pin
    asha_pin = os.getenv("SAHAYAK_ASHA_PIN", "1234")
    admin_pin = os.getenv("SAHAYAK_ADMIN_PIN", "9999")
    staff = [
        {
            "sahayak_id": "SHK-A-1001",
            "id": "asha_anitha",
            "name": "Anitha Rao",
            "role": "asha",
            "title": "ASHA Health Worker",
            "phc": "Hosahalli PHC · Sector 3",
            "phone": "+91 98450 10001",
            "email": "",
            "google_sub": "",
            "pin_hash": hash_pin(asha_pin),
            "created_at": _now_iso(),
        },
        {
            "sahayak_id": "SHK-S-1001",
            "id": "sup_kavitha",
            "name": "Dr. Kavitha Nair",
            "role": "supervisor",
            "title": "PHC Medical Officer / Supervisor",
            "phc": "Hosahalli Block PHC",
            "phone": "+91 98450 10002",
            "email": "",
            "google_sub": "",
            "pin_hash": hash_pin(admin_pin),
            "created_at": _now_iso(),
        },
    ]
    return {u["sahayak_id"]: u for u in staff}


def _norm_digits(phone: str) -> str:
    return "".join(ch for ch in (phone or "") if ch.isdigit())


class Store:
    def __init__(self, persist_path: Path | None = None):
        self.persist_path = persist_path
        self._ids = count(100)
        self.patients: dict[str, dict] = {}
        self.visits: list[dict] = []
        self.alerts: list[dict] = []
        self.doctors: dict[str, dict] = {}
        self.staff_users: dict[str, dict] = {}
        self.doctor_queue: list[dict] = []
        self.contact_messages: list[dict] = []
        self.audit_log: list[dict] = []
        self.processed_ops: dict[str, dict] = {}
        self.last_synced_at: str = _now_iso()
        if self.persist_path and self.persist_path.exists():
            self._load()
        else:
            self.reset()

    def _next_id(self, prefix: str) -> str:
        return f"{prefix}{next(self._ids)}"

    def _next_patient_sahayak_id(self) -> str:
        max_num = 6
        for p in self.patients.values():
            sid = p.get("sahayak_id", "")
            if sid.startswith("SHK-P-") and sid[6:].isdigit():
                max_num = max(max_num, int(sid[6:]))
        return f"SHK-P-{max_num + 1:04d}"

    def _next_doctor_sahayak_id(self) -> str:
        max_num = 1003
        for sid in self.doctors:
            if sid.startswith("SHK-D-") and sid[6:].isdigit():
                max_num = max(max_num, int(sid[6:]))
        return f"SHK-D-{max_num + 1}"

    def _next_staff_sahayak_id(self, role: str) -> str:
        prefix = "SHK-S-" if role == "supervisor" else "SHK-A-"
        max_num = 1001
        for sid in self.staff_users:
            if sid.startswith(prefix) and sid[len(prefix):].isdigit():
                max_num = max(max_num, int(sid[len(prefix):]))
        return f"{prefix}{max_num + 1}"

    def _ensure_patient_sahayak_ids(self):
        for p in self.patients.values():
            if not p.get("sahayak_id"):
                p["sahayak_id"] = self._next_patient_sahayak_id()

    def _sync_id_counter(self):
        max_num = 99
        for pid in self.patients:
            if pid.startswith("p") and pid[1:].isdigit():
                max_num = max(max_num, int(pid[1:]))
        for a in self.alerts:
            aid = a.get("id", "")
            if aid.startswith("a") and aid[1:].isdigit():
                max_num = max(max_num, int(aid[1:]))
        for dq in self.doctor_queue:
            did = dq.get("id", "")
            if did.startswith("dq") and did[2:].isdigit():
                max_num = max(max_num, int(did[2:]))
        self._ids = count(max_num + 1)

    def _save(self):
        self.last_synced_at = _now_iso()
        if not self.persist_path:
            return
        self.persist_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.persist_path.with_suffix(".tmp")
        payload = {
            "patients": self.patients,
            "visits": self.visits,
            "alerts": self.alerts,
            "doctors": self.doctors,
            "staff_users": self.staff_users,
            "doctor_queue": self.doctor_queue,
            "contact_messages": self.contact_messages,
            "audit_log": self.audit_log[-500:],
            "processed_ops": self.processed_ops,
            "last_synced_at": self.last_synced_at,
        }
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(self.persist_path)

    def _load(self):
        try:
            raw = json.loads(self.persist_path.read_text(encoding="utf-8"))
            self.patients = raw.get("patients", {})
            self.visits = raw.get("visits", [])
            self.alerts = raw.get("alerts", [])
            self.doctors = raw.get("doctors") or _seed_doctors()
            self.staff_users = raw.get("staff_users") or _seed_staff_users()
            self.doctor_queue = raw.get("doctor_queue", [])
            self.contact_messages = raw.get("contact_messages", [])
            self.audit_log = raw.get("audit_log", [])
            self.processed_ops = raw.get("processed_ops", {})
            self.last_synced_at = raw.get("last_synced_at") or _now_iso()
            self._ensure_patient_sahayak_ids()
            self._sync_id_counter()
        except Exception:
            self.reset()

    def reset(self):
        self._ids = count(100)
        self.patients = {p["id"]: p for p in _seed_patients()}
        self.visits = []
        self.alerts = []
        self.doctors = _seed_doctors()
        self.staff_users = _seed_staff_users()
        self.doctor_queue = []
        self.contact_messages = []
        self.audit_log = []
        self.processed_ops = {}
        # Demo history so the monthly summary has numbers. Clearly synthetic.
        for i, p in enumerate(self.patients.values()):
            for back in (5 + i, 14 + i):
                self.visits.append({
                    "patient_id": p["id"],
                    "date": (_today() - timedelta(days=back)).isoformat(),
                    "level": "green",
                    "vaccine_given": back % 2 == 0 and p["category"] == "infant",
                    "symptoms": [],
                    "bp_systolic": p.get("bp_systolic"),
                    "bp_diastolic": p.get("bp_diastolic"),
                    "transcript": None,
                })
            self.visits.append({
                "patient_id": p["id"],
                "date": p["last_visit"],
                "level": p["risk"]["level"],
                "vaccine_given": False,
                "symptoms": list(p.get("symptoms", [])),
                "bp_systolic": p.get("bp_systolic"),
                "bp_diastolic": p.get("bp_diastolic"),
                "transcript": None,
            })
            if p["risk"]["level"] == "red":
                self._add_alert(p, p["risk"])
                self._allot_doctor(p, p["risk"], priority="emergency", source="triage")
            elif p["risk"]["level"] == "amber":
                self._allot_doctor(p, p["risk"], priority="routine", source="visit")
        self._save()

    def _enrich_patient(self, p: dict) -> dict:
        history = [v for v in self.visits if v["patient_id"] == p["id"]]
        history_sorted = sorted(history, key=lambda v: v["date"], reverse=True)[:8]
        consults = [dq for dq in self.doctor_queue if dq.get("patient_id") == p["id"]]
        consults_sorted = sorted(consults, key=lambda dq: dq.get("created_at", ""), reverse=True)[:10]
        return {**p, "visit_history": history_sorted, "doctor_consultations": consults_sorted}

    # -- patients
    def list_patients(self) -> list[dict]:
        order = {"red": 0, "amber": 1, "green": 2}
        sorted_p = sorted(self.patients.values(), key=lambda p: (order[p["risk"]["level"]], p["name"]))
        return [self._enrich_patient(p) for p in sorted_p]

    def get_patient(self, pid: str) -> dict | None:
        p = self.patients.get(pid)
        return self._enrich_patient(p) if p else None

    def delete_patient(self, pid: str) -> bool:
        self.alerts = [a for a in self.alerts if a["patient_id"] != pid]
        self.visits = [v for v in self.visits if v["patient_id"] != pid]
        removed = self.patients.pop(pid, None) is not None
        if removed:
            self._save()
        return removed

    def create_patient(self, data: dict) -> dict:
        pid = self._next_id("p")
        fields = extractor.empty_fields() | {
            "patient_id": pid,
            "patient_name": data["name"].strip(),
            "category": data.get("category", "pregnant"),
            "age": data.get("age"),
            "pregnancy_month": data.get("pregnancy_month"),
            "child_age_days": data.get("child_age_days"),
            "symptoms": data.get("symptoms", []),
            "bp_systolic": data.get("bp_systolic"),
            "bp_diastolic": data.get("bp_diastolic"),
            "iron_missed_weeks": data.get("iron_missed_weeks"),
            "vaccine_due": bool(data.get("vaccine_due")),
        }
        if (fields.get("bp_systolic") and fields["bp_systolic"] >= 140) or (
            fields.get("bp_diastolic") and fields["bp_diastolic"] >= 90
        ):
            if "high_bp" not in fields["symptoms"]:
                fields["symptoms"] = sorted([*fields["symptoms"], "high_bp"])
        r = risk.assess(fields)
        patient = {
            "id": pid,
            "sahayak_id": self._next_patient_sahayak_id(),
            "name": fields["patient_name"],
            "age": fields["age"],
            "category": fields["category"],
            "pregnancy_month": fields["pregnancy_month"],
            "child_age_days": fields["child_age_days"],
            "village": (data.get("village") or "Hosahalli").strip(),
            "phone": (data.get("phone") or "").strip(),
            "symptoms": fields["symptoms"],
            "bp_systolic": fields["bp_systolic"],
            "bp_diastolic": fields["bp_diastolic"],
            "iron_missed_weeks": fields["iron_missed_weeks"],
            "vaccine_due": fields["vaccine_due"],
            "risk": r,
            "last_visit": _today().isoformat(),
            "next_visit": (_today() + timedelta(days=0 if r["level"] != "green" else r["next_visit_days"])).isoformat(),
            "adherence_streak": 0,
        }
        self.patients[pid] = patient
        self.visits.append({
            "patient_id": pid,
            "date": _today().isoformat(),
            "level": r["level"],
            "vaccine_given": False,
            "symptoms": list(fields["symptoms"]),
            "bp_systolic": fields["bp_systolic"],
            "bp_diastolic": fields["bp_diastolic"],
            "transcript": "New patient registration",
        })
        if r["level"] == "red":
            self._add_alert(patient, r)
        self._save()
        return self._enrich_patient(patient)

    def patient_checkin(
        self,
        pid: str,
        iron_taken: bool | None = None,
        symptoms: list[str] | None = None,
        note: str | None = None,
    ) -> dict | None:
        p = self.patients.get(pid)
        if not p:
            return None
        merged_symptoms = sorted(set(p.get("symptoms", [])) | set(symptoms or []))
        iron_missed = p.get("iron_missed_weeks")
        if iron_taken is True:
            iron_missed = 0
            p["adherence_streak"] = (p.get("adherence_streak") or 0) + 1
        elif iron_taken is False:
            iron_missed = max(1, (iron_missed or 0) + 1)
            p["adherence_streak"] = 0

        fields = extractor.empty_fields() | {
            "patient_id": pid,
            "patient_name": p["name"],
            "category": p["category"],
            "age": p.get("age"),
            "pregnancy_month": p.get("pregnancy_month"),
            "child_age_days": p.get("child_age_days"),
            "symptoms": merged_symptoms,
            "bp_systolic": p.get("bp_systolic"),
            "bp_diastolic": p.get("bp_diastolic"),
            "iron_missed_weeks": iron_missed,
            "vaccine_due": p.get("vaccine_due", False),
        }
        r = risk.assess(fields)
        p["symptoms"] = merged_symptoms
        p["iron_missed_weeks"] = iron_missed
        p["risk"] = r
        p["last_checkin"] = _now_iso()
        if symptoms:
            p["next_visit"] = (_today() + timedelta(days=0 if r["level"] != "green" else r["next_visit_days"])).isoformat()
            self.visits.append({
                "patient_id": pid,
                "date": _today().isoformat(),
                "level": r["level"],
                "vaccine_given": False,
                "symptoms": list(merged_symptoms),
                "bp_systolic": p.get("bp_systolic"),
                "bp_diastolic": p.get("bp_diastolic"),
                "transcript": f"Patient self check-in: {note or ', '.join(symptoms)}",
            })
            if r["level"] == "red":
                self._add_alert(p, r, source="patient-checkin", severity="red")
        self._save()
        return self._enrich_patient(p)

    # -- visits
    def save_visit(
        self,
        fields: dict,
        transcript: str | None = None,
        village: str | None = None,
        phone: str | None = None,
        care_plan: dict | None = None,
    ) -> dict:
        pid = fields.get("patient_id")
        p = self.patients.get(pid) if pid else None
        if p is None:
            pid = self._next_id("p")
            p = {
                "id": pid,
                "sahayak_id": self._next_patient_sahayak_id(),
                "name": fields.get("patient_name") or "Unknown",
                "village": village or "—",
                "phone": phone or "",
            }
            self.patients[pid] = p
        else:
            if village:
                p["village"] = village
            if phone:
                p["phone"] = phone

        r = risk.assess(fields)
        p.update({
            "age": fields.get("age") or p.get("age"),
            "category": fields.get("category") or p.get("category", "unknown"),
            "pregnancy_month": fields.get("pregnancy_month") if fields.get("pregnancy_month") is not None else p.get("pregnancy_month"),
            "child_age_days": fields.get("child_age_days") if fields.get("child_age_days") is not None else p.get("child_age_days"),
            "symptoms": fields.get("symptoms", []),
            "bp_systolic": fields.get("bp_systolic") if fields.get("bp_systolic") is not None else p.get("bp_systolic"),
            "bp_diastolic": fields.get("bp_diastolic") if fields.get("bp_diastolic") is not None else p.get("bp_diastolic"),
            "iron_missed_weeks": fields.get("iron_missed_weeks"),
            "vaccine_due": bool(fields.get("vaccine_due")) and not fields.get("vaccine_given"),
            "risk": r,
            "last_care_plan": care_plan or p.get("last_care_plan"),
            "last_visit": _today().isoformat(),
            "next_visit": (_today() + timedelta(days=r["next_visit_days"])).isoformat(),
        })
        self.visits.append({
            "patient_id": pid,
            "date": _today().isoformat(),
            "level": r["level"],
            "vaccine_given": bool(fields.get("vaccine_given")),
            "symptoms": list(fields.get("symptoms", [])),
            "bp_systolic": fields.get("bp_systolic"),
            "bp_diastolic": fields.get("bp_diastolic"),
            "transcript": transcript,
            "care_plan": care_plan,
        })
        if r["level"] == "red":
            self._add_alert(p, r)
            self._allot_doctor(p, r, priority="emergency", source="visit", transcript=transcript, care_plan=care_plan)
        else:
            self._allot_doctor(p, r, priority="routine", source="visit", transcript=transcript, care_plan=care_plan)
        self._save()
        return self._enrich_patient(p)

    # -- alerts
    def _add_alert(self, p: dict, r: dict, source: str = "triage", severity: str = "red"):
        self.alerts.append({
            "id": self._next_id("a"),
            "patient_id": p["id"],
            "patient_name": p["name"],
            "village": p.get("village", ""),
            "reason_codes": r["reason_codes"],
            "created_at": _now_iso(),
            "action_taken": False,
            "severity": severity,
            "source": source,
            "action_note": None,
            "action_at": None,
        })

    def add_sos_alert(
        self,
        patient_id: str | None = None,
        patient_name: str = "",
        village: str = "",
        reason: str = "Urgent medical referral",
        helpline: str = "108",
    ) -> dict:
        p = self.patients.get(patient_id) if patient_id else None
        resolved_name = (p["name"] if p else None) or patient_name.strip() or "Unregistered Patient"
        resolved_village = (p.get("village", "") if p else "") or village.strip() or "Field"
        alert = {
            "id": self._next_id("a"),
            "patient_id": p["id"] if p else "sos",
            "patient_name": resolved_name,
            "village": resolved_village,
            "reason_codes": [f"SOS ({helpline}): {reason.strip() or 'Urgent referral'}"],
            "created_at": _now_iso(),
            "action_taken": False,
            "severity": "sos",
            "source": "sos",
            "helpline": helpline,
            "action_note": None,
            "action_at": None,
        }
        self.alerts.append(alert)
        if p:
            self._allot_doctor(
                p,
                {"level": "red", "reason_codes": alert["reason_codes"]},
                priority="emergency",
                source="sos",
                transcript=reason,
            )
        self._save()
        return alert

    def take_action(self, aid: str, note: str | None = None) -> dict | None:
        for a in self.alerts:
            if a["id"] == aid:
                a["action_taken"] = True
                a["action_at"] = _now_iso()
                if note:
                    a["action_note"] = note.strip()
                self._save()
                return a
        return None

    # -- audit & idempotent sync
    def record_audit(self, actor_id: str, actor_role: str, action: str, target: str, detail: str = "") -> dict:
        entry = {
            "id": self._next_id("aud"),
            "timestamp": _now_iso(),
            "actor_id": actor_id,
            "actor_role": actor_role,
            "action": action,
            "target": target,
            "detail": detail,
        }
        self.audit_log.append(entry)
        self._save()
        return entry

    def list_audit(self, limit: int = 100) -> list[dict]:
        return list(reversed(self.audit_log[-limit:]))

    def is_op_processed(self, op_id: str | None) -> dict | None:
        if not op_id:
            return None
        return self.processed_ops.get(op_id)

    def mark_op_processed(self, op_id: str | None, result: dict):
        if not op_id:
            return
        self.processed_ops[op_id] = {**result, "status": "duplicate"}
        self._save()

    # -- doctors & specialty allotment
    def _match_specialty(self, p: dict, reason_codes: list[str] | None = None) -> str:
        cat = (p.get("category") or "").lower()
        codes = set(reason_codes or [])
        ob_codes = {
            "bleeding", "severe_headache", "blurred_vision", "convulsions",
            "water_bag_burst", "preterm_labour", "reduced_movement", "severe_anaemia", "swelling",
        }
        ped_codes = {
            "newborn_fever", "not_feeding", "fast_breathing", "chest_indrawing",
            "lethargy", "infant_convulsions", "vaccine_due",
        }
        if cat == "pregnant" or (codes & ob_codes):
            return "Obstetrics & Gynecology"
        if cat == "infant" or (codes & ped_codes):
            return "Pediatrics & Neonatology"
        if "high_bp" in codes and cat == "elderly":
            return "General & Emergency Medicine"
        return "General & Emergency Medicine"

    def _pick_doctor_for_specialty(self, specialty: str) -> dict | None:
        docs = list(self.doctors.values())
        if not docs:
            return None
        for d in docs:
            if d.get("specialty", "").lower() == specialty.lower():
                return d
        for d in docs:
            if "general" in d.get("specialty", "").lower() or "emergency" in d.get("specialty", "").lower():
                return d
        return docs[0]

    def _allot_doctor(
        self,
        p: dict,
        risk_obj: dict,
        priority: str = "routine",
        source: str = "visit",
        transcript: str | None = None,
        care_plan: dict | None = None,
    ) -> dict | None:
        reasons = risk_obj.get("reason_codes", [])
        specialty = self._match_specialty(p, reasons)
        doc = self._pick_doctor_for_specialty(specialty)
        if not doc:
            return None
        # Avoid duplicate active waiting entry for the exact same patient + priority on seed/re-save
        for existing in self.doctor_queue:
            if existing.get("patient_id") == p["id"] and existing.get("status") == "waiting":
                existing["priority"] = "emergency" if (priority == "emergency" or existing["priority"] == "emergency") else "routine"
                existing["doctor_id"] = doc["sahayak_id"]
                existing["doctor_name"] = doc["name"]
                existing["specialty"] = doc["specialty"]
                existing["reason_codes"] = reasons
                existing["bp_systolic"] = p.get("bp_systolic")
                existing["bp_diastolic"] = p.get("bp_diastolic")
                existing["updated_at"] = _now_iso()
                return existing

        entry = {
            "id": self._next_id("dq"),
            "patient_id": p["id"],
            "sahayak_id": p.get("sahayak_id") or p["id"],
            "patient_name": p["name"],
            "village": p.get("village", ""),
            "category": p.get("category", "unknown"),
            "age": p.get("age"),
            "phone": p.get("phone", ""),
            "doctor_id": doc["sahayak_id"],
            "doctor_name": doc["name"],
            "specialty": doc["specialty"],
            "priority": "emergency" if priority == "emergency" else "routine",
            "source": source,
            "reason_codes": reasons,
            "bp_systolic": p.get("bp_systolic"),
            "bp_diastolic": p.get("bp_diastolic"),
            "clinical_summary": transcript or "",
            "care_plan": care_plan,
            "status": "waiting",
            "doctor_note": "",
            "created_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        self.doctor_queue.append(entry)
        return entry

    def register_doctor(
        self,
        name: str,
        specialty: str,
        hospital: str,
        phone: str,
        pin_hash: str,
        email: str = "",
        google_sub: str = "",
    ) -> dict:
        norm_phone = _norm_digits(phone)
        norm_email = (email or "").strip().lower()
        for existing in self.doctors.values():
            if len(norm_phone) >= 10 and _norm_digits(existing.get("phone", "")).endswith(norm_phone[-10:]):
                raise ValueError("A doctor account with this phone number already exists")
            if norm_email and (existing.get("email") or "").lower() == norm_email:
                raise ValueError("A doctor account with this email already exists")

        sid = self._next_doctor_sahayak_id()
        doc = {
            "sahayak_id": sid,
            "name": name.strip(),
            "specialty": specialty.strip() or "General & Emergency Medicine",
            "hospital": hospital.strip() or "Hosahalli Block PHC",
            "phone": phone.strip(),
            "email": norm_email,
            "google_sub": google_sub,
            "pin_hash": pin_hash,
            "created_at": _now_iso(),
        }
        self.doctors[sid] = doc
        self._save()
        return {k: v for k, v in doc.items() if k != "pin_hash"}

    def find_doctor(self, identifier: str) -> dict | None:
        ident = (identifier or "").strip().lower()
        if not ident:
            return None
        digits = _norm_digits(ident)
        for d in self.doctors.values():
            d_digits = _norm_digits(d.get("phone", ""))
            if (
                d["sahayak_id"].lower() == ident
                or d["name"].lower() == ident
                or (d.get("email") and d["email"].lower() == ident)
                or (d.get("google_sub") and d["google_sub"].lower() == ident)
                or (len(digits) >= 10 and d_digits and d_digits.endswith(digits[-10:]))
            ):
                return d
        return None

    def register_staff_user(
        self,
        role: str,
        name: str,
        phone: str,
        pin_hash: str,
        email: str = "",
        google_sub: str = "",
        hospital: str = "Hosahalli Block PHC",
    ) -> dict:
        norm_phone = _norm_digits(phone)
        norm_email = (email or "").strip().lower()
        for existing in self.staff_users.values():
            if existing.get("role") != role:
                continue
            if len(norm_phone) >= 10 and _norm_digits(existing.get("phone", "")).endswith(norm_phone[-10:]):
                raise ValueError(f"An {role} account with this phone number already exists")
            if norm_email and (existing.get("email") or "").lower() == norm_email:
                raise ValueError(f"An {role} account with this email already exists")

        sid = self._next_staff_sahayak_id(role)
        title = "PHC Medical Officer / Supervisor" if role == "supervisor" else "ASHA Health Worker"
        user = {
            "sahayak_id": sid,
            "id": sid,
            "name": name.strip(),
            "role": role,
            "title": title,
            "phc": hospital.strip() or "Hosahalli Block PHC",
            "phone": phone.strip(),
            "email": norm_email,
            "google_sub": google_sub,
            "pin_hash": pin_hash,
            "created_at": _now_iso(),
        }
        self.staff_users[sid] = user
        self._save()
        return {k: v for k, v in user.items() if k != "pin_hash"}

    def find_staff_user(self, role: str, identifier: str) -> dict | None:
        ident = (identifier or "").strip().lower()
        if not ident:
            return None
        digits = _norm_digits(ident)
        for u in self.staff_users.values():
            if u.get("role") != role:
                continue
            u_digits = _norm_digits(u.get("phone", ""))
            if (
                u["sahayak_id"].lower() == ident
                or (u.get("id") or "").lower() == ident
                or u["name"].lower() == ident
                or (u.get("email") and u["email"].lower() == ident)
                or (u.get("google_sub") and u["google_sub"].lower() == ident)
                or (len(digits) >= 10 and u_digits and u_digits.endswith(digits[-10:]))
            ):
                return u
        return None

    def register_patient_account(
        self,
        name: str,
        phone: str,
        pin_hash: str,
        village: str = "Hosahalli",
        category: str = "pregnant",
        age: int | None = None,
        email: str = "",
        google_sub: str = "",
    ) -> dict:
        norm_phone = _norm_digits(phone)
        norm_email = (email or "").strip().lower()
        for existing in self.patients.values():
            if len(norm_phone) >= 10 and _norm_digits(existing.get("phone", "")).endswith(norm_phone[-10:]):
                raise ValueError("A patient account with this phone number already exists")
            if norm_email and (existing.get("email") or "").lower() == norm_email:
                raise ValueError("A patient account with this email already exists")

        created = self.create_patient({
            "name": name,
            "phone": phone,
            "village": village,
            "category": category,
            "age": age,
        })
        raw_p = self.patients[created["id"]]
        raw_p["pin_hash"] = pin_hash
        raw_p["email"] = norm_email
        raw_p["google_sub"] = google_sub
        self._save()
        return self._enrich_patient(raw_p)

    def find_patient_auth(self, identifier: str) -> dict | None:
        ident = (identifier or "").strip().lower()
        if not ident:
            return None
        digits = _norm_digits(ident)
        matches = []
        for p in self.patients.values():
            p_digits = _norm_digits(p.get("phone", ""))
            if (
                p["id"].lower() == ident
                or (p.get("sahayak_id") or "").lower() == ident
                or p["name"].lower() == ident
                or (p.get("email") and p["email"].lower() == ident)
                or (p.get("google_sub") and p["google_sub"].lower() == ident)
                or (len(digits) >= 10 and p_digits and p_digits.endswith(digits[-10:]))
            ):
                matches.append(p)
        return matches[0] if len(matches) == 1 else None

    def list_doctors(self) -> list[dict]:
        return [{k: v for k, v in d.items() if k != "pin_hash"} for d in self.doctors.values()]

    def find_patient_by_query(self, query: str) -> dict | None:
        q = (query or "").strip().lower()
        if not q:
            return None
        digits = "".join(ch for ch in q if ch.isdigit())
        # Exact Sahayak ID or internal ID first
        for p in self.patients.values():
            if (p.get("sahayak_id") or "").lower() == q or p["id"].lower() == q:
                return self._enrich_patient(p)
        # Exact phone or name match
        for p in self.patients.values():
            phone = "".join(ch for ch in (p.get("phone") or "") if ch.isdigit())
            if p["name"].lower() == q or (len(digits) >= 4 and phone and phone.endswith(digits)):
                return self._enrich_patient(p)
        # Partial name or Sahayak ID match
        for p in self.patients.values():
            if q in p["name"].lower() or q in (p.get("sahayak_id") or "").lower():
                return self._enrich_patient(p)
        return None

    def list_doctor_queue(self, doctor_id: str | None = None, show_all: bool = False) -> list[dict]:
        items = list(self.doctor_queue)
        if doctor_id and not show_all:
            items = [q for q in items if q.get("doctor_id", "").lower() == doctor_id.lower()]
        status_order = {"waiting": 0, "in_consultation": 1, "completed": 2}
        prio_order = {"emergency": 0, "routine": 1}
        return sorted(
            items,
            key=lambda q: (
                status_order.get(q.get("status", "waiting"), 9),
                prio_order.get(q.get("priority", "routine"), 9),
                q.get("created_at", ""),
            ),
        )

    def update_doctor_queue(
        self,
        assignment_id: str,
        status: str,
        doctor_note: str | None = None,
        prescribed_medicines: str | None = None,
    ) -> dict | None:
        for q in self.doctor_queue:
            if q["id"] == assignment_id:
                if status in ("waiting", "in_consultation", "completed"):
                    q["status"] = status
                if doctor_note is not None:
                    q["doctor_note"] = doctor_note.strip()
                if prescribed_medicines is not None:
                    q["prescribed_medicines"] = prescribed_medicines.strip()
                q["updated_at"] = _now_iso()
                self._sync_latest_prescription_to_patient(q)
                self._save()
                return q
        return None

    def _sync_latest_prescription_to_patient(self, q: dict):
        p = self.patients.get(q.get("patient_id"))
        if not p:
            return
        if not (q.get("doctor_note") or q.get("prescribed_medicines")):
            return
        doc = self.doctors.get(q.get("doctor_id")) or {}
        p["latest_doctor_prescription"] = {
            "assignment_id": q["id"],
            "doctor_id": q.get("doctor_id", ""),
            "doctor_name": q.get("doctor_name", ""),
            "specialty": q.get("specialty", ""),
            "hospital": doc.get("hospital", "Hosahalli Block PHC"),
            "doctor_note": q.get("doctor_note", ""),
            "prescribed_medicines": q.get("prescribed_medicines", ""),
            "status": q.get("status", "completed"),
            "timestamp": q.get("updated_at") or q.get("created_at") or _now_iso(),
        }

    def save_doctor_prescription(
        self,
        patient_id: str,
        doctor_user: dict,
        doctor_note: str = "",
        prescribed_medicines: str = "",
        status: str = "completed",
    ) -> dict | None:
        p = self.patients.get(patient_id)
        if not p:
            return None
        doc_id = doctor_user.get("sub") or "SHK-D-1001"
        doc = self.doctors.get(doc_id) or {}
        doc_name = doctor_user.get("name") or doc.get("name") or "Attending Doctor"
        specialty = doctor_user.get("specialty") or doc.get("specialty") or "General Medicine"

        # Update existing active queue item if present, else create a consultation record
        for q in reversed(self.doctor_queue):
            if q.get("patient_id") == patient_id and q.get("status") != "completed":
                return self.update_doctor_queue(
                    q["id"],
                    status=status,
                    doctor_note=doctor_note,
                    prescribed_medicines=prescribed_medicines,
                )

        entry = {
            "id": self._next_id("dq"),
            "patient_id": p["id"],
            "sahayak_id": p.get("sahayak_id") or p["id"],
            "patient_name": p["name"],
            "village": p.get("village", ""),
            "category": p.get("category", "unknown"),
            "age": p.get("age"),
            "phone": p.get("phone", ""),
            "doctor_id": doc_id,
            "doctor_name": doc_name,
            "specialty": specialty,
            "priority": "emergency" if p.get("risk", {}).get("level") == "red" else "routine",
            "source": "doctor_consult",
            "reason_codes": p.get("risk", {}).get("reason_codes", []),
            "bp_systolic": p.get("bp_systolic"),
            "bp_diastolic": p.get("bp_diastolic"),
            "clinical_summary": "",
            "care_plan": p.get("last_care_plan"),
            "status": status if status in ("waiting", "in_consultation", "completed") else "completed",
            "doctor_note": doctor_note.strip(),
            "prescribed_medicines": prescribed_medicines.strip(),
            "created_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        self.doctor_queue.append(entry)
        self._sync_latest_prescription_to_patient(entry)
        self._save()
        return entry

    # -- contact messages / support mail
    def add_contact_message(
        self,
        *,
        sender_id: str,
        sahayak_id: str,
        sender_name: str,
        sender_role: str,
        sender_email: str,
        sender_phone: str,
        subject: str,
        category: str,
        priority: str,
        message: str,
    ) -> dict:
        entry = {
            "id": self._next_id("msg"),
            "sender_id": sender_id,
            "sahayak_id": sahayak_id,
            "sender_name": sender_name,
            "sender_role": sender_role,
            "sender_email": sender_email,
            "sender_phone": sender_phone,
            "subject": subject.strip(),
            "category": category.strip().lower() or "general",
            "priority": priority.strip().lower() if priority in ("normal", "urgent") else "normal",
            "message": message.strip(),
            "status": "open",
            "admin_reply": "",
            "resolved_by": "",
            "resolved_at": "",
            "created_at": _now_iso(),
        }
        self.contact_messages.append(entry)
        self._save()
        return entry

    def list_contact_messages(self, sender_id: str | None = None) -> list[dict]:
        items = list(self.contact_messages)
        if sender_id:
            sid_low = sender_id.lower()
            items = [
                m for m in items
                if (m.get("sender_id") or "").lower() == sid_low
                or (m.get("sahayak_id") or "").lower() == sid_low
            ]
        return sorted(
            items,
            key=lambda m: (0 if m.get("status") == "open" else 1, m.get("created_at", "")),
            reverse=False,
        ) if not sender_id else sorted(items, key=lambda m: m.get("created_at", ""), reverse=True)

    def resolve_contact_message(self, msg_id: str, reply: str = "", resolved_by: str = "Admin") -> dict | None:
        for m in self.contact_messages:
            if m["id"] == msg_id:
                m["status"] = "resolved"
                if reply.strip():
                    m["admin_reply"] = reply.strip()
                m["resolved_by"] = resolved_by
                m["resolved_at"] = _now_iso()
                self._save()
                return m
        return None

    # -- registered accounts directory (Admin view)
    def list_all_accounts(self) -> list[dict]:
        accounts: list[dict] = []
        for d in self.doctors.values():
            accounts.append({
                "sahayak_id": d.get("sahayak_id", ""),
                "role": "doctor",
                "name": d.get("name", ""),
                "email": d.get("email", ""),
                "phone": d.get("phone", ""),
                "detail": " · ".join(filter(None, [d.get("specialty"), d.get("hospital")])),
                "auth_method": "Google" if d.get("google_sub") else "PIN",
                "created_at": d.get("created_at", ""),
            })
        for s in self.staff_users.values():
            accounts.append({
                "sahayak_id": s.get("sahayak_id", ""),
                "role": s.get("role", "asha"),
                "name": s.get("name", ""),
                "email": s.get("email", ""),
                "phone": s.get("phone", ""),
                "detail": s.get("hospital", "Hosahalli Block PHC"),
                "auth_method": "Google" if s.get("google_sub") else "PIN",
                "created_at": s.get("created_at", ""),
            })
        for p in self.patients.values():
            accounts.append({
                "sahayak_id": p.get("sahayak_id") or p.get("id", ""),
                "role": "patient",
                "name": p.get("name", ""),
                "email": p.get("email", ""),
                "phone": p.get("phone", ""),
                "detail": " · ".join(filter(None, [p.get("village"), p.get("category")])),
                "auth_method": "Google" if p.get("google_sub") else "OTP / PIN",
                "created_at": p.get("created_at") or p.get("last_visit", ""),
            })
        role_order = {"doctor": 0, "asha": 1, "supervisor": 2, "patient": 3}
        return sorted(accounts, key=lambda a: (role_order.get(a["role"], 9), a["sahayak_id"]))


store = Store(persist_path=_default_persist_path())
