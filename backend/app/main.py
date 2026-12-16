"""应用入口。

本地启动：
    cd backend
    ./run.sh
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import SessionLocal, init_db
from .errors import register_exception_handlers
from .responses import ok
from .routers import admin, ai, assessment, auth, health, impromptu, materials, mistakes, oral_diagnosis, tts, user
from .seed import ensure_admin, ensure_initial_content

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("app.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        ensure_admin(db)
        ensure_initial_content(db)
    logger.info(
        "语脉后端已启动：CORS=%s，AI 模式=%s", settings.cors_origins, settings.ai_mode
    )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="语脉 LinguaPulse · 外语学习人格测评与 AI 个性化伴学后端 API（纯真实数据持久化）",
    lifespan=lifespan,
)

_allow_all_origins = any(o in {"*", "0.0.0.0"} for o in settings.cors_origins)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[] if _allow_all_origins else settings.cors_origins,
    allow_origin_regex=".*" if _allow_all_origins else None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

register_exception_handlers(app)


@app.get("/", include_in_schema=False)
def root() -> dict:
    return ok(
        {
            "service": settings.app_name,
            "version": settings.app_version,
            "docs": "/docs",
            "api_prefix": "/api",
            "health": "/api/health",
        }
    )


api = APIRouter(prefix="/api")
api.include_router(health.router)
api.include_router(assessment.router)
api.include_router(auth.router)
api.include_router(user.router)
api.include_router(ai.router)
api.include_router(materials.router)
api.include_router(impromptu.router)
api.include_router(oral_diagnosis.router)
api.include_router(tts.router)
api.include_router(mistakes.router)
api.include_router(admin.router)
app.include_router(api)
