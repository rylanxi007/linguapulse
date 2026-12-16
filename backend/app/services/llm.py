"""OpenAI 兼容协议真实大模型调用（DeepSeek / 通义千问 / 硅基流动 / OpenAI 等）。"""

from __future__ import annotations

import ipaddress
import json
import logging
from collections.abc import AsyncIterator
from urllib.parse import urlparse

import httpx

from .runtime_config import RuntimeLLMConfig

logger = logging.getLogger("app.llm")


class LLMError(Exception):
    """上游真实大模型调用失败。"""


def _endpoint(base_url: str) -> str:
    base = base_url.rstrip("/")
    if base.endswith("/chat/completions"):
        return base
    return f"{base}/chat/completions"


def _trust_env_for(url: str) -> bool:
    """本地/内网大模型网关不走系统代理，避免 WSL 代理劫持。"""
    host = urlparse(url).hostname
    if not host or host == "localhost":
        return False
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        return True
    return not (address.is_loopback or address.is_private)


async def chat_completion(
    messages: list[dict],
    cfg: RuntimeLLMConfig,
    *,
    max_tokens_override: int | None = None,
) -> str:
    """使用当前生效的大模型配置发起真实对话请求。"""
    if not cfg.enabled:
        raise LLMError("尚未配置真实大模型 API Key / Base URL / Model")

    url = _endpoint(cfg.base_url)
    payload = {
        "model": cfg.model,
        "messages": messages,
        "temperature": cfg.temperature,
        "max_tokens": max_tokens_override or cfg.max_tokens,
        "stream": False,
    }
    headers = {
        "Authorization": f"Bearer {cfg.api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(
            timeout=cfg.timeout,
            trust_env=_trust_env_for(url),
        ) as client:
            response = await client.post(url, json=payload, headers=headers)
    except httpx.TimeoutException as exc:
        raise LLMError(f"大模型响应超时（>{cfg.timeout:.0f}s）") from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"网络请求异常：{exc}") from exc

    if response.status_code >= 400:
        snippet = (response.text or "")[:240].replace("\n", " ")
        logger.warning("LLM HTTP %s: %s", response.status_code, snippet)
        raise LLMError(f"上游返回 HTTP {response.status_code}：{snippet or '请检查 Key 或模型名称'}")

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise LLMError("上游响应不符合 OpenAI Chat Completions 协议") from exc

    if not isinstance(content, str) or not content.strip():
        raise LLMError("大模型返回内容为空")
    return content.strip()


async def stream_chat_completion(
    messages: list[dict],
    cfg: RuntimeLLMConfig,
    *,
    meta_out: dict | None = None,
) -> AsyncIterator[str]:
    """真实流式调用 OpenAI 兼容协议大模型，逐片 yield 文本增量，并在 meta_out 中记录 finish_reason。"""
    if not cfg.enabled:
        raise LLMError("尚未配置真实大模型 API Key / Base URL / Model")

    url = _endpoint(cfg.base_url)
    payload = {
        "model": cfg.model,
        "messages": messages,
        "temperature": cfg.temperature,
        "max_tokens": cfg.max_tokens,
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {cfg.api_key}",
        "Content-Type": "application/json",
    }

    finish_reason: str | None = None
    saw_done_marker = False

    try:
        async with httpx.AsyncClient(
            timeout=httpx.Timeout(cfg.timeout, read=max(cfg.timeout, 120.0)),
            trust_env=_trust_env_for(url),
        ) as client:
            async with client.stream("POST", url, json=payload, headers=headers) as response:
                if response.status_code >= 400:
                    raw_err = await response.aread()
                    snippet = raw_err.decode("utf-8", errors="ignore")[:240].replace("\n", " ")
                    raise LLMError(f"上游返回 HTTP {response.status_code}：{snippet or '请检查 Key 或模型名称'}")

                async for line in response.aiter_lines():
                    text = line.strip()
                    if not text or not text.startswith("data:"):
                        continue
                    data_str = text[5:].strip()
                    if data_str == "[DONE]":
                        saw_done_marker = True
                        break
                    try:
                        chunk = json.loads(data_str)
                    except ValueError:
                        continue
                    choices = chunk.get("choices") or []
                    if not choices:
                        continue
                    choice0 = choices[0]
                    if choice0.get("finish_reason"):
                        finish_reason = str(choice0["finish_reason"])
                    delta = choice0.get("delta") or {}
                    piece = delta.get("content")
                    if isinstance(piece, str) and piece:
                        yield piece
    except httpx.TimeoutException as exc:
        raise LLMError(f"大模型流式响应超时（>{cfg.timeout:.0f}s）") from exc
    except httpx.HTTPError as exc:
        raise LLMError(f"网络请求异常：{exc}") from exc
    finally:
        if meta_out is not None:
            meta_out["finish_reason"] = finish_reason or ("stop" if saw_done_marker else "incomplete")
            meta_out["max_tokens"] = cfg.max_tokens
