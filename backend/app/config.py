"""Central settings. Everything is optional so the app starts without a .env file."""
import os


class Settings:
    app_name: str = "Sahayak API"
    version: str = "1.0.0"
    ai_api_key: str = os.getenv("AI_API_KEY", "")
    ai_provider: str = os.getenv("AI_PROVIDER", "anthropic")
    demo_mode: bool = os.getenv("SAHAYAK_DEMO_MODE", "true").lower() in ("1", "true", "yes")
    cors_origins: list[str] = [
        o.strip()
        for o in os.getenv(
            "SAHAYAK_CORS_ORIGINS",
            "http://localhost:3000,http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if o.strip()
    ]

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_api_key)


settings = Settings()
