"""健康检查（实时反映后台动态配置的大模型状态）。"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..responses import ok
from ..services.runtime_config import get_effective_llm_config, get_effective_soe_config

router = APIRouter(tags=["health"])


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    cfg = get_effective_llm_config(db)
    soe = get_effective_soe_config(db)
    return ok(
        {
            "status": "running",
            "ai_mode": cfg.ai_mode,
            "soe_configured": soe.enabled,
            "app": settings.app_name,
            "version": settings.app_version,
            "llm_model": cfg.model if cfg.enabled else None,
        }
    )
