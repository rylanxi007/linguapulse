"""趣味融合测评接口（免登录/已登录通用；提交由共享真实 AI 实时分析生成画像）。"""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..data.questions import (
    DEFAULT_COUNT,
    QUESTIONS,
    QUESTIONS_VERSION,
    normalize_language,
    public_questions,
)
from ..database import get_db
from ..deps import get_optional_user
from ..errors import ApiError
from ..models import AssessmentResult, User
from ..responses import ok
from ..schemas import AssessmentSubmitIn
from ..services.ai_assessment import analyze_assessment_with_ai
from ..services.runtime_config import get_effective_llm_config
from ..services.scoring import serialize_assessment

router = APIRouter(tags=["assessment"])


@router.get("/assessment/questions")
def get_questions(
    count: int = Query(DEFAULT_COUNT, ge=1, le=len(QUESTIONS)),
    lang: str = Query("en"),
) -> dict:
    code = normalize_language(lang)
    return ok(
        {
            "version": QUESTIONS_VERSION,
            "target_language": code,
            "total_pool": len(QUESTIONS),
            "questions": public_questions(count=count, lang=code),
        }
    )


@router.post("/assessment/submit")
async def submit_assessment(
    payload: AssessmentSubmitIn,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> dict:
    answers = [(item.question_id, item.selected_key) for item in payload.answers]
    lang = normalize_language(payload.target_language)
    cfg = get_effective_llm_config(db)
    result = await analyze_assessment_with_ai(answers, cfg, target_language=lang)

    assessment = AssessmentResult(
        id=str(uuid.uuid4()),
        user_id=user.id if user else None,
        target_language=lang,
        english_level=result["english_level"],
        english_score=result["english_score"],
        sub_scores=result["sub_scores"],
        mbti_type=result["mbti_type"],
        mbti_dimensions=result["mbti_dimensions"],
        persona_title=result["persona_title"],
        persona_summary=result["persona_summary"],
        ai_strategy_hint=result["ai_strategy_hint"],
        raw_answers=result["raw_answers"],
    )
    if user is not None and user.profile is not None:
        user.profile.target_language = lang
    db.add(assessment)
    db.commit()
    db.refresh(assessment)
    return ok(serialize_assessment(assessment))


@router.get("/assessment/{assessment_id}")
def get_assessment(assessment_id: str, db: Session = Depends(get_db)) -> dict:
    assessment = db.get(AssessmentResult, assessment_id)
    if assessment is None:
        raise ApiError(404, 40401, "测评记录不存在或已失效")
    return ok(serialize_assessment(assessment))
