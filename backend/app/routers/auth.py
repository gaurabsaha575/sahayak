from fastapi import APIRouter, HTTPException

from app.models.schemas import LoginRequest
from app.services.store import store

router = APIRouter(prefix="/auth", tags=["auth"])

DEMO_STAFF = {
    "asha": {
        "id": "asha_anitha",
        "name": "Anitha Rao",
        "role": "asha",
        "title": "ASHA Health Worker",
        "phc": "Hosahalli PHC · Sector 3",
        "phone": "+91 98450 10001",
    },
    "supervisor": {
        "id": "sup_kavitha",
        "name": "Dr. Kavitha Nair",
        "role": "supervisor",
        "title": "PHC Medical Officer / Supervisor",
        "phc": "Hosahalli Block PHC",
        "phone": "+91 98450 10002",
    },
}


@router.post("/login")
def login(req: LoginRequest):
    role = req.role.lower().strip()
    if role in ("asha", "supervisor"):
        staff = dict(DEMO_STAFF[role])
        if req.identifier.strip() and req.identifier.strip().lower() not in ("asha", "supervisor", "anitha", "kavitha"):
            staff["name"] = req.identifier.strip()
        return {
            "authenticated": True,
            "user": staff,
            "language": req.language,
            "token": f"demo-{role}-session",
        }

    if role == "patient":
        ident = req.identifier.strip().lower()
        patients = store.list_patients()
        match = None
        if ident:
            for p in patients:
                if (
                    p["id"].lower() == ident
                    or ident in p["name"].lower()
                    or ident in (p.get("phone") or "").replace(" ", "").lower()
                ):
                    match = p
                    break
        if not match and patients:
            match = patients[0]
        if not match:
            raise HTTPException(404, "No registered patient found")
        return {
            "authenticated": True,
            "user": {
                "id": match["id"],
                "name": match["name"],
                "role": "patient",
                "village": match.get("village", ""),
                "phone": match.get("phone", ""),
            },
            "patient": match,
            "asha_contact": DEMO_STAFF["asha"],
            "language": req.language,
            "token": f"demo-patient-{match['id']}",
        }

    raise HTTPException(400, "Invalid login role")
