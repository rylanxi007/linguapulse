"""后台运营与系统管理接口（仅管理员，100% 真实数据 + 动态大模型配置）。"""

from __future__ import annotations

import csv
import io
import time
from collections import Counter

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, selectinload

from ..data.questions import (
    LANGUAGE_META,
    QUESTIONS,
    QUESTIONS_VERSION,
    localize_text,
    normalize_language,
)
from ..database import get_db
from ..deps import require_admin
from ..errors import ApiError
from ..models import (
    AssessmentResult,
    ChatMessage,
    ExpressionMaterial,
    ImpromptuRecord,
    ImpromptuTopic,
    User,
    UserProfile,
)
from ..responses import ok
from ..schemas import AdminResetPasswordIn, LLMConfigUpdateIn
from ..security import hash_password
from ..services.context import (
    collect_learning_footprint,
    get_latest_assessment,
    profile_to_dict,
    serialize_user,
)
from ..services.llm import LLMError, chat_completion
from ..services.runtime_config import (
    get_effective_llm_config,
    get_effective_soe_config,
    save_llm_config,
    save_soe_config,
    serialize_public_llm_config,
    serialize_public_soe_config,
)
from ..services.scoring import serialize_assessment_summary
from ..services.tencent_soe import test_soe_connectivity
from ..utils import iso_z

router = APIRouter(tags=["admin"])

_LEVELS = ["A2", "B1", "B2", "C1"]
_MBTI_TYPES = [
    "ISTJ", "ISFJ", "INFJ", "INTJ",
    "ISTP", "ISFP", "INFP", "INTP",
    "ESTP", "ESFP", "ENFP", "ENTP",
    "ESTJ", "ESFJ", "ENFJ", "ENTJ",
]


def _has_profile_features(profile: UserProfile | None) -> bool:
    if profile is None:
        return False
    return bool(
        profile.grade
        or profile.major_category
        or profile.self_level
        or (profile.interests and len(profile.interests) > 0)
        or profile.learning_goal
        or (profile.pain_points and len(profile.pain_points) > 0)
        or profile.weekly_hours
    )


def _collect_user_items(db: Session) -> list[dict]:
    users = (
        db.execute(
            select(User)
            .where(User.role == "user")
            .options(selectinload(User.profile))
            .order_by(User.created_at.desc(), User.id.desc())
        )
        .scalars()
        .all()
    )

    assessments = (
        db.execute(
            select(AssessmentResult)
            .where(AssessmentResult.user_id.is_not(None))
            .order_by(AssessmentResult.created_at.desc())
        )
        .scalars()
        .all()
    )
    latest: dict[int, AssessmentResult] = {}
    for assessment in assessments:
        if assessment.user_id is not None:
            latest.setdefault(assessment.user_id, assessment)

    chat_counts = dict(
        db.execute(
            select(ChatMessage.user_id, func.count(ChatMessage.id))
            .where(ChatMessage.role == "user")
            .group_by(ChatMessage.user_id)
        ).all()
    )

    items: list[dict] = []
    for user in users:
        data = profile_to_dict(user.profile)
        assessment = latest.get(user.id)
        lang_code = normalize_language(
            data.get("target_language")
            or (getattr(assessment, "target_language", None) if assessment else None)
        )
        items.append(
            {
                "user_id": user.id,
                "username": user.username,
                "nickname": user.nickname,
                "target_language": lang_code,
                "target_language_name": LANGUAGE_META[lang_code]["name"],
                "english_level": assessment.english_level if assessment else None,
                "english_score": assessment.english_score if assessment else None,
                "mbti_type": assessment.mbti_type if assessment else None,
                "persona_title": assessment.persona_title if assessment else None,
                "grade": data["grade"],
                "major_category": data["major_category"],
                "self_level": data["self_level"],
                "interests": data["interests"],
                "learning_goal": data["learning_goal"],
                "pain_points": data["pain_points"],
                "weekly_hours": data["weekly_hours"],
                "chat_count": int(chat_counts.get(user.id, 0)),
                "assessment_id": assessment.id if assessment else None,
                "assessment_created_at": (
                    iso_z(assessment.created_at) if assessment else None
                ),
                "created_at": iso_z(user.created_at),
            }
        )
    return items


