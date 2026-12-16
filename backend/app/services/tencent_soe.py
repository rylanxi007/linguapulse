"""腾讯云智聆口语评测（新版本 SOE-N · WebSocket wss://soe.cloud.tencent.com/soe/api/{AppID}）直连服务。

适配腾讯云「口语评测（新版 / soenew）」预付费资源包：
- 若后台未显式填写数字 AppID，自动通过 cam.tencentcloudapi.com (GetUserAppId) 获取主账号 AppID 并缓存；
- 按官方 HMAC-SHA1 规范生成 WebSocket 签名并流式推送 16kHz / 16bit / 单声道 PCM 音频分片；
- 推送 {"type": "end"} 接收完整逐词发音准确度、流利度、完整度与时间戳，计算声学停顿与改进指引。
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import io
import json
import logging
import random
import struct
import time
import urllib.parse
import uuid
import wave
from datetime import datetime, timezone

import httpx
import websockets

from ..errors import ApiError
from .ai_assessment import _extract_json_object
from .llm import LLMError, chat_completion
from .runtime_config import RuntimeLLMConfig, RuntimeTencentSOEConfig

logger = logging.getLogger("app.tencent_soe")

_SOE_WS_HOST = "soe.cloud.tencent.com"
_CAM_HOST = "cam.tencentcloudapi.com"

# 16kHz * 2 bytes/sample = 32,000 bytes/sec; 每次推送 3200B (100ms 语音帧)
_WS_FRAME_BYTES = 3200
# 腾讯云新版 SOE-N 严格限速：1 秒内最多发送 3 秒音频数据；
# 按 2.0 倍速匀速节流（每 100ms 音频间隔 50ms 发送），预留充足网络抖动余量，彻底避免 4000 限速报错
_WS_FRAME_INTERVAL_SEC = 0.050

# 按 SecretId 缓存自动查询到的腾讯云数字 AppID
_APP_ID_CACHE: dict[str, str] = {}


class TencentSOEError(Exception):
    """腾讯云 SOE-N 评测接口调用异常。"""


def _hmac_sha256(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


async def _resolve_tencent_app_id(cfg: RuntimeTencentSOEConfig) -> str:
    """优先使用后台填写的数字 AppID；未填时自动调用 CAM GetUserAppId 获取并缓存。"""
    configured = (cfg.soe_app_id or "").strip()
    if configured.isdigit():
        return configured

    cached = _APP_ID_CACHE.get(cfg.secret_id)
    if cached:
        return cached

    payload_bytes = b"{}"
    timestamp = int(time.time())
    date = datetime.fromtimestamp(timestamp, tz=timezone.utc).strftime("%Y-%m-%d")
    content_type = "application/json; charset=utf-8"
    action = "GetUserAppId"
    service = "cam"

    canonical_headers = (
        f"content-type:{content_type}\n"
        f"host:{_CAM_HOST}\n"
        f"x-tc-action:{action.lower()}\n"
    )
    signed_headers = "content-type;host;x-tc-action"
    hashed_payload = hashlib.sha256(payload_bytes).hexdigest()
    canonical_request = (
        f"POST\n/\n\n{canonical_headers}\n{signed_headers}\n{hashed_payload}"
    )
    credential_scope = f"{date}/{service}/tc3_request"
    string_to_sign = (
        f"TC3-HMAC-SHA256\n{timestamp}\n{credential_scope}\n"
        f"{hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()}"
    )

    secret_date = _hmac_sha256(f"TC3{cfg.secret_key}".encode("utf-8"), date)
    secret_service = _hmac_sha256(secret_date, service)
    secret_signing = _hmac_sha256(secret_service, "tc3_request")
    signature = hmac.new(
        secret_signing, string_to_sign.encode("utf-8"), hashlib.sha256
    ).hexdigest()

    headers = {
        "Authorization": (
            f"TC3-HMAC-SHA256 Credential={cfg.secret_id}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        ),
        "Content-Type": content_type,
        "Host": _CAM_HOST,
        "X-TC-Action": action,
        "X-TC-Version": "2019-01-16",
        "X-TC-Timestamp": str(timestamp),
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                f"https://{_CAM_HOST}/", content=payload_bytes, headers=headers
            )
    except httpx.HTTPError as exc:
        raise TencentSOEError(f"自动获取腾讯云 AppID 失败：{exc}") from exc

    try:
        body = resp.json().get("Response", {})
    except ValueError as exc:
        raise TencentSOEError("腾讯云 CAM 响应异常，请检查 SecretId / SecretKey") from exc

    if "Error" in body:
        err = body["Error"]
        raise TencentSOEError(
            f"[{err.get('Code', 'CAMError')}] {err.get('Message', '无法获取腾讯云 AppID')}"
        )

    app_id = str(body.get("AppId") or "").strip()
    if not app_id.isdigit():
        raise TencentSOEError("未能获取腾讯云账号 AppID，请在后台手动填写账号数字 AppID")

    _APP_ID_CACHE[cfg.secret_id] = app_id
    return app_id


def _build_soenew_ws_url(
    *,
    app_id: str,
    cfg: RuntimeTencentSOEConfig,
    voice_id: str,
    ref_text: str,
    eval_mode: int,
) -> str:
    """按腾讯云智聆口语评测（新版）WebSocket 规范构建签名 URL。"""
    now = int(time.time())
    params: dict[str, str] = {
        "secretid": cfg.secret_id,
        "timestamp": str(now),
        "expired": str(now + 600),
        "nonce": str(random.randint(100_000, 99_999_999)),
        "voice_id": voice_id,
        "server_engine_type": "16k_en",
        "eval_mode": str(eval_mode),
        "ref_text": ref_text.strip(),
        "voice_format": "0",  # 0 = pcm
        "score_coeff": f"{round(cfg.score_coeff, 1):.1f}",
        "text_mode": "0",
    }

    sorted_items = sorted(params.items(), key=lambda x: x[0])
    # 签名原文严格不进行 URLEncode
    sign_str = (
        f"{_SOE_WS_HOST}/soe/api/{app_id}?"
        + "&".join(f"{k}={v}" for k, v in sorted_items)
    )
    digest = hmac.new(
        cfg.secret_key.encode("utf-8"),
        sign_str.encode("utf-8"),
        hashlib.sha1,
    ).digest()
    raw_sig = base64.b64encode(digest).decode("ascii")

    query_str = "&".join(
        f"{k}={urllib.parse.quote(v, safe='')}" for k, v in sorted_items
    )
    sig_encoded = urllib.parse.quote(raw_sig, safe="")
    return f"wss://{_SOE_WS_HOST}/soe/api/{app_id}?{query_str}&signature={sig_encoded}"


def extract_pcm_from_wav(wav_bytes: bytes) -> tuple[bytes, int]:
    """解析并校验 16kHz 16bit 单声道 WAV，返回 (纯 PCM 偶数长度字节, 音频时长 ms)。"""
    try:
        with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
            channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            framerate = wf.getframerate()
            nframes = wf.getnframes()
            pcm = wf.readframes(nframes)
    except wave.Error as exc:
        raise ApiError(400, 40001, f"音频不是有效的 WAV 格式：{exc}") from exc

    if channels != 1 or sampwidth != 2 or framerate != 16000:
        raise ApiError(
            400,
            40001,
            f"音频参数不符合腾讯 SOE 要求（需要 16kHz/16bit/单声道，当前为 {framerate}Hz/{sampwidth * 8}bit/{channels}ch）",
        )

    if len(pcm) < 6400:  # < 0.2s
        raise ApiError(400, 40001, "录音时长过短（不足 0.2 秒），请朗读完整后再提交")

    if len(pcm) % 2 == 1:
        pcm = pcm[:-1]

    duration_ms = int(round(len(pcm) / (16000 * 2) * 1000))
    return pcm, duration_ms


async def transmit_oral_pcm(
    *,
    pcm_bytes: bytes,
    ref_text: str,
    eval_mode: int,
    cfg: RuntimeTencentSOEConfig,
) -> tuple[dict, str]:
    """将 16kHz 16bit 单声道 PCM 通过新版 WebSocket 接口发送至腾讯云智聆 SOE-N。"""
    if not cfg.enabled:
        raise ApiError(
            503,
            50301,
            "管理员暂未配置腾讯云口语评测（SOE）密钥，请前往后台「AI 与腾讯口语评测配置」填写 SecretId 与 SecretKey。",
        )

    app_id = await _resolve_tencent_app_id(cfg)
    voice_id = uuid.uuid4().hex
    ws_url = _build_soenew_ws_url(
        app_id=app_id,
        cfg=cfg,
        voice_id=voice_id,
        ref_text=ref_text,
        eval_mode=eval_mode,
    )

    try:
        async with websockets.connect(
            ws_url,
            open_timeout=12,
            close_timeout=5,
            max_size=4 * 1024 * 1024,
        ) as ws:
            # 1. 等待握手确认消息
            handshake_raw = await asyncio.wait_for(ws.recv(), timeout=12)
            handshake = json.loads(handshake_raw)
            if int(handshake.get("code", 0)) != 0:
                raise TencentSOEError(
                    f"[{handshake.get('code')}] {handshake.get('message', '新版口语评测握手鉴权失败')}"
                )

            # 2. 按 3200B (100ms 音频) 匀速节流发送（<= 2.0 秒音频/秒，严格满足腾讯 <= 3 秒音频/秒限速）
            send_start = time.monotonic()
            frame_index = 0
            for idx in range(0, len(pcm_bytes), _WS_FRAME_BYTES):
                chunk = pcm_bytes[idx : idx + _WS_FRAME_BYTES]
                if len(chunk) % 2 == 1:
                    chunk = chunk[:-1]
                if not chunk:
                    continue
                if frame_index > 0:
                    target_time = send_start + frame_index * _WS_FRAME_INTERVAL_SEC
                    wait_sec = target_time - time.monotonic()
                    if wait_sec > 0:
                        await asyncio.sleep(wait_sec)
                await ws.send(chunk)
                frame_index += 1

            # 3. 发送结束标记并读取最终评测结果
            await ws.send(json.dumps({"type": "end"}))

            final_result: dict | None = None
            last_result: dict | None = None
            deadline = time.monotonic() + 30.0

            while time.monotonic() < deadline:
                remaining = max(1.0, deadline - time.monotonic())
                raw_msg = await asyncio.wait_for(ws.recv(), timeout=remaining)
                msg = json.loads(raw_msg)
                code = int(msg.get("code", 0))
                if code != 0:
                    raise TencentSOEError(
                        f"[{code}] {msg.get('message', '新版口语评测返回错误')}"
                    )
                res_obj = msg.get("result")
                if isinstance(res_obj, dict):
                    last_result = res_obj
                if int(msg.get("final", 0)) == 1:
                    final_result = res_obj if isinstance(res_obj, dict) else last_result
                    break

            if final_result is None:
                if last_result is not None:
                    final_result = last_result
                else:
                    raise TencentSOEError("腾讯云新版口语评测未返回最终结果，请稍后重试")

            return final_result, voice_id
    except TencentSOEError:
        raise
    except asyncio.TimeoutError as exc:
        raise TencentSOEError("腾讯云新版口语评测连接或等待响应超时，请稍后重试") from exc
    except Exception as exc:
        raise TencentSOEError(f"腾讯云新版口语评测 WebSocket 通信异常：{exc}") from exc


def _normalize_pct(raw: object, is_unit_ratio: bool = False) -> int:
    try:
        val = float(raw)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0
    if val < 0:
        return 0
    if is_unit_ratio and val <= 1.0:
        val *= 100.0
    return max(0, min(100, int(round(val))))


def parse_soe_response(soe_resp: dict, duration_ms: int) -> dict:
    """将腾讯云 SOE-N 原始响应解析为结构化的发音、停顿、流利度与逐词诊断数据。"""
    pron_accuracy = _normalize_pct(soe_resp.get("PronAccuracy"), is_unit_ratio=False)
    pron_fluency = _normalize_pct(soe_resp.get("PronFluency"), is_unit_ratio=True)
    pron_completion = _normalize_pct(soe_resp.get("PronCompletion"), is_unit_ratio=True)
    suggested_score = _normalize_pct(soe_resp.get("SuggestedScore"), is_unit_ratio=False)

    raw_words = soe_resp.get("Words") or []
    words_detail: list[dict] = []
    spoken_timeline: list[dict] = []

    weak_words: list[dict] = []
    omitted_words: list[str] = []
    extra_words: list[str] = []

    for w in raw_words:
        if not isinstance(w, dict):
            continue
        word_text = str(w.get("Word") or w.get("ReferenceWord") or "").strip()
        if not word_text or word_text == "*":
            continue
        match_tag = int(w.get("MatchTag") or 0)
        acc = _normalize_pct(w.get("PronAccuracy"), is_unit_ratio=False)
        flu = _normalize_pct(w.get("PronFluency"), is_unit_ratio=True)
        begin_ms = int(w.get("MemBeginTime") or 0)
        end_ms = int(w.get("MemEndTime") or 0)

        phones: list[dict] = []
        weak_phones: list[str] = []
        for p in w.get("PhoneInfos") or []:
            if not isinstance(p, dict):
                continue
            p_acc = _normalize_pct(p.get("PronAccuracy"), is_unit_ratio=False)
            p_name = str(p.get("Phone") or "").strip()
            if p_name:
                phones.append({"phone": p_name, "accuracy": p_acc})
                if p_acc < 70:
                    weak_phones.append(p_name)

        entry = {
            "word": word_text,
            "accuracy": acc,
            "fluency": flu,
            "match_tag": match_tag,  # 0正常 1多读 2漏读 3错读
            "begin_ms": begin_ms,
            "end_ms": end_ms,
            "phones": phones,
            "weak_phones": weak_phones,
        }
        words_detail.append(entry)

        if match_tag == 2:
            omitted_words.append(word_text)
        elif match_tag == 1:
            extra_words.append(word_text)
        else:
            if acc < 75 or match_tag == 3:
                weak_words.append(entry)
            if end_ms > begin_ms:
                spoken_timeline.append(entry)

    # 真实声学停顿分析（通过相邻词 MemBeginTime - MemEndTime 计算）
    spoken_timeline.sort(key=lambda item: item["begin_ms"])
    pauses: list[dict] = []
    max_pause_ms = 0
    for idx in range(1, len(spoken_timeline)):
        prev_w = spoken_timeline[idx - 1]
        curr_w = spoken_timeline[idx]
        gap = curr_w["begin_ms"] - prev_w["end_ms"]
        if gap > max_pause_ms:
            max_pause_ms = gap
        if gap >= 650:
            pauses.append(
                {
                    "after_word": prev_w["word"],
                    "before_word": curr_w["word"],
                    "gap_ms": int(gap),
                    "severity": "long" if gap >= 1100 else "medium",
                }
            )

    long_pauses = sum(1 for p in pauses if p["severity"] == "long")
    med_pauses = sum(1 for p in pauses if p["severity"] == "medium")
    pause_penalty = long_pauses * 12 + med_pauses * 6
    base_pause = max(pron_fluency, 60) if spoken_timeline else pron_fluency
    pause_score = max(20, min(100, int(round(base_pause - pause_penalty))))

    spoken_count = len(spoken_timeline)
    wpm = int(round(spoken_count / max(duration_ms / 1000.0, 1.0) * 60)) if spoken_count else 0

    pause_analysis = {
        "unnatural_pause_count": len(pauses),
        "max_pause_ms": int(max_pause_ms),
        "wpm": wpm,
        "pauses": pauses[:8],
    }

    issue_summary: list[str] = []
    improvement_guide: list[str] = []

    if weak_words:
        top_weak = "、".join(f"{w['word']}({w['accuracy']}分)" for w in weak_words[:5])
        issue_summary.append(f"发音准确度偏低的重点词：{top_weak}。")
        improvement_guide.append(
            f"优先点击下方红色或橙色单词听标准读音，重点慢速跟读 {weak_words[0]['word']} 等低分词的元音饱满度与词尾辅音。"
        )
    else:
        issue_summary.append("整体单词发音准确度表现稳健，核心音节清晰度较好。")

    if omitted_words:
        issue_summary.append(f"存在漏读词（{len(omitted_words)} 处）：{'、'.join(omitted_words[:5])}。")
        improvement_guide.append("朗读长句时视线提前扫过下一意群，避免因急于换气导致虚词或词尾漏读。")

    if pauses:
        top_p = pauses[0]
        issue_summary.append(
            f"检测到 {len(pauses)} 处偏长停顿（最长 {max_pause_ms / 1000:.1f}s，出现在 \"{top_p['after_word']}\" 与 \"{top_p['before_word']}\" 之间）。"
        )
        improvement_guide.append(
            "按意群（词块）而非逐词朗读，在逗号或短语边界处自然换气，减少词间犹豫停顿。"
        )
    else:
        issue_summary.append(f"停顿节奏整体连贯自然，平均语速约 {wpm} 词/分钟。")

    if pron_fluency < 75:
        improvement_guide.append("建议先以 0.85 倍速完整顺读 2 遍建立口腔肌肉记忆，再恢复正常语速连贯输出。")
    if not improvement_guide:
        improvement_guide.append("基础清晰度和连贯性都已不错，下一步可重点打磨句中重音起伏与自然连读。")

    return {
        "suggested_score": suggested_score,
        "pron_accuracy": pron_accuracy,
        "pron_fluency": pron_fluency,
        "pron_completion": pron_completion,
        "pause_score": pause_score,
        "pause_analysis": pause_analysis,
        "words_detail": words_detail,
        "weak_words": weak_words,
        "omitted_words": omitted_words,
        "extra_words": extra_words,
        "issue_summary": issue_summary,
        "improvement_guide": improvement_guide,
    }


async def enrich_guide_with_llm(
    *,
    ref_text: str,
    parsed: dict,
    llm_cfg: RuntimeLLMConfig,
) -> tuple[list[str], list[str]]:
    """若后台同时配置了大模型，则基于腾讯 SOE-N 的真实声学指标生成更细腻的中文问题汇总与改进指引。"""
    if not llm_cfg.enabled:
        return parsed["issue_summary"], parsed["improvement_guide"]

    weak_brief = [
        {
            "word": w["word"],
            "accuracy": w["accuracy"],
            "weak_phones": w["weak_phones"],
        }
        for w in parsed["weak_words"][:6]
    ]
    prompt = (
        "你是外语口语发音教练。以下是腾讯云智聆口语评测（新版 SOE）返回的真实声学数据，"
        "请据此输出简洁、精准、非聊天式的中文诊断汇总与改进指引（严禁使用任何表情包或颜文字），严格返回 JSON：\n"
        '{"issue_summary": ["2~4条具体问题汇总"], "improvement_guide": ["3条可立刻照做的练习指引"]}\n\n'
        f"参考文本：{ref_text}\n"
        f"综合分：{parsed['suggested_score']}，发音准确度：{parsed['pron_accuracy']}，"
        f"流利度：{parsed['pron_fluency']}，停顿节奏分：{parsed['pause_score']}，完整度：{parsed['pron_completion']}\n"
        f"语速：{parsed['pause_analysis']['wpm']} WPM，异常停顿：{parsed['pause_analysis']['pauses']}\n"
        f"低分发音词：{weak_brief}\n"
        f"漏读词：{parsed['omitted_words']}"
    )

    try:
        raw = await chat_completion(
            [{"role": "user", "content": prompt}],
            llm_cfg,
            max_tokens_override=500,
        )
        obj = _extract_json_object(raw)
        issues = [str(x).strip() for x in (obj.get("issue_summary") or []) if str(x).strip()][:5]
        guides = [str(x).strip() for x in (obj.get("improvement_guide") or []) if str(x).strip()][:5]
        if issues and guides:
            return issues, guides
    except (LLMError, ValueError, KeyError, TypeError) as exc:
        logger.info("LLM 辅助润色诊断指引跳过，沿用声学诊断结果：%s", exc)

    return parsed["issue_summary"], parsed["improvement_guide"]


async def transcribe_free_speech_with_soe(
    *,
    pcm_bytes: bytes,
    topic_hint: str,
    cfg: RuntimeTencentSOEConfig,
) -> dict:
    """利用腾讯云智聆口语评测（新版 SOE-N · eval_mode=3 自由说）将即兴口语录音转写为文字并附带声学分。"""
    hint = (topic_hint or "").strip()
    # SOE-N 自由说模式要求 ref_text 非空，传入简短英文主题词即可
    safe_ref = " ".join(hint.split()[:12]) if hint else "campus life"
    resp, voice_id = await transmit_oral_pcm(
        pcm_bytes=pcm_bytes,
        ref_text=safe_ref,
        eval_mode=3,  # 3 = 自由说模式（Free Talk）
        cfg=cfg,
    )

    raw_words = resp.get("Words") or []
    recognized: list[str] = []
    for w in raw_words:
        if not isinstance(w, dict):
            continue
        word_text = str(w.get("Word") or "").strip()
        if not word_text or word_text == "*":
            continue
        recognized.append(word_text)

    transcript = " ".join(recognized).strip()
    if transcript:
        transcript = transcript[0].upper() + transcript[1:]

    return {
        "transcript": transcript,
        "word_count": len(recognized),
        "engine": "tencent_soe_freetalk",
        "session_id": voice_id,
        "soe_scores": {
            "suggested_score": _normalize_pct(resp.get("SuggestedScore"), is_unit_ratio=False),
            "pron_accuracy": _normalize_pct(resp.get("PronAccuracy"), is_unit_ratio=False),
            "pron_fluency": _normalize_pct(resp.get("PronFluency"), is_unit_ratio=True),
        },
    }


async def test_soe_connectivity(cfg: RuntimeTencentSOEConfig) -> dict:
    """连接腾讯云智聆口语评测（新版 SOE-N）WebSocket 发送 0.6s 探测 PCM，验证密钥与新版资源包是否连通。"""
    if not cfg.enabled:
        raise ApiError(400, 40001, "请先填写并保存腾讯云 SecretId 与 SecretKey 后再测试。")

    sample_count = 9600
    pcm = struct.pack(f"<{sample_count}h", *([0] * sample_count))
    started = time.perf_counter()
    try:
        app_id = await _resolve_tencent_app_id(cfg)
        _resp, voice_id = await transmit_oral_pcm(
            pcm_bytes=pcm,
            ref_text="Hello world.",
            eval_mode=1,
            cfg=cfg,
        )
    except TencentSOEError as exc:
        raise ApiError(502, 50001, f"腾讯云新版口语评测（SOE）连通失败：{exc}") from exc

    latency_ms = int(round((time.perf_counter() - started) * 1000))
    return {
        "ok": True,
        "region": f"SOE新版 · AppID {app_id}",
        "latency_ms": latency_ms,
        "session_id": voice_id,
        "request_id": voice_id,
    }
