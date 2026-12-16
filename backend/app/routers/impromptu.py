"""模块 4：计时即兴表达任务接口（随机抽题 + 限时提交一次性 AI 评价 + 自动归集错题本）。"""

from __future__ import annotations

import random

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..errors import ApiError
from ..models import ImpromptuRecord, ImpromptuTopic, User, UserMistake
from ..responses import ok
from ..services.ai_impromptu import evaluate_impromptu_with_ai
from ..services.context import get_latest_assessment
from ..services.runtime_config import get_effective_llm_config, get_effective_soe_config
from ..services.tencent_soe import (
    TencentSOEError,
    extract_pcm_from_wav,
    transcribe_free_speech_with_soe,
)
from ..utils import iso_z

router = APIRouter(tags=["impromptu"])


class ImpromptuSubmitIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    topic_id: int | None = None
    topic_title: str = Field(..., min_length=1, max_length=128)
    topic_prompt_en: str = Field(..., min_length=1, max_length=600)
    time_limit_sec: int = Field(default=60, ge=15, le=300)
    duration_sec: int = Field(default=30, ge=1, le=300)
    transcript: str = Field(..., min_length=3, max_length=4000)


def _serialize_topic(topic: ImpromptuTopic) -> dict:
    return {
        "id": topic.id,
        "title_zh": topic.title_zh,
        "prompt_en": topic.prompt_en,
        "scene_tag": topic.scene_tag,
        "level": topic.level,
        "keywords": topic.keywords or [],
    }


def _serialize_record(record: ImpromptuRecord, auto_saved_mistakes: int = 0) -> dict:
    return {
        "id": record.id,
        "topic_id": record.topic_id,
        "topic_title": record.topic_title,
        "topic_prompt_en": record.topic_prompt_en,
        "time_limit_sec": record.time_limit_sec,
        "duration_sec": record.duration_sec,
        "transcript": record.transcript,
        "word_count": record.word_count,
        "wpm": record.wpm,
        "overall_score": record.overall_score,
        "scores": record.scores or {},
        "summary": record.summary,
        "highlights": record.highlights or [],
        "issues": record.issues or [],
        "upgraded_version": record.upgraded_version,
        "auto_saved_mistakes": auto_saved_mistakes,
        "created_at": iso_z(record.created_at),
    }


@router.get("/impromptu/topic")
def draw_random_topic(
    exclude_id: int | None = Query(None),
    scene_tag: str | None = Query(None),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    stmt = select(ImpromptuTopic)
    if scene_tag:
        stmt = stmt.where(ImpromptuTopic.scene_tag == scene_tag)
    topics = db.execute(stmt).scalars().all()
    if not topics:
        topics = db.execute(select(ImpromptuTopic)).scalars().all()
    if not topics:
        raise ApiError(404, 40401, "即兴话题库为空，请管理员在后台添加话题")

    candidates = [t for t in topics if t.id != exclude_id] or topics
    chosen = random.choice(candidates)
    return ok(_serialize_topic(chosen))


@router.post("/impromptu/transcribe")
async def transcribe_impromptu_audio(
    audio: UploadFile = File(..., description="16kHz 16bit 单声道 WAV 音频"),
    topic_hint: str = Form(""),
    lang: str = Form("en"),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    """将即兴口头表达录音发送至腾讯云新版 SOE 自由说接口识别为英文文本。"""
    _ = lang
    wav_bytes = await audio.read()
    if not wav_bytes:
        raise ApiError(400, 40001, "未收到录音音频数据")
    if len(wav_bytes) > 8 * 1024 * 1024:
        raise ApiError(400, 40001, "音频文件过大（超过 8MB），请控制在 90 秒以内")

    pcm_bytes, duration_ms = extract_pcm_from_wav(wav_bytes)
    soe_cfg = get_effective_soe_config(db)
    try:
        res = await transcribe_free_speech_with_soe(
            pcm_bytes=pcm_bytes,
            topic_hint=topic_hint,
            cfg=soe_cfg,
        )
    except TencentSOEError as exc:
        raise ApiError(502, 50001, f"腾讯云语音识别失败：{exc}") from exc

    return ok({**res, "duration_ms": duration_ms})


@router.post("/impromptu/submit")
async def submit_impromptu(
    payload: ImpromptuSubmitIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    transcript = payload.transcript.strip()
    if len(transcript) < 3:
        raise ApiError(400, 40001, "未检测到有效的口头输出内容，请开启麦克风作答或补充转写文本")

    cfg = get_effective_llm_config(db)
    assessment = get_latest_assessment(db, user.id)

    eval_data = await evaluate_impromptu_with_ai(
        topic_title=payload.topic_title.strip(),
        topic_prompt_en=payload.topic_prompt_en.strip(),
        transcript=transcript,
        duration_sec=payload.duration_sec,
        time_limit_sec=payload.time_limit_sec,
        english_level=assessment.english_level if assessment else None,
        mbti_type=assessment.mbti_type if assessment else None,
        cfg=cfg,
    )

    record = ImpromptuRecord(
        user_id=user.id,
        topic_id=payload.topic_id,
        topic_title=payload.topic_title.strip(),
        topic_prompt_en=payload.topic_prompt_en.strip(),
        time_limit_sec=payload.time_limit_sec,
        duration_sec=payload.duration_sec,
        transcript=transcript,
        word_count=eval_data["word_count"],
        wpm=eval_data["wpm"],
        overall_score=eval_data["overall_score"],
        scores=eval_data["scores"],
        summary=eval_data["summary"],
        highlights=eval_data["highlights"],
        issues=eval_data["issues"],
        upgraded_version=eval_data["upgraded_version"],
    )
    db.add(record)
    db.flush()

    # 自动把本次即兴表达中的发音、句式与表达问题归集到用户错题收藏本
    saved_count = 0
    source_label = f"即兴表达：{record.topic_title[:36]}"
    for issue in eval_data["issues"]:
        db.add(
            UserMistake(
                user_id=user.id,
                source_type="impromptu",
                source_label=source_label,
                category=issue["category"],
                original_text=issue["original_text"],
                corrected_text=issue["corrected_text"],
                phonetic_tip=issue.get("phonetic_tip", ""),
                explanation=issue.get("explanation", ""),
                status="pending",
                review_count=0,
            )
        )
        saved_count += 1

    db.commit()
    db.refresh(record)
    return ok(_serialize_record(record, auto_saved_mistakes=saved_count))


@router.get("/impromptu/history")
def list_history(
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = (
        db.execute(
            select(ImpromptuRecord)
            .where(ImpromptuRecord.user_id == user.id)
            .order_by(ImpromptuRecord.created_at.desc(), ImpromptuRecord.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return ok({"items": [_serialize_record(r) for r in rows]})
