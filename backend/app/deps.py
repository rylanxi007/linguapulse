"""依赖注入：JWT 用户解析与管理员权限校验。"""

from __future__ import annotations

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .errors import ApiError
from .models import User
from .security import TokenError, decode_access_token

_bearer = HTTPBearer(auto_error=False)


def _resolve_user(
    credentials: HTTPAuthorizationCredentials | None, db: Session
) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
    except TokenError as exc:
        raise ApiError(401, 40101, str(exc)) from exc

    subject = payload.get("sub")
    try:
        user_id = int(subject)
    except (TypeError, ValueError) as exc:
        raise ApiError(401, 40101, "登录凭证无效，请重新登录") from exc

    user = db.get(User, user_id)
    if user is None:
        raise ApiError(401, 40101, "账号不存在或已被注销")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    user = _resolve_user(credentials, db)
    if user is None:
        raise ApiError(401, 40101, "未登录或 Token 已过期")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User | None:
    """匿名可访问接口使用：带合法 Token 时自动关联用户，否则按匿名处理。

    过期/损坏的 Token 不应阻塞游客提交测评，因此这里静默降级为匿名。
    """
    try:
        return _resolve_user(credentials, db)
    except ApiError:
        return None


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise ApiError(403, 40301, "无管理员权限")
    return user
