"""注册 / 登录接口。"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..errors import ApiError
from ..models import AssessmentResult, User, UserProfile
from ..responses import ok
from ..schemas import LoginIn, ProfileIn, RegisterIn
from ..security import create_access_token, hash_password, verify_password
from ..services.context import (
    collect_learning_footprint,
    get_latest_assessment,
    profile_to_dict,
    serialize_user,
)
from ..services.scoring import serialize_assessment_summary

router = APIRouter(tags=["auth"])


def _find_user(db: Session, username: str) -> User | None:
    return (
        db.execute(
            select(User).where(func.lower(User.username) == username.strip().lower())
        )
        .scalars()
        .first()
    )


def _bind_assessment(db: Session, user: User, assessment_id: str | None) -> None:
    """把游客测评记录绑定到账号；无效或已属他人的记录安全忽略。"""
    if not assessment_id:
        return
    assessment = db.get(AssessmentResult, assessment_id)
    if assessment is None:
        return
    if assessment.user_id is None or assessment.user_id == user.id:
        assessment.user_id = user.id
        if user.profile is not None and getattr(assessment, "target_language", None):
            user.profile.target_language = assessment.target_language


def _apply_profile(profile: UserProfile, data: ProfileIn) -> None:
    provided = data.model_fields_set
    if "grade" in provided:
        profile.grade = (data.grade or "").strip() or None
    if "major_category" in provided:
        profile.major_category = (data.major_category or "").strip() or None
    if "self_level" in provided:
        profile.self_level = (data.self_level or "").strip() or None
    if "target_language" in provided and data.target_language:
        profile.target_language = data.target_language.strip().lower()
    if "interests" in provided:
        profile.interests = data.interests or []
    if "learning_goal" in provided:
        profile.learning_goal = (data.learning_goal or "").strip() or None
    if "pain_points" in provided:
        profile.pain_points = data.pain_points or []
    if "weekly_hours" in provided:
        profile.weekly_hours = (data.weekly_hours or "").strip() or None


def _auth_payload(user: User, db: Session) -> dict:
    token = create_access_token(user_id=user.id, username=user.username, role=user.role)
    assessment = get_latest_assessment(db, user.id)
    footprint = collect_learning_footprint(db, user.id)
    user_dict = serialize_user(user)
    return {
        "token": token,
        "user": user_dict,
        "full_profile": {
            "user": user_dict,
            "latest_assessment": (
                serialize_assessment_summary(assessment) if assessment else None
            ),
            "profile": profile_to_dict(user.profile),
            "learning_summary": footprint["summary"],
        },
    }


@router.post("/auth/register")
def register(payload: RegisterIn, db: Session = Depends(get_db)) -> dict:
    if _find_user(db, payload.username) is not None:
        raise ApiError(409, 40901, "用户名或邮箱已被注册")

    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        nickname=payload.nickname or payload.username,
        role="user",
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(409, 40901, "用户名或邮箱已被注册") from exc

    profile = UserProfile(user_id=user.id, interests=[], pain_points=[])
    if payload.profile is not None:
        _apply_profile(profile, payload.profile)
    db.add(profile)
    _bind_assessment(db, user, payload.assessment_id)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise ApiError(409, 40901, "用户名或邮箱已被注册") from exc

    db.refresh(user)
    return ok(_auth_payload(user, db))


@router.post("/auth/login")
def login(payload: LoginIn, db: Session = Depends(get_db)) -> dict:
    user = _find_user(db, payload.username)
    if user is None or not verify_password(payload.password, user.password_hash):
        raise ApiError(401, 40101, "用户名或密码错误")

    _bind_assessment(db, user, payload.assessment_id)
    db.commit()
    db.refresh(user)
    return ok(_auth_payload(user, db))
