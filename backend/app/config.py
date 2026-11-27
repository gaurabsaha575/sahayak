"""Central settings. Everything is optional so the app starts without a .env file."""
import os


class Settings:
    app_name: str = "Sahayak API"
    version: str = "0.1.0"
    ai_api_key: str = os.getenv("AI_API_KEY", "")
    ai_provider: str = os.getenv("AI_PROVIDER", "anthropic")

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_api_key)


settings = Settings()