def _filter_items(
    items: list[dict],
    *,
    target_language: str | None = None,
    english_level: str | None = None,
    mbti_type: str | None = None,
    learning_goal: str | None = None,
    keyword: str | None = None,
    interest: str | None = None,
) -> list[dict]:
    result = items
    if target_language:
        lang = normalize_language(target_language)
        result = [item for item in result if item.get("target_language") == lang]
    if english_level:
        result = [item for item in result if item["english_level"] == english_level]
    if mbti_type:
        target = mbti_type.strip().upper()
        result = [
            item for item in result if (item["mbti_type"] or "").startswith(target)
        ]
    if learning_goal:
        result = [item for item in result if item["learning_goal"] == learning_goal]
    if interest:
        result = [item for item in result if interest in (item["interests"] or [])]
    if keyword:
        needle = keyword.strip().lower()
        if needle:
            def _match(item: dict) -> bool:
                haystack = " ".join(
                    [
                        item["username"] or "",
                        item["nickname"] or "",
                        item.get("target_language_name") or "",
                        item.get("target_language") or "",
                        item["major_category"] or "",
                        item["grade"] or "",
                        item["self_level"] or "",
                        item["learning_goal"] or "",
                        " ".join(item["interests"] or []),
                        " ".join(item["pain_points"] or []),
                    ]
                ).lower()
                return needle in haystack

            result = [item for item in result if _match(item)]
    return result


def _csv_cell(value) -> str:  # noqa: ANN001
    return "" if value is None else str(value)


# ===================== 大模型配置与连通性测试 =====================


