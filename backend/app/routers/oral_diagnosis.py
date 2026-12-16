"""口语录音自评诊断接口（对接腾讯云智聆口语评测 SOE，支持指定内容朗读与发音/停顿/流利度诊断）。"""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..errors import ApiError
from ..models import OralDiagnosisRecord, User, UserMistake
from ..responses import ok
from ..services.runtime_config import get_effective_llm_config, get_effective_soe_config
from ..services.tencent_soe import (
    TencentSOEError,
    enrich_guide_with_llm,
    extract_pcm_from_wav,
    parse_soe_response,
    transmit_oral_pcm,
)
from ..utils import iso_z

router = APIRouter(tags=["oral_diagnosis"])

CURATED_PASSAGES: list[dict] = [
    {
        "id": "p1",
        "title": "自我介绍与校园节奏（热身段）",
        "level": "A2",
        "focus_tip": "重点关注 th / v 咬唇音与逗号处自然停顿",
        "ref_text": (
            "Hello everyone. I enjoy spending my evenings at the campus library because the quiet atmosphere "
            "helps me stay focused. Practicing English for ten minutes every day makes me feel much more comfortable."
        ),
    },
    {
        "id": "p2",
        "title": "课堂展示核心开场（B1 进阶）",
        "level": "B1",
        "focus_tip": "重点关注三音节重音（perspective / supportive）与意群连贯",
        "ref_text": (
            "Today, I would like to walk you through three key takeaways from our project. "
            "From my perspective, a supportive environment plays a pivotal role in helping shy learners speak up with confidence."
        ),
    },
    {
        "id": "p3",
        "title": "AI 与自主学习观点段（B2 思辨）",
        "level": "B2",
        "focus_tip": "重点关注长难词重音（technology / constructive / balance）与节奏起伏",
        "ref_text": (
            "Whether artificial intelligence helps or hinders university students really boils down to striking a balance. "
            "When used thoughtfully, immediate and constructive feedback makes speaking practice far more rewarding."
        ),
    },
    {
        "id": "p4",
        "title": "全英文面试优势陈述（职场实战）",
        "level": "B2",
        "focus_tip": "重点关注连读（sets me apart / break down）与稳健语速",
        "ref_text": (
            "What sets me apart is my ability to stay calm under pressure and break complex problems down into clear action steps. "
            "During our recent team challenge, we communicated openly and ironed out every technical bottleneck ahead of schedule."
        ),
    },
    {
        "id": "p5",
        "title": "经典连读与易错词专练",
        "level": "B1",
        "focus_tip": "专攻高频易错词：comfortable / schedule / environment / opportunity",
        "ref_text": (
            "Although my weekly schedule is quite tight, I always look for a comfortable opportunity to practice pronunciation. "
            "Listening closely to natural rhythm changes the way you experience an English conversation."
        ),
    },
]


def _serialize_diagnosis(row: OralDiagnosisRecord, auto_saved_mistakes: int = 0) -> dict:
    return {
        "id": row.id,
        "passage_title": row.passage_title,
        "ref_text": row.ref_text,
        "eval_mode": row.eval_mode,
        "duration_ms": row.duration_ms,
        "suggested_score": row.suggested_score,
        "pron_accuracy": row.pron_accuracy,
        "pron_fluency": row.pron_fluency,
        "pron_completion": row.pron_completion,
        "pause_score": row.pause_score,
        "pause_analysis": row.pause_analysis or {},
        "words_detail": row.words_detail or [],
        "issue_summary": row.issue_summary or [],
        "improvement_guide": row.improvement_guide or [],
        "auto_saved_mistakes": auto_saved_mistakes,
        "created_at": iso_z(row.created_at),
    }


@router.get("/oral/passages")
def get_passages(
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
) -> dict:
    soe_cfg = get_effective_soe_config(db)
    return ok(
        {
            "soe_configured": soe_cfg.enabled,
            "passages": CURATED_PASSAGES,
        }
    )


