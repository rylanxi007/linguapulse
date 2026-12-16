"""数据库连接与会话管理。

注意：项目可能位于 /mnt/c（9P 挂载盘），因此这里**不开启 SQLite WAL 模式**，
并支持通过 .env 的 DATABASE_URL 把数据库放到 WSL 原生路径。
"""

from __future__ import annotations

from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


_url = make_url(settings.database_url)
_is_sqlite = _url.get_backend_name() == "sqlite"

# SQLite 文件所在目录不存在时自动创建（仅对文件型 SQLite 生效）。
if _is_sqlite and _url.database and _url.database != ":memory:":
    Path(_url.database).expanduser().parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False} if _is_sqlite else {},
    pool_pre_ping=True,
    future=True,
)


if _is_sqlite:

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):  # noqa: ANN001
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        # 明确不启用 WAL：9P 挂载盘上 WAL 可能导致文件锁异常。
        cursor.close()


SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """首次启动自动建表，并平滑补齐新增列（保留已有真实用户与配置数据）。"""
    from . import models  # noqa: F401  确保模型已注册到 Base.metadata

    Base.metadata.create_all(bind=engine)

    # 轻量级列补齐：保证旧库升级后不丢数据
    inspector = inspect(engine)
    if inspector.has_table("assessment_results"):
        cols = {col["name"] for col in inspector.get_columns("assessment_results")}
        if "ai_strategy_hint" not in cols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE assessment_results ADD COLUMN ai_strategy_hint TEXT")
                )
        if "target_language" not in cols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE assessment_results ADD COLUMN target_language VARCHAR(16) NOT NULL DEFAULT 'en'")
                )
    if inspector.has_table("user_profiles"):
        pcols = {col["name"] for col in inspector.get_columns("user_profiles")}
        if "target_language" not in pcols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE user_profiles ADD COLUMN target_language VARCHAR(16) NOT NULL DEFAULT 'en'")
                )
    if inspector.has_table("expression_materials"):
        mcols = {col["name"] for col in inspector.get_columns("expression_materials")}
        if "target_language" not in mcols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE expression_materials ADD COLUMN target_language VARCHAR(16) NOT NULL DEFAULT 'en'")
                )
    if inspector.has_table("impromptu_topics"):
        tcols = {col["name"] for col in inspector.get_columns("impromptu_topics")}
        if "target_language" not in tcols:
            with engine.begin() as conn:
                conn.execute(
                    text("ALTER TABLE impromptu_topics ADD COLUMN target_language VARCHAR(16) NOT NULL DEFAULT 'en'")
                )
