import time

from fastapi import APIRouter

from app.config import settings
from app.services import risk
from app.services.store import store

router = APIRouter(tags=["health"])

_STARTED_AT = time.monotonic()


@router.get("/health")
def health():
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.version,
        "ai_enabled": settings.ai_enabled,
        "engine": "ai" if settings.ai_enabled else "rule-based",
        "storage": "json-file" if store.persist_path else "memory",
        "uptime_seconds": round(time.monotonic() - _STARTED_AT, 1),
        "patients_count": len(store.patients),
        "open_alerts": sum(not a["action_taken"] for a in store.alerts),
        "rules_count": len(risk.RULES),
        "last_synced_at": store.last_synced_at,
    }
