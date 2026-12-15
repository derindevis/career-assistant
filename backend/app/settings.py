"""Runtime configuration with safe development defaults and strict production checks."""

from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv


PROJECT_ROOT = Path(__file__).resolve().parents[2]
# Load local secrets from the gitignored project-root .env without overriding
# variables that are already set by the shell or container environment.
load_dotenv(PROJECT_ROOT / ".env", override=False)


@dataclass(frozen=True)
class Settings:
    environment: str
    secret_key: str
    allowed_origins: tuple[str, ...]
    data_directory: Path
    ollama_base_url: str
    ollama_model: str

    @property
    def production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    environment = os.getenv("APP_ENV", "development")
    configured_secret = os.getenv("APP_SECRET_KEY", "")
    if environment.lower() == "production" and len(configured_secret) < 32:
        raise RuntimeError("APP_SECRET_KEY must be at least 32 characters in production.")
    secret_key = configured_secret or "development-only-secret-change-before-deployment"
    raw_origins = os.getenv("APP_ALLOWED_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173")
    allowed_origins = tuple(origin.strip().rstrip("/") for origin in raw_origins.split(",") if origin.strip())
    if environment.lower() == "production" and not allowed_origins:
        raise RuntimeError("APP_ALLOWED_ORIGINS must list the public HTTPS origin in production.")
    return Settings(
        environment=environment,
        secret_key=secret_key,
        allowed_origins=allowed_origins,
        data_directory=Path(os.getenv("APP_DATA_DIR", str(PROJECT_ROOT / "data"))).resolve(),
        ollama_base_url=os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/"),
        ollama_model=os.getenv("OLLAMA_MODEL", "qwen2.5:3b"),
    )