@router.get("/admin/llm-config")
def get_llm_config(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    cfg = get_effective_llm_config(db)
    return ok(serialize_public_llm_config(cfg))


@router.put("/admin/llm-config")
def update_llm_config(
    payload: LLMConfigUpdateIn,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    updates: dict[str, str] = {}
    if payload.base_url is not None:
        updates["llm_base_url"] = payload.base_url.strip().rstrip("/")
    if payload.clear_api_key:
        updates["llm_api_key"] = ""
    elif payload.api_key is not None and payload.api_key.strip():
        updates["llm_api_key"] = payload.api_key.strip()
    if payload.model is not None:
        updates["llm_model"] = payload.model.strip()
    if payload.temperature is not None:
        updates["llm_temperature"] = str(payload.temperature)
    if payload.max_tokens is not None:
        updates["llm_max_tokens"] = str(payload.max_tokens)
    if payload.history_messages is not None:
        updates["llm_history_messages"] = str(payload.history_messages)
    if payload.timeout is not None:
        updates["llm_timeout"] = str(payload.timeout)
    if payload.system_prompt_extra is not None:
        updates["system_prompt_extra"] = payload.system_prompt_extra.strip()

    cfg = save_llm_config(db, updates)
    return ok(serialize_public_llm_config(cfg))


@router.post("/admin/llm-config/test")
async def test_llm_config(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    cfg = get_effective_llm_config(db)
    if not cfg.enabled:
        raise ApiError(400, 40001, "请先填写并保存大模型 API Key、Base URL 与模型名称后再测试。")

    started = time.perf_counter()
    try:
        reply = await chat_completion(
            [
                {"role": "system", "content": "你是语脉 AI 多语种外语伴学助手，请简短回复测试信号（不使用表情包）。"},
                {"role": "user", "content": "请用一句简短友好的外语问候确认大模型连通正常。"},
            ],
            cfg,
            max_tokens_override=64,
        )
    except LLMError as exc:
        raise ApiError(502, 50001, str(exc)) from exc

    latency_ms = int(round((time.perf_counter() - started) * 1000))
    return ok(
        {
            "ok": True,
            "model": cfg.model,
            "latency_ms": latency_ms,
            "reply_preview": reply,
        }
    )


# ===================== 腾讯云智聆口语评测（SOE）配置与测试 =====================


class SOEConfigUpdateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    secret_id: str | None = Field(default=None, max_length=256)
    secret_key: str | None = Field(default=None, max_length=256)
    clear_keys: bool = False
    soe_app_id: str | None = Field(default=None, max_length=128)
    region: str | None = Field(default=None, max_length=64)
    score_coeff: float | None = Field(default=None, ge=1.0, le=4.0)


@router.get("/admin/soe-config")
def get_soe_config(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    cfg = get_effective_soe_config(db)
    return ok(serialize_public_soe_config(cfg))


@router.put("/admin/soe-config")
def update_soe_config(
    payload: SOEConfigUpdateIn,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    updates: dict[str, str] = {}
    if payload.clear_keys:
        updates["tencent_secret_id"] = ""
        updates["tencent_secret_key"] = ""
    else:
        if payload.secret_id is not None and payload.secret_id.strip():
            updates["tencent_secret_id"] = payload.secret_id.strip()
        if payload.secret_key is not None and payload.secret_key.strip():
            updates["tencent_secret_key"] = payload.secret_key.strip()
    if payload.soe_app_id is not None:
        updates["tencent_soe_app_id"] = payload.soe_app_id.strip()
    if payload.region is not None and payload.region.strip():
        updates["tencent_soe_region"] = payload.region.strip()
    if payload.score_coeff is not None:
        updates["tencent_soe_score_coeff"] = str(round(payload.score_coeff, 1))

    cfg = save_soe_config(db, updates)
    return ok(serialize_public_soe_config(cfg))


@router.post("/admin/soe-config/test")
async def test_soe_config_endpoint(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    cfg = get_effective_soe_config(db)
    result = await test_soe_connectivity(cfg)
    return ok(result)


# ===================== 系统运行概览与统计 =====================


@router.get("/admin/stats")
def stats(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    cfg = get_effective_llm_config(db)
    registered_users = (
        db.scalar(select(func.count()).select_from(User).where(User.role == "user")) or 0
    )
    total_chat_turns = (
        db.scalar(
            select(func.count())
            .select_from(ChatMessage)
            .where(ChatMessage.role == "user")
        )
        or 0
    )
    total_assessments = (
        db.scalar(select(func.count()).select_from(AssessmentResult)) or 0
    )

    profiles = (
        db.execute(
            select(UserProfile)
            .join(User, User.id == UserProfile.user_id)
            .where(User.role == "user")
        )
        .scalars()
        .all()
    )
    completed_profiles_count = sum(1 for p in profiles if _has_profile_features(p))

    level_counts = dict(
        db.execute(
            select(AssessmentResult.english_level, func.count(AssessmentResult.id))
            .group_by(AssessmentResult.english_level)
        ).all()
    )
    english_level_distribution = [
        {"level": level, "count": int(level_counts.get(level, 0))} for level in _LEVELS
    ]

    mbti_counts = dict(
        db.execute(
            select(AssessmentResult.mbti_type, func.count(AssessmentResult.id))
            .group_by(AssessmentResult.mbti_type)
        ).all()
    )
    mbti_distribution = [
        {"mbti": mbti, "count": int(mbti_counts.get(mbti, 0))} for mbti in _MBTI_TYPES
    ]
    mbti_distribution.sort(key=lambda item: (-item["count"], item["mbti"]))

    cross = {level: {"I": 0, "E": 0} for level in _LEVELS}
    cross_rows = db.execute(
        select(
            AssessmentResult.english_level,
            AssessmentResult.mbti_type,
            func.count(AssessmentResult.id),
        ).group_by(AssessmentResult.english_level, AssessmentResult.mbti_type)
    ).all()
    for level, mbti, count in cross_rows:
        if level in cross and mbti and mbti[0] in ("I", "E"):
            cross[level][mbti[0]] += int(count)
    level_by_ie_cross = [
        {"level": level, "I": cross[level]["I"], "E": cross[level]["E"]}
        for level in _LEVELS
    ]

    pain_counter: Counter[str] = Counter()
    interest_counter: Counter[str] = Counter()
    user_lang_counter: Counter[str] = Counter()
    for p in profiles:
        user_lang_counter[normalize_language(getattr(p, "target_language", "en"))] += 1
        if isinstance(p.pain_points, list):
            pain_counter.update(str(item) for item in p.pain_points if item)
        if isinstance(p.interests, list):
            interest_counter.update(str(item) for item in p.interests if item)

    assess_lang_rows = db.execute(
        select(AssessmentResult.target_language, func.count(AssessmentResult.id)).group_by(
            AssessmentResult.target_language
        )
    ).all()
    assess_lang_counter: Counter[str] = Counter()
    for lang_raw, cnt in assess_lang_rows:
        assess_lang_counter[normalize_language(lang_raw)] += int(cnt)

    language_distribution = [
        {
            "language": code,
            "name": LANGUAGE_META[code]["name"],
            "users": int(user_lang_counter.get(code, 0)),
            "assessments": int(assess_lang_counter.get(code, 0)),
        }
        for code in ("en", "ja", "es")
    ]

    return ok(
        {
            "overview": {
                "registered_users": int(registered_users),
                "total_chat_turns": int(total_chat_turns),
                "completed_profiles_count": int(completed_profiles_count),
                "total_assessments": int(total_assessments),
                "llm_configured": cfg.enabled,
                "llm_model": cfg.model if cfg.enabled else None,
            },
            "language_distribution": language_distribution,
            "english_level_distribution": english_level_distribution,
            "mbti_distribution": mbti_distribution,
            "level_by_ie_cross": level_by_ie_cross,
            "pain_points_rank": [
                {"name": name, "count": count}
                for name, count in pain_counter.most_common(12)
            ],
            "interests_rank": [
                {"name": name, "count": count}
                for name, count in interest_counter.most_common(12)
            ],
        }
    )


# ===================== 用户账号与对话管理 =====================


@router.get("/admin/users")
def list_users(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    target_language: str | None = Query(None),
    english_level: str | None = Query(None),
    mbti_type: str | None = Query(None),
    learning_goal: str | None = Query(None),
    interest: str | None = Query(None),
    keyword: str | None = Query(None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    items = _filter_items(
        _collect_user_items(db),
        target_language=target_language,
        english_level=english_level,
        mbti_type=mbti_type,
        learning_goal=learning_goal,
        interest=interest,
        keyword=keyword,
    )
    total = len(items)
    start = (page - 1) * page_size
    return ok(
        {
            "total": total,
            "page": page,
            "page_size": page_size,
            "items": items[start : start + page_size],
        }
    )


@router.get("/admin/users/{user_id}")
def get_user_detail(
    user_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    user = db.get(User, user_id)
    if user is None or user.role == "admin":
        raise ApiError(404, 40401, "用户不存在")

    assessment = get_latest_assessment(db, user.id)
    footprint = collect_learning_footprint(db, user.id)
    recent_msgs = (
        db.execute(
            select(ChatMessage)
            .where(ChatMessage.user_id == user.id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(20)
        )
        .scalars()
        .all()
    )
    recent_msgs.reverse()

    return ok(
        {
            "user": {**serialize_user(user), "created_at": iso_z(user.created_at)},
            "profile": profile_to_dict(user.profile),
            "latest_assessment": (
                serialize_assessment_summary(assessment) if assessment else None
            ),
            "learning_summary": footprint["summary"],
            "recent_messages": [
                {
                    "id": m.id,
                    "role": m.role,
                    "content": m.content,
                    "created_at": iso_z(m.created_at),
                }
                for m in recent_msgs
            ],
        }
    )


@router.post("/admin/users/{user_id}/reset-password")
def reset_user_password(
    user_id: int,
    payload: AdminResetPasswordIn,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    user = db.get(User, user_id)
    if user is None or user.role == "admin":
        raise ApiError(404, 40401, "用户不存在")
    user.password_hash = hash_password(payload.new_password)
    db.commit()
    return ok({"reset": True, "user_id": user.id})


@router.delete("/admin/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    user = db.get(User, user_id)
    if user is None or user.role == "admin":
        raise ApiError(404, 40401, "用户不存在或不可删除管理员账号")

    db.execute(
        update(AssessmentResult)
        .where(AssessmentResult.user_id == user.id)
        .values(user_id=None)
    )
    db.execute(delete(ChatMessage).where(ChatMessage.user_id == user.id))
    db.execute(delete(UserProfile).where(UserProfile.user_id == user.id))
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    return ok({"deleted": True, "user_id": user_id})


# ===================== 测评记录与题库查看（辅助模块） =====================


@router.get("/admin/assessments")
def list_assessments(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    target_language: str | None = Query(None),
    preview_lang: str = Query("en"),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    count_stmt = select(func.count()).select_from(AssessmentResult)
    rows_stmt = select(AssessmentResult).options(selectinload(AssessmentResult.user))
    if target_language:
        lang_filter = normalize_language(target_language)
        count_stmt = count_stmt.where(AssessmentResult.target_language == lang_filter)
        rows_stmt = rows_stmt.where(AssessmentResult.target_language == lang_filter)

    total = db.scalar(count_stmt) or 0
    rows = (
        db.execute(
            rows_stmt.order_by(AssessmentResult.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .scalars()
        .all()
    )
    plang = normalize_language(preview_lang)
    return ok(
        {
            "total": int(total),
            "page": page,
            "page_size": page_size,
            "question_bank": {
                "version": QUESTIONS_VERSION,
                "preview_lang": plang,
                "total_pool": len(QUESTIONS),
                "questions": [
                    {
                        "id": q["id"],
                        "scenario": localize_text(q["scenario"], plang),
                        "prompt_zh": localize_text(q["prompt_zh"], plang),
                    }
                    for q in QUESTIONS
                ],
            },
            "items": [
                {
                    "assessment_id": r.id,
                    "user_id": r.user_id,
                    "username": r.user.username if r.user else None,
                    "nickname": r.user.nickname if r.user else "未登录游客",
                    "target_language": normalize_language(getattr(r, "target_language", "en")),
                    "target_language_name": LANGUAGE_META[
                        normalize_language(getattr(r, "target_language", "en"))
                    ]["name"],
                    "english_level": r.english_level,
                    "english_score": r.english_score,
                    "mbti_type": r.mbti_type,
                    "persona_title": r.persona_title,
                    "created_at": iso_z(r.created_at),
                }
                for r in rows
            ],
        }
    )


class AdminMaterialCreateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    target_language: str = Field(default="en", max_length=16)
    topic: str = Field(..., min_length=1, max_length=32)
    category: str = Field(..., pattern="^(课堂句式|过渡句|观点句型|同义替换)$")
    level: str = Field(default="B1", pattern="^(A2|B1|B2|C1)$")
    content_en: str = Field(..., min_length=2, max_length=600)
    content_zh: str = Field(..., min_length=2, max_length=400)
    example_en: str = Field(default="", max_length=600)
    synonyms: list[str] = Field(default_factory=list)
    usage_note: str = Field(default="", max_length=400)


class AdminTopicCreateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    target_language: str = Field(default="en", max_length=16)
    title_zh: str = Field(..., min_length=2, max_length=128)
    prompt_en: str = Field(..., min_length=5, max_length=600)
    scene_tag: str = Field(default="校园日常", max_length=32)
    level: str = Field(default="B1", pattern="^(A2|B1|B2|C1)$")
    keywords: list[str] = Field(default_factory=list)


@router.get("/admin/content")
def admin_list_content(
    target_language: str | None = Query(None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    mat_stmt = select(ExpressionMaterial)
    topic_stmt = select(ImpromptuTopic)
    if target_language:
        lang = normalize_language(target_language)
        mat_stmt = mat_stmt.where(ExpressionMaterial.target_language == lang)
        topic_stmt = topic_stmt.where(ImpromptuTopic.target_language == lang)

    mats = db.execute(mat_stmt.order_by(ExpressionMaterial.id.desc())).scalars().all()
    topics = db.execute(topic_stmt.order_by(ImpromptuTopic.id.desc())).scalars().all()
    impromptu_count = db.scalar(select(func.count()).select_from(ImpromptuRecord)) or 0

    return ok(
        {
            "stats": {
                "materials_count": len(mats),
                "topics_count": len(topics),
                "impromptu_records_count": int(impromptu_count),
                "mistakes_count": 0,
            },
            "materials": [
                {
                    "id": m.id,
                    "target_language": normalize_language(getattr(m, "target_language", "en")),
                    "topic": m.topic,
                    "category": m.category,
                    "level": m.level,
                    "content_en": m.content_en,
                    "content_zh": m.content_zh,
                    "example_en": m.example_en,
                    "synonyms": m.synonyms or [],
                    "usage_note": m.usage_note,
                }
                for m in mats
            ],
            "topics": [
                {
                    "id": t.id,
                    "target_language": normalize_language(getattr(t, "target_language", "en")),
                    "title_zh": t.title_zh,
                    "prompt_en": t.prompt_en,
                    "scene_tag": t.scene_tag,
                    "level": t.level,
                    "keywords": t.keywords or [],
                }
                for t in topics
            ],
        }
    )


@router.post("/admin/materials")
def admin_create_material(
    payload: AdminMaterialCreateIn,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    item = ExpressionMaterial(
        target_language=normalize_language(payload.target_language),
        topic=payload.topic.strip(),
        category=payload.category,
        level=payload.level,
        content_en=payload.content_en.strip(),
        content_zh=payload.content_zh.strip(),
        example_en=payload.example_en.strip(),
        synonyms=[s.strip() for s in payload.synonyms if s.strip()][:8],
        usage_note=payload.usage_note.strip(),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ok(
        {
            "id": item.id,
            "target_language": item.target_language,
            "topic": item.topic,
            "content_en": item.content_en,
        }
    )


@router.delete("/admin/materials/{material_id}")
def admin_delete_material(
    material_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    item = db.get(ExpressionMaterial, material_id)
    if item is None:
        raise ApiError(404, 40401, "素材不存在")
    db.delete(item)
    db.commit()
    return ok({"deleted": True})


@router.post("/admin/impromptu-topics")
def admin_create_topic(
    payload: AdminTopicCreateIn,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    item = ImpromptuTopic(
        target_language=normalize_language(payload.target_language),
        title_zh=payload.title_zh.strip(),
        prompt_en=payload.prompt_en.strip(),
        scene_tag=payload.scene_tag.strip() or "校园日常",
        level=payload.level,
        keywords=[k.strip() for k in payload.keywords if k.strip()][:8],
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return ok({"id": item.id, "target_language": item.target_language, "title_zh": item.title_zh})


@router.delete("/admin/impromptu-topics/{topic_id}")
def admin_delete_topic(
    topic_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> dict:
    item = db.get(ImpromptuTopic, topic_id)
    if item is None:
        raise ApiError(404, 40401, "即兴话题不存在")
    db.delete(item)
    db.commit()
    return ok({"deleted": True})


@router.get("/admin/export")
def export_csv(
    target_language: str | None = Query(None),
    english_level: str | None = Query(None),
    mbti_type: str | None = Query(None),
    learning_goal: str | None = Query(None),
    interest: str | None = Query(None),
    keyword: str | None = Query(None),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> Response:
    items = _filter_items(
        _collect_user_items(db),
        target_language=target_language,
        english_level=english_level,
        mbti_type=mbti_type,
        learning_goal=learning_goal,
        interest=interest,
        keyword=keyword,
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(
        [
            "用户ID",
            "用户名",
            "昵称",
            "目标外语",
            "外语等级",
            "外语得分",
            "自评水平",
            "MBTI类型",
            "学习人格称号",
            "兴趣爱好",
            "学习目标",
            "常见痛点",
            "AI对话轮次",
            "年级",
            "专业大类",
            "注册时间",
        ]
    )
    for item in items:
        writer.writerow(
            [
                item["user_id"],
                _csv_cell(item["username"]),
                _csv_cell(item["nickname"]),
                _csv_cell(item.get("target_language_name")),
                _csv_cell(item["english_level"]),
                _csv_cell(item["english_score"]),
                _csv_cell(item["self_level"]),
                _csv_cell(item["mbti_type"]),
                _csv_cell(item["persona_title"]),
                _csv_cell("；".join(item["interests"] or [])),
                _csv_cell(item["learning_goal"]),
                _csv_cell("；".join(item["pain_points"] or [])),
                item["chat_count"],
                _csv_cell(item["grade"]),
                _csv_cell(item["major_category"]),
                _csv_cell(item["created_at"]),
            ]
        )

    content = "\ufeff" + buffer.getvalue()
    return Response(
        content=content.encode("utf-8"),
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="linguapulse_users_export.csv"'
        },
    )
