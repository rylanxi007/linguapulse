"""通用小工具：UTC 时间、序列化辅助。"""

from __future__ import annotations

from datetime import datetime, timezone


def utcnow() -> datetime:
    """返回不带时区信息的 UTC 时间，便于 SQLite 存储与比较。"""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def iso_z(value: datetime | None) -> str | None:
    """把数据库中的 UTC naive datetime 序列化为前端友好的 ISO8601（Z 结尾）。"""
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