@router.post("/oral/evaluate")
async def evaluate_oral_recording(
    audio: UploadFile = File(...),
    ref_text: str = Form(...),
    passage_title: str = Form("口语朗读自评"),
    eval_mode: int = Form(2),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    clean_ref = ref_text.strip()
    if len(clean_ref) < 2:
        raise ApiError(400, 40001, "请提供需要朗读评测的英文参考内容")

    if eval_mode not in (0, 1, 2, 3):
        eval_mode = 2

    wav_bytes = await audio.read()
    if not wav_bytes:
        raise ApiError(400, 40001, "上传的录音文件为空，请重新录制")
    if len(wav_bytes) > 8 * 1024 * 1024:
        raise ApiError(400, 40001, "单次录音文件过大（请控制在 60 秒 / 8MB 以内）")

    pcm_bytes, duration_ms = extract_pcm_from_wav(wav_bytes)
    soe_cfg = get_effective_soe_config(db)

    try:
        raw_soe, session_id = await transmit_oral_pcm(
            pcm_bytes=pcm_bytes,
            ref_text=clean_ref,
            eval_mode=eval_mode,
            cfg=soe_cfg,
        )
    except TencentSOEError as exc:
        raise ApiError(502, 50001, f"腾讯云口语评测调用失败：{exc}") from exc

    parsed = parse_soe_response(raw_soe, duration_ms)
    llm_cfg = get_effective_llm_config(db)
    issue_summary, improvement_guide = await enrich_guide_with_llm(
        ref_text=clean_ref,
        parsed=parsed,
        llm_cfg=llm_cfg,
    )

    record = OralDiagnosisRecord(
        user_id=user.id,
        passage_title=passage_title.strip()[:128] or "口语朗读自评",
        ref_text=clean_ref,
        eval_mode=eval_mode,
        duration_ms=duration_ms,
        suggested_score=parsed["suggested_score"],
        pron_accuracy=parsed["pron_accuracy"],
        pron_fluency=parsed["pron_fluency"],
        pron_completion=parsed["pron_completion"],
        pause_score=parsed["pause_score"],
        pause_analysis=parsed["pause_analysis"],
        words_detail=parsed["words_detail"],
        issue_summary=issue_summary,
        improvement_guide=improvement_guide,
        soe_session_id=session_id,
    )
    db.add(record)
    db.flush()

    # 自动把腾讯 SOE 检出的低分发音词（<75 分）与漏读词归集进用户错题本（去重限前 5 条）
    saved_count = 0
    seen_words: set[str] = set()
    source_label = f"腾讯口语诊断：{record.passage_title[:32]}"

    for w in sorted(parsed["weak_words"], key=lambda item: item["accuracy"])[:4]:
        word_low = w["word"].lower()
        if word_low in seen_words:
            continue
        seen_words.add(word_low)
        weak_ph = " / ".join(w.get("weak_phones") or [])
        db.add(
            UserMistake(
                user_id=user.id,
                source_type="impromptu",
                source_label=source_label,
                category="pronunciation",
                original_text=f"{w['word']}（本次发音得分 {w['accuracy']}）",
                corrected_text=w["word"],
                phonetic_tip=f"薄弱音素：{weak_ph}" if weak_ph else "注意元音饱满与词尾清晰",
                explanation=f"在朗读「{record.passage_title}」时，腾讯智聆检测到该词发音准确度为 {w['accuracy']} 分，建议点击听标准读音慢速跟读。",
                status="pending",
                review_count=0,
            )
        )
        saved_count += 1

    for omitted in parsed["omitted_words"][:2]:
        if omitted.lower() in seen_words:
            continue
        seen_words.add(omitted.lower())
        db.add(
            UserMistake(
                user_id=user.id,
                source_type="impromptu",
                source_label=source_label,
                category="pronunciation",
                original_text=f"漏读词：{omitted}",
                corrected_text=omitted,
                phonetic_tip="注意连贯跟读，避免跳词或吞音",
                explanation=f"在朗读「{record.passage_title}」时检测到漏读，建议放慢语速完整读出。",
                status="pending",
                review_count=0,
            )
        )
        saved_count += 1

    db.commit()
    db.refresh(record)
    return ok(_serialize_diagnosis(record, auto_saved_mistakes=saved_count))


@router.get("/oral/history")
def list_oral_history(
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = (
        db.execute(
            select(OralDiagnosisRecord)
            .where(OralDiagnosisRecord.user_id == user.id)
            .order_by(OralDiagnosisRecord.created_at.desc(), OralDiagnosisRecord.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return ok({"items": [_serialize_diagnosis(r) for r in rows]})
