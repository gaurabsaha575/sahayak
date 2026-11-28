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
        # id, name, age, category, pregnancy_month, child_age_days, village, phone, symptoms, bp, iron weeks, vaccine due
        ("p1", "Lakshmi", 28, "pregnant", 7, None, "Hosahalli", "+91 98450 23101", ["high_bp", "swelling"], (150, 95), 3, False),
        ("p2", "Sunita", 24, "pregnant", 8, None, "Hosahalli", "+91 98450 23102", ["reduced_movement"], (122, 78), None, False),
        ("p3", "Meena", 22, "pregnant", 4, None, "Kanakapura Road", "+91 98450 23103", [], (110, 70), None, False),
        ("p4", "Baby Arun", None, "infant", None, 70, "Kanakapura Road", "+91 98450 23104", [], (None, None), None, True),
        ("p5", "Baby Diya", None, "infant", None, 20, "Hosahalli", "+91 98450 23105", [], (None, None), None, False),
        ("p6", "Kamalamma", 68, "elderly", None, None, "Ward 12", "+91 98450 23106", ["high_bp"], (160, 100), None, False),
    ]
    out = []
    for pid, name, age, cat, pm, cd, village, phone, sym, bp, iron, vac in base:
        fields = extractor.empty_fields() | {
            "patient_id": pid, "patient_name": name, "category": cat, "age": age,
            "pregnancy_month": pm, "child_age_days": cd, "symptoms": sym,
            "bp_systolic": bp[0], "bp_diastolic": bp[1], "iron_missed_weeks": iron, "vaccine_due": vac,
        }
        r = risk.assess(fields)
        out.append({
            "id": pid,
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


class Store:
    def __init__(self, persist_path: Path | None = None):
        self.persist_path = persist_path
        self._ids = count(100)
        self.patients: dict[str, dict] = {}
        self.visits: list[dict] = []
        self.alerts: list[dict] = []
        self.audit_log: list[dict] = []
        self.processed_ops: dict[str, dict] = {}
        self.last_synced_at: str = _now_iso()
        if self.persist_path and self.persist_path.exists():
            self._load()
        else:
            self.reset()

    def _next_id(self, prefix: str) -> str:
        return f"{prefix}{next(self._ids)}"

    def _sync_id_counter(self):
        max_num = 99
        for pid in self.patients:
            if pid.startswith("p") and pid[1:].isdigit():
                max_num = max(max_num, int(pid[1:]))
        for a in self.alerts:
            aid = a.get("id", "")
            if aid.startswith("a") and aid[1:].isdigit():
                max_num = max(max_num, int(aid[1:]))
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
            self.audit_log = raw.get("audit_log", [])
            self.processed_ops = raw.get("processed_ops", {})
            self.last_synced_at = raw.get("last_synced_at") or _now_iso()
            self._sync_id_counter()
        except Exception:
            self.reset()

    def reset(self):
        self._ids = count(100)
        self.patients = {p["id"]: p for p in _seed_patients()}
        self.visits = []
        self.alerts = []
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
        self._save()

    def _enrich_patient(self, p: dict) -> dict:
        history = [v for v in self.visits if v["patient_id"] == p["id"]]
        history_sorted = sorted(history, key=lambda v: v["date"], reverse=True)[:8]
        return {**p, "visit_history": history_sorted}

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


store = Store(persist_path=_default_persist_path())
