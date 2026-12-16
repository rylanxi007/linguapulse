"""数据库初始化：建表 + 预置管理员账号。"""

from __future__ import annotations

import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .data.materials_seed import INITIAL_IMPROMPTU_TOPICS, INITIAL_MATERIALS
from .models import ExpressionMaterial, ImpromptuTopic, User
from .security import hash_password

logger = logging.getLogger("app.seed")


def ensure_initial_content(db: Session) -> None:
    """仅当素材库/话题池为空时写入精选内容（绝不插入任何假用户或假练习记录）。"""
    mat_count = db.scalar(select(func.count()).select_from(ExpressionMaterial)) or 0
    if mat_count == 0:
        for item in INITIAL_MATERIALS:
            db.add(ExpressionMaterial(**item))
        db.commit()
        logger.info("已初始化 %d 条精选表达素材", len(INITIAL_MATERIALS))

    topic_count = db.scalar(select(func.count()).select_from(ImpromptuTopic)) or 0
    if topic_count == 0:
        for item in INITIAL_IMPROMPTU_TOPICS:
            db.add(ImpromptuTopic(**item))
        db.commit()
        logger.info("已初始化 %d 道即兴表达话题", len(INITIAL_IMPROMPTU_TOPICS))


def ensure_admin(db: Session) -> User:
    """确保管理员账号存在；已存在时不重置密码（避免覆盖线上修改）。"""
    admin = (
        db.execute(
            select(User).where(func.lower(User.username) == settings.admin_username.lower())
        )
        .scalars()
        .first()
    )
    if admin is not None:
        if admin.role != "admin":
            admin.role = "admin"
            db.commit()
            logger.info("已将账号 %s 提升为管理员", admin.username)
        return admin

    admin = User(
        username=settings.admin_username,
        password_hash=hash_password(settings.admin_password),
        nickname=settings.admin_nickname,
        role="admin",
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    logger.info("已创建管理员账号：%s", settings.admin_username)
    return admin
