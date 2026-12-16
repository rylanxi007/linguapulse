"""自然语音朗读接口（基于 Microsoft Edge Neural TTS，带内存 LRU 缓存，零密钥即开即用）。"""

from __future__ import annotations

from collections import OrderedDict
import hashlib
import logging

import edge_tts
from fastapi import APIRouter, Query
from fastapi.responses import Response

from ..errors import ApiError

logger = logging.getLogger("app.tts")

router = APIRouter(tags=["tts"])

_VOICES = {
    "en": "en-US-JennyNeural",
    "ja": "ja-JP-NanamiNeural",
    "es": "es-ES-ElviraNeural",
}

_AUDIO_CACHE: OrderedDict[str, bytes] = OrderedDict()
_MAX_CACHE_ITEMS = 80


@router.get("/tts/speak")
async def speak_tts(
    text: str = Query(..., min_length=1, max_length=600),
    lang: str = Query("en"),
):
    cleaned = text.replace("→", ", ").strip()
    if not cleaned:
        raise ApiError(400, 40001, "朗读内容不能为空")

    voice = _VOICES.get((lang or "en").strip().lower(), _VOICES["en"])
    cache_key = hashlib.sha256(f"{voice}:{cleaned}".encode("utf-8")).hexdigest()

    cached = _AUDIO_CACHE.get(cache_key)
    if cached is not None:
        _AUDIO_CACHE.move_to_end(cache_key)
        return Response(
            content=cached,
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=86400"},
        )

    try:
        comm = edge_tts.Communicate(cleaned, voice=voice, rate="-4%")
        audio_chunks: list[bytes] = []
        async for chunk in comm.stream():
            if chunk.get("type") == "audio" and chunk.get("data"):
                audio_chunks.append(chunk["data"])
        audio_bytes = b"".join(audio_chunks)
        if not audio_bytes:
            raise RuntimeError("TTS 返回音频为空")
    except Exception as exc:
        logger.warning("Edge TTS 合成失败：%s", exc)
        raise ApiError(502, 50001, f"示范朗读生成失败：{exc}") from exc

    _AUDIO_CACHE[cache_key] = audio_bytes
    while len(_AUDIO_CACHE) > _MAX_CACHE_ITEMS:
        _AUDIO_CACHE.popitem(last=False)

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"Cache-Control": "public, max-age=86400"},
    )
