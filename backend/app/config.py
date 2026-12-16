"""应用配置：统一从环境变量 / .env 读取。"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, str(default)))
    except (TypeError, ValueError):
        return default


class Settings:
    """轻量配置对象。"""

    def __init__(self) -> None:
        self.app_name = os.getenv("APP_NAME", "语脉 LinguaPulse · 外语学习人格测评与 AI 伴学")
        self.app_version = "2.0.0"

        default_db = (BASE_DIR / "data" / "app.db").as_posix()
        self.database_url = os.getenv("DATABASE_URL", "").strip() or (
            f"sqlite:///{default_db}"
        )

        self.jwt_secret = os.getenv(
            "JWT_SECRET", "dev-only-secret-please-change-in-production"
        )
        self.jwt_algorithm = "HS256"
        self.access_token_expire_days = _env_int("ACCESS_TOKEN_EXPIRE_DAYS", 7)

        origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
        self.cors_origins = [item.strip() for item in origins.split(",") if item.strip()]

        self.admin_username = os.getenv("ADMIN_USERNAME", "admin").strip() or "admin"
        self.admin_password = os.getenv("ADMIN_PASSWORD", "admin123")
        self.admin_nickname = os.getenv("ADMIN_NICKNAME", "管理员")

        self.llm_api_key = os.getenv("LLM_API_KEY", "").strip()
        self.llm_base_url = (
            os.getenv("LLM_BASE_URL", "https://api.openai.com/v1").strip().rstrip("/")
        )
        self.llm_model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()
        self.llm_timeout = _env_float("LLM_TIMEOUT", 30.0)
        self.llm_temperature = _env_float("LLM_TEMPERATURE", 0.7)
        self.llm_max_tokens = _env_int("LLM_MAX_TOKENS", 2048)
        self.llm_history_messages = _env_int("LLM_HISTORY_MESSAGES", 8)

        # 腾讯云智聆口语评测（SOE）默认配置（可被后台 system_settings 动态覆盖）
        self.tencent_secret_id = os.getenv("TENCENT_SECRET_ID", "").strip()
        self.tencent_secret_key = os.getenv("TENCENT_SECRET_KEY", "").strip()
        self.tencent_soe_app_id = os.getenv("TENCENT_SOE_APP_ID", "").strip()
        self.tencent_soe_region = os.getenv("TENCENT_SOE_REGION", "ap-guangzhou").strip() or "ap-guangzhou"
        self.tencent_soe_score_coeff = _env_float("TENCENT_SOE_SCORE_COEFF", 2.0)

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_api_key)

    @property
    def ai_mode(self) -> str:
        return "llm" if self.llm_enabled else "unconfigured"


settings = Settings()
