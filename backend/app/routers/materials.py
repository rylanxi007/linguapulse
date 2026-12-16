"""模块 3：表达素材库接口（按话题/分类查阅、收藏、批量背诵掌握度）。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..errors import ApiError
from ..models import ExpressionMaterial, User, UserMaterialBookmark
from ..responses import ok
from ..utils import utcnow

router = APIRouter(tags=["materials"])


class MasteryUpdateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    mastery_status: str = Field(..., pattern="^(new|learning|mastered)$")


@router.get("/materials")
def list_materials(
    topic: str | None = Query(None),
    category: str | None = Query(None),
    level: str | None = Query(None),
    keyword: str | None = Query(None),
    bookmarked_only: bool = Query(False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    all_rows = (
        db.execute(select(ExpressionMaterial).order_by(ExpressionMaterial.id.asc()))
        .scalars()
        .all()
    )
    bookmarks = {
        b.material_id: b
        for b in db.execute(
            select(UserMaterialBookmark).where(UserMaterialBookmark.user_id == user.id)
        )
        .scalars()
        .all()
    }

    topics = list(dict.fromkeys(r.topic for r in all_rows))
    categories = ["课堂句式", "过渡句", "观点句型", "同义替换"]

    items: list[dict] = []
    bookmarked_count = 0
    mastered_count = 0

    for row in all_rows:
        bm = bookmarks.get(row.id)
        is_bm = bool(bm and bm.bookmarked)
        mastery = bm.mastery_status if bm else "new"
        review_count = bm.review_count if bm else 0

        if is_bm:
            bookmarked_count += 1
        if mastery == "mastered":
            mastered_count += 1

        if topic and row.topic != topic:
            continue
        if category and row.category != category:
            continue
        if level and row.level != level:
            continue
        if bookmarked_only and not is_bm:
            continue
        if keyword and keyword.strip():
            kw = keyword.strip().lower()
            hay = " ".join(
                [
                    row.topic,
                    row.category,
                    row.content_en,
                    row.content_zh,
                    row.example_en,
                    row.usage_note,
                    " ".join(row.synonyms or []),
                ]
            ).lower()
            if kw not in hay:
                continue

        items.append(
            {
                "id": row.id,
                "topic": row.topic,
                "category": row.category,
                "level": row.level,
                "content_en": row.content_en,
                "content_zh": row.content_zh,
                "example_en": row.example_en,
                "synonyms": row.synonyms or [],
                "usage_note": row.usage_note,
                "bookmarked": is_bm,
                "mastery_status": mastery,
                "review_count": review_count,
            }
        )

    return ok(
        {
            "topics": topics,
            "categories": categories,
            "stats": {
                "total": len(all_rows),
                "bookmarked": bookmarked_count,
                "mastered": mastered_count,
            },
            "items": items,
        }
    )


@router.post("/materials/{material_id}/bookmark")
def toggle_bookmark(
    material_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    mat = db.get(ExpressionMaterial, material_id)
    if mat is None:
        raise ApiError(404, 40401, "表达素材不存在")

    existing = (
        db.execute(
            select(UserMaterialBookmark).where(
                UserMaterialBookmark.user_id == user.id,
                UserMaterialBookmark.material_id == material_id,
            )
        )
        .scalars()
        .first()
    )

    if existing is None:
        existing = UserMaterialBookmark(
            user_id=user.id,
            material_id=material_id,
            bookmarked=True,
            mastery_status="learning",
            review_count=0,
        )
        db.add(existing)
    else:
        existing.bookmarked = not existing.bookmarked
        existing.updated_at = utcnow()

    db.commit()
    db.refresh(existing)
    return ok(
        {
            "material_id": material_id,
            "bookmarked": existing.bookmarked,
            "mastery_status": existing.mastery_status,
            "review_count": existing.review_count,
        }
    )


@router.patch("/materials/{material_id}/mastery")
def update_mastery(
    material_id: int,
    payload: MasteryUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    mat = db.get(ExpressionMaterial, material_id)
    if mat is None:
        raise ApiError(404, 40401, "表达素材不存在")

    existing = (
        db.execute(
            select(UserMaterialBookmark).where(
                UserMaterialBookmark.user_id == user.id,
                UserMaterialBookmark.material_id == material_id,
            )
        )
        .scalars()
        .first()
    )

    if existing is None:
        existing = UserMaterialBookmark(
            user_id=user.id,
            material_id=material_id,
            bookmarked=False,
            mastery_status=payload.mastery_status,
            review_count=1,
        )
        db.add(existing)
    else:
        existing.mastery_status = payload.mastery_status
        existing.review_count += 1
        existing.updated_at = utcnow()

    db.commit()
    db.refresh(existing)
    return ok(
        {
            "material_id": material_id,
            "bookmarked": existing.bookmarked,
            "mastery_status": existing.mastery_status,
            "review_count": existing.review_count,
        }
    )
