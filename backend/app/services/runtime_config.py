"""动态系统配置服务：数据库 system_settings 优先于 .env，实现后台配置大模型即时生效。"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import SystemSetting
from ..utils import utcnow

_LLM_KEYS = {
    "llm_api_key",
    "llm_base_url",
    "llm_model",
    "llm_temperature",
    "llm_max_tokens",
    "llm_history_messages",
    "llm_timeout",
    "system_prompt_extra",
}

_SOE_KEYS = {
    "tencent_secret_id",
    "tencent_secret_key",
    "tencent_soe_app_id",
    "tencent_soe_region",
    "tencent_soe_score_coeff",
}


@dataclass
class RuntimeLLMConfig:
    api_key: str
    base_url: str
    model: str
    temperature: float
    max_tokens: int
    history_messages: int
    timeout: float
    system_prompt_extra: str

    @property
    def enabled(self) -> bool:
        return bool(self.api_key and self.base_url and self.model)

    @property
    def ai_mode(self) -> str:
        return "llm" if self.enabled else "unconfigured"


def mask_api_key(raw: str) -> str:
    value = (raw or "").strip()
    if not value:
        return ""
    if len(value) <= 8:
        return "*" * len(value)
    return f"{value[:4]}{'*' * min(12, len(value) - 8)}{value[-4:]}"


def _read_db_map(db: Session) -> dict[str, str]:
    rows = (
        db.execute(select(SystemSetting).where(SystemSetting.key.in_(_LLM_KEYS)))
        .scalars()
        .all()
    )
    return {row.key: row.value for row in rows}


def _to_float(raw: str | None, fallback: float) -> float:
    if raw is None or raw == "":
        return fallback
    try:
        return float(raw)
    except ValueError:
        return fallback


def _to_int(raw: str | None, fallback: int) -> int:
    if raw is None or raw == "":
        return fallback
    try:
        return int(float(raw))
    except ValueError:
        return fallback


def get_effective_llm_config(db: Session) -> RuntimeLLMConfig:
    db_map = _read_db_map(db)

    api_key = db_map.get("llm_api_key")
    if api_key is None:
        api_key = settings.llm_api_key

    base_url = db_map.get("llm_base_url")
    if base_url is None or not base_url.strip():
        base_url = settings.llm_base_url

    model = db_map.get("llm_model")
    if model is None or not model.strip():
        model = settings.llm_model

    return RuntimeLLMConfig(
        api_key=(api_key or "").strip(),
        base_url=(base_url or "https://api.openai.com/v1").strip().rstrip("/"),
        model=(model or "gpt-4o-mini").strip(),
        temperature=max(0.0, min(1.5, _to_float(db_map.get("llm_temperature"), settings.llm_temperature))),
        max_tokens=max(128, min(4096, _to_int(db_map.get("llm_max_tokens"), settings.llm_max_tokens))),
        history_messages=max(0, min(30, _to_int(db_map.get("llm_history_messages"), settings.llm_history_messages))),
        timeout=max(5.0, min(120.0, _to_float(db_map.get("llm_timeout"), settings.llm_timeout))),
        system_prompt_extra=(db_map.get("system_prompt_extra") or "").strip(),
    )


def save_llm_config(db: Session, updates: dict[str, str]) -> RuntimeLLMConfig:
    now = utcnow()
    for key, value in updates.items():
        if key not in _LLM_KEYS:
            continue
        existing = db.get(SystemSetting, key)
        if existing is None:
            db.add(SystemSetting(key=key, value=value, updated_at=now))
        else:
            existing.value = value
            existing.updated_at = now
    db.commit()
    return get_effective_llm_config(db)


def serialize_public_llm_config(cfg: RuntimeLLMConfig) -> dict:
    return {
        "configured": cfg.enabled,
        "ai_mode": cfg.ai_mode,
        "base_url": cfg.base_url,
        "model": cfg.model,
        "api_key_masked": mask_api_key(cfg.api_key),
        "has_api_key": bool(cfg.api_key),
        "temperature": cfg.temperature,
        "max_tokens": cfg.max_tokens,
        "history_messages": cfg.history_messages,
        "timeout": cfg.timeout,
        "system_prompt_extra": cfg.system_prompt_extra,
    }


@dataclass
class RuntimeTencentSOEConfig:
    secret_id: str
    secret_key: str
    soe_app_id: str
    region: str
    score_coeff: float

    @property
    def enabled(self) -> bool:
        return bool(self.secret_id and self.secret_key)


def get_effective_soe_config(db: Session) -> RuntimeTencentSOEConfig:
    rows = (
        db.execute(select(SystemSetting).where(SystemSetting.key.in_(_SOE_KEYS)))
        .scalars()
        .all()
    )
    db_map = {row.key: row.value for row in rows}

    secret_id = db_map.get("tencent_secret_id")
    if secret_id is None:
        secret_id = settings.tencent_secret_id

    secret_key = db_map.get("tencent_secret_key")
    if secret_key is None:
        secret_key = settings.tencent_secret_key

    soe_app_id = db_map.get("tencent_soe_app_id")
    if soe_app_id is None:
        soe_app_id = settings.tencent_soe_app_id

    region = db_map.get("tencent_soe_region")
    if region is None or not region.strip():
        region = settings.tencent_soe_region

    coeff = _to_float(db_map.get("tencent_soe_score_coeff"), settings.tencent_soe_score_coeff)

    return RuntimeTencentSOEConfig(
        secret_id=(secret_id or "").strip(),
        secret_key=(secret_key or "").strip(),
        soe_app_id=(soe_app_id or "").strip(),
        region=(region or "ap-guangzhou").strip(),
        score_coeff=max(1.0, min(4.0, coeff)),
    )


def save_soe_config(db: Session, updates: dict[str, str]) -> RuntimeTencentSOEConfig:
    now = utcnow()
    for key, value in updates.items():
        if key not in _SOE_KEYS:
            continue
        existing = db.get(SystemSetting, key)
        if existing is None:
            db.add(SystemSetting(key=key, value=value, updated_at=now))
        else:
            existing.value = value
            existing.updated_at = now
    db.commit()
    return get_effective_soe_config(db)


def serialize_public_soe_config(cfg: RuntimeTencentSOEConfig) -> dict:
    return {
        "configured": cfg.enabled,
        "secret_id_masked": mask_api_key(cfg.secret_id),
        "has_secret_id": bool(cfg.secret_id),
        "secret_key_masked": mask_api_key(cfg.secret_key),
        "has_secret_key": bool(cfg.secret_key),
        "soe_app_id": cfg.soe_app_id,
        "region": cfg.region,
        "score_coeff": cfg.score_coeff,
    }
