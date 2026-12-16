"""AI 个性化外语伴学接口（支持真流式 SSE 打字机输出 + 标准非流式）。"""

from __future__ import annotations

import json
import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import SessionLocal, get_db
from ..deps import get_current_user
from ..errors import ApiError
from ..models import ChatMessage, User
from ..responses import ok
from ..schemas import ChatIn
from ..services.context import (
    build_applied_profile,
    build_system_prompt,
    collect_learning_footprint,
    get_latest_assessment,
)
from ..services.llm import LLMError, chat_completion, stream_chat_completion
from ..services.runtime_config import get_effective_llm_config
from ..utils import iso_z, utcnow

logger = logging.getLogger("app.ai")

router = APIRouter(tags=["ai"])


def _sse_event(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def _prepare_chat_context(db: Session, user: User, user_message: str):
    cfg = get_effective_llm_config(db)
    if not cfg.enabled:
        raise ApiError(
            503,
            50301,
            "管理员暂未配置大模型 API Key，请前往后台「AI 与腾讯口语配置」完成配置后即可使用。",
        )

    assessment = get_latest_assessment(db, user.id)
    profile = user.profile
    footprint = collect_learning_footprint(db, user.id)
    applied_profile = build_applied_profile(assessment, profile, footprint)

    recent = (
        db.execute(
            select(ChatMessage)
            .where(ChatMessage.user_id == user.id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(max(0, cfg.history_messages))
        )
        .scalars()
        .all()
    )
    recent.reverse()

    system_prompt = build_system_prompt(user, assessment, profile, applied_profile, footprint)
    if cfg.system_prompt_extra:
        system_prompt += f"\n\n【管理员补充全局指令】\n{cfg.system_prompt_extra}"

    messages = [{"role": "system", "content": system_prompt}]
    messages.extend({"role": msg.role, "content": msg.content} for msg in recent)
    messages.append({"role": "user", "content": user_message})
    return cfg, applied_profile, messages


@router.post("/ai/chat/stream")
async def chat_stream(
    payload: ChatIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    cfg, applied_profile, messages = _prepare_chat_context(db, user, payload.message)
    user_id = user.id
    user_text = payload.message

    async def event_generator():
        yield _sse_event("meta", {"applied_profile": applied_profile})
        chunks: list[str] = []
        stream_meta: dict = {}
        try:
            async for delta in stream_chat_completion(messages, cfg, meta_out=stream_meta):
                chunks.append(delta)
                yield _sse_event("delta", {"content": delta})
        except LLMError as exc:
            logger.error("流式大模型调用失败：%s", exc)
            yield _sse_event("error", {"message": f"大模型调用失败：{exc}"})
            return

        full_reply = "".join(chunks).strip()
        if not full_reply:
            yield _sse_event("error", {"message": "大模型未返回有效内容，请重试"})
            return

        finish_reason = str(stream_meta.get("finish_reason") or "stop")
        max_tokens_used = int(stream_meta.get("max_tokens") or cfg.max_tokens)
        truncate_reason = ""
        if finish_reason == "length":
            truncate_reason = f"回复达到单次最大输出长度上限（{max_tokens_used} tokens），已在此处截断"
        elif finish_reason == "content_filter":
            truncate_reason = "触发上游模型内容安全过滤，部分内容未继续输出"
        elif finish_reason == "incomplete":
            truncate_reason = "上游流式连接提前结束，回复可能未完整生成"

        saved_profile = dict(applied_profile)
        if truncate_reason:
            saved_profile["finish_reason"] = finish_reason
            saved_profile["truncate_reason"] = truncate_reason

        user_time = utcnow()
        assistant_time = user_time + timedelta(milliseconds=1)
        with SessionLocal() as write_db:
            write_db.add(
                ChatMessage(
                    user_id=user_id,
                    role="user",
                    content=user_text,
                    created_at=user_time,
                )
            )
            assistant_message = ChatMessage(
                user_id=user_id,
                role="assistant",
                content=full_reply,
                applied_profile=saved_profile,
                created_at=assistant_time,
            )
            write_db.add(assistant_message)
            write_db.commit()
            write_db.refresh(assistant_message)
            msg_id = assistant_message.id
            created_str = iso_z(assistant_message.created_at)

        yield _sse_event(
            "done",
            {
                "message_id": msg_id,
                "applied_profile": saved_profile,
                "created_at": created_str,
                "finish_reason": finish_reason,
                "truncate_reason": truncate_reason,
            },
        )

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/ai/chat")
async def chat(
    payload: ChatIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    cfg, applied_profile, messages = _prepare_chat_context(db, user, payload.message)

    try:
        reply = await chat_completion(messages, cfg)
    except LLMError as exc:
        logger.error("真实大模型调用失败：%s", exc)
        raise ApiError(502, 50001, f"大模型调用失败：{exc}") from exc

    user_time = utcnow()
    assistant_time = user_time + timedelta(milliseconds=1)
    db.add(
        ChatMessage(
            user_id=user.id,
            role="user",
            content=payload.message,
            created_at=user_time,
        )
    )
    assistant_message = ChatMessage(
        user_id=user.id,
        role="assistant",
        content=reply,
        applied_profile=applied_profile,
        created_at=assistant_time,
    )
    db.add(assistant_message)
    db.commit()
    db.refresh(assistant_message)

    return ok(
        {
            "message_id": assistant_message.id,
            "reply": reply,
            "applied_profile": applied_profile,
            "created_at": iso_z(assistant_message.created_at),
            "source": "llm",
        }
    )


@router.get("/ai/history")
def history(
    limit: int = Query(30, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    rows = (
        db.execute(
            select(ChatMessage)
            .where(ChatMessage.user_id == user.id)
            .order_by(ChatMessage.created_at.desc(), ChatMessage.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    rows.reverse()
    return ok(
        {
            "messages": [
                {
                    "id": msg.id,
                    "role": msg.role,
                    "content": msg.content,
                    "applied_profile": msg.applied_profile,
                    "created_at": iso_z(msg.created_at),
                }
                for msg in rows
            ]
        }
    )
