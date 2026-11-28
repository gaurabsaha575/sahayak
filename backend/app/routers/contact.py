"""Contact & Support Mail routes for Doctors, ASHA Workers, and Patients."""
from fastapi import APIRouter, Depends

from app.models.schemas import ContactMessageRequest
from app.services.security import get_current_user
from app.services.store import store

router = APIRouter(prefix="/contact", tags=["contact"])


def _resolve_sender_contact(user: dict) -> tuple[str, str, str]:
    """Look up stored email & phone for the authenticated user."""
    role = (user.get("role") or "").lower()
    ident = user.get("sahayak_id") or user.get("sub") or ""
    acct = None
    if role == "doctor":
        acct = store.find_doctor(ident)
    elif role in ("asha", "supervisor"):
        acct = store.find_staff_user(role, ident)
    elif role == "patient":
        acct = store.find_patient_auth(ident)
    email = (acct or {}).get("email", "")
    phone = (acct or {}).get("phone", "")
    sahayak_id = (acct or {}).get("sahayak_id") or user.get("sahayak_id") or user.get("sub") or ""
    return sahayak_id, email, phone


@router.post("")
def send_contact_message(req: ContactMessageRequest, user: dict = Depends(get_current_user)):
    sahayak_id, stored_email, stored_phone = _resolve_sender_contact(user)
    reply_email = req.reply_email.strip() or stored_email
    msg = store.add_contact_message(
        sender_id=user.get("sub") or sahayak_id,
        sahayak_id=sahayak_id,
        sender_name=user.get("name") or "Sahayak User",
        sender_role=user.get("role") or "patient",
        sender_email=reply_email,
        sender_phone=stored_phone,
        subject=req.subject,
        category=req.category,
        priority=req.priority,
        message=req.message,
    )
    store.record_audit(
        sahayak_id,
        user.get("role", "user"),
        "CONTACT_SENT",
        msg["id"],
        f"Subject={req.subject[:60]}",
    )
    return msg


@router.get("/mine")
def list_my_messages(user: dict = Depends(get_current_user)):
    ident = user.get("sahayak_id") or user.get("sub") or ""
    return {"messages": store.list_contact_messages(sender_id=ident)}
