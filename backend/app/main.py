from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import auth, briefing, health, patients, supervisor, translator, visits

app = FastAPI(title=settings.app_name, version=settings.version)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth.router, health.router, patients.router, visits.router, briefing.router, supervisor.router, translator.router):
    app.include_router(r, prefix="/api")
