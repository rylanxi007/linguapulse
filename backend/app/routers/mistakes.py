"""模块 5：个人错题 & 问题收藏本接口（自动归集 + 手动/伴学收藏 + 复习回看）。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..errors import ApiError
from ..models import User, UserMistake
from ..responses import ok
from ..utils import iso_z, utcnow

router = APIRouter(tags=["mistakes"])


class MistakeCreateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    category: str = Field(default="grammar", pattern="^(pronunciation|grammar|expression)$")
    original_text: str = Field(..., min_length=1, max_length=600)
    corrected_text: str = Field(..., min_length=1, max_length=600)
    phonetic_tip: str = Field(default="", max_length=160)
    explanation: str = Field(default="", max_length=800)
    source_type: str = Field(default="manual", pattern="^(impromptu|assistant|manual)$")
    source_label: str = Field(default="手动收藏", max_length=128)


class MistakeStatusIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    status: str = Field(..., pattern="^(pending|mastered)$")


def _serialize_mistake(row: UserMistake) -> dict:
    return {
        "id": row.id,
        "source_type": row.source_type,
        "source_label": row.source_label,
        "category": row.category,
        "original_text": row.original_text,
        "corrected_text": row.corrected_text,
        "phonetic_tip": row.phonetic_tip,
        "explanation": row.explanation,
        "status": row.status,
        "review_count": row.review_count,
        "created_at": iso_z(row.created_at),
        "last_reviewed_at": iso_z(row.last_reviewed_at) if row.last_reviewed_at else None,
    }


@router.get("/mistakes")
def list_mistakes(
    category: str | None = Query(None),
    status: str | None = Query(None),
    keyword: str | None = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = (
        db.execute(
            select(UserMistake)
            .where(UserMistake.user_id == user.id)
            .order_by(UserMistake.created_at.desc(), UserMistake.id.desc())
        )
        .scalars()
        .all()
    )

    pending_count = sum(1 for r in rows if r.status == "pending")
    mastered_count = sum(1 for r in rows if r.status == "mastered")
    pron_count = sum(1 for r in rows if r.category == "pronunciation")
    grammar_count = sum(1 for r in rows if r.category == "grammar")
    expr_count = sum(1 for r in rows if r.category == "expression")

    filtered: list[dict] = []
    for r in rows:
        if category and r.category != category:
            continue
        if status and r.status != status:
            continue
        if keyword and keyword.strip():
            kw = keyword.strip().lower()
            hay = " ".join(
                [r.original_text, r.corrected_text, r.phonetic_tip, r.explanation, r.source_label]
            ).lower()
            if kw not in hay:
                continue
        filtered.append(_serialize_mistake(r))

    return ok(
        {
            "stats": {
                "total": len(rows),
                "pending": pending_count,
                "mastered": mastered_count,
                "pronunciation": pron_count,
                "grammar": grammar_count,
                "expression": expr_count,
            },
            "items": filtered,
        }
    )


@router.post("/mistakes")
def create_mistake(
    payload: MistakeCreateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    item = UserMistake(
        user_id=user.id,
        source_type=payload.source_type,
        source_label=payload.source_label.strip() or "个人收藏",
        category=payload.category,
        original_text=payload.original_text.strip(),
        corrected_text=payload.corrected_text.strip(),
        phonetic_tip=payload.phonetic_tip.strip(),
        explanation=payload.explanation.strip(),
        status="pending",
        review_count=0,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ok(_serialize_mistake(item))


@router.patch("/mistakes/{mistake_id}/status")
def update_mistake_status(
    mistake_id: int,
    payload: MistakeStatusIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    item = db.get(UserMistake, mistake_id)
    if item is None or item.user_id != user.id:
        raise ApiError(404, 40401, "错题记录不存在")

    item.status = payload.status
    item.review_count += 1
    item.last_reviewed_at = utcnow()
    db.commit()
    db.refresh(item)
    return ok(_serialize_mistake(item))


@router.delete("/mistakes/{mistake_id}")
def delete_mistake(
    mistake_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    item = db.get(UserMistake, mistake_id)
    if item is None or item.user_id != user.id:
        raise ApiError(404, 40401, "错题记录不存在")

    db.delete(item)
    db.commit()
    return ok({"deleted": True, "id": mistake_id})
