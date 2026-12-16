"""登录用户的个人特征画像查询、修改与清空/注销。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import AssessmentResult, ChatMessage, User, UserProfile
from ..responses import ok
from ..schemas import ProfileUpdateIn
from ..services.context import (
    collect_learning_footprint,
    get_latest_assessment,
    profile_to_dict,
    serialize_user,
)
from ..services.scoring import serialize_assessment_summary
from ..utils import utcnow
from .auth import _apply_profile

router = APIRouter(tags=["user"])


def _profile_payload(user: User, db: Session) -> dict:
    assessment = get_latest_assessment(db, user.id)
    footprint = collect_learning_footprint(db, user.id)
    return {
        "user": serialize_user(user),
        "latest_assessment": (
            serialize_assessment_summary(assessment) if assessment else None
        ),
        "profile": profile_to_dict(user.profile),
        "learning_summary": footprint["summary"],
    }


@router.get("/user/profile")
def get_profile(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> dict:
    return ok(_profile_payload(user, db))


@router.patch("/user/profile")
def update_profile(
    payload: ProfileUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    provided = payload.model_fields_set

    if "nickname" in provided and payload.nickname:
        user.nickname = payload.nickname

    if payload.profile is not None:
        profile = user.profile
        if profile is None:
            profile = UserProfile(user_id=user.id, interests=[], pain_points=[])
            db.add(profile)
            user.profile = profile
        _apply_profile(profile, payload.profile)
        profile.updated_at = utcnow()

    db.commit()
    db.refresh(user)
    return ok(_profile_payload(user, db))


@router.delete("/user/profile")
def delete_profile(
    delete_account: bool = Query(False, description="true 时注销账号并删除账号数据"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    if delete_account:
        db.execute(
            update(AssessmentResult)
            .where(AssessmentResult.user_id == user.id)
            .values(user_id=None)
        )
        db.execute(delete(ChatMessage).where(ChatMessage.user_id == user.id))
        db.execute(delete(UserProfile).where(UserProfile.user_id == user.id))
        db.execute(delete(User).where(User.id == user.id))
        db.commit()
        return ok({"deleted": True})

    profile = user.profile
    if profile is None:
        profile = UserProfile(user_id=user.id, interests=[], pain_points=[])
        db.add(profile)
        user.profile = profile
    else:
        profile.grade = None
        profile.major_category = None
        profile.self_level = None
        profile.interests = []
        profile.learning_goal = None
        profile.pain_points = []
        profile.weekly_hours = None
        profile.updated_at = utcnow()
    db.commit()
    return ok({"deleted": True})
