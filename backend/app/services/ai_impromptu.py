"""模块 4：计时即兴表达一次性 AI 结构化评价服务（共用后台大模型，无来回对话）。"""

from __future__ import annotations

import json
import logging
import re

from ..errors import ApiError
from .ai_assessment import _clamp_int, _extract_json_object
from .llm import LLMError, chat_completion
from .runtime_config import RuntimeLLMConfig

logger = logging.getLogger("app.ai_impromptu")

_VALID_ISSUE_CATS = {"pronunciation", "grammar", "expression"}


async def evaluate_impromptu_with_ai(
    *,
    topic_title: str,
    topic_prompt_en: str,
    transcript: str,
    duration_sec: int,
    time_limit_sec: int,
    english_level: str | None,
    mbti_type: str | None,
    cfg: RuntimeLLMConfig,
) -> dict:
    if not cfg.enabled:
        raise ApiError(
            503,
            50301,
            "管理员暂未配置大模型 API Key，请前往后台「大模型与 AI 配置」完成配置后再使用即兴表达评价。",
        )

    words = re.findall(r"[A-Za-z']+", transcript)
    word_count = len(words)
    wpm = int(round(word_count / max(duration_sec, 5) * 60)) if word_count else 0

    system_prompt = (
        "你是「语脉」的英文即兴口语考官与纠错教练。\n"
        "用户刚刚完成了一次**限时即兴口头表达**（单次输出，没有来回多轮对话）。\n"
        "请你根据题目、用户的口语转写文本、用时与用户当前等级，给出**一次性、客观、可落地的结构化评价**，\n"
        "并精准提炼出需要自动归集到用户「错题本」里的 **发音注意点（pronunciation）** 与 **句式语法/中式表达问题（grammar / expression）**。\n\n"
        "请严格仅输出一个合法 JSON 对象，字段如下：\n"
        "{\n"
        '  "overall_score": 0到100之间的整数,\n'
        '  "scores": {\n'
        '    "fluency": 0到100（流利连贯度）,\n'
        '    "vocabulary": 0到100（词汇丰富度）,\n'
        '    "grammar": 0到100（句式语法准确度）,\n'
        '    "relevance": 0到100（切题与逻辑度）\n'
        "  },\n"
        '  "summary": "60~110字中文总评，结合本次用时、语速和表达内容给出真诚反馈",\n'
        '  "highlights": ["2~3条本次表达做得好的具体亮点（中文）"],\n'
        '  "issues": [\n'
        "    {\n"
        '      "category": "pronunciation 或 grammar 或 expression",\n'
        '      "original_text": "用户原句中出现问题的片段或本次用到的易错发音词",\n'
        '      "corrected_text": "更正确或更地道的英文改写 / 正确读法",\n'
        '      "phonetic_tip": "若是 pronunciation 填音标/重音/连读提醒，如 /ˈkʌmf.tə.bəl/ 三音节轻读；否则留空字符串",\n'
        '      "explanation": "简洁中文解析为什么这样改或怎么读更自然"\n'
        "    }\n"
        "  ],\n"
        '  "upgraded_version": "基于用户原本想表达的意思，改写成一段自然地道、贴合其当前等级+1档的完整英文示范（45~90词）"\n'
        "}\n"
        "要求：issues 至少返回 2~4 条高质量可执行条目（至少包含 1 条 pronunciation 发音/重音/连读提醒，以及 1~3 条 grammar/expression 句式改写）。所有字段严禁使用任何表情包（Emoji）或颜文字。"
    )

    user_prompt = (
        f"【题目】{topic_title}\n"
        f"【英文题干】{topic_prompt_en}\n"
        f"【用户画像参考】等级={english_level or '未测评'}，MBTI={mbti_type or '未测评'}\n"
        f"【计时数据】限时 {time_limit_sec} 秒，实际用时 {duration_sec} 秒，约 {word_count} 词（约 {wpm} 词/分钟）\n"
        f"【用户口头输出转写内容】\n{transcript}\n\n"
        "请直接输出严格 JSON 评价报告："
    )

    try:
        raw_reply = await chat_completion(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            cfg,
            max_tokens_override=max(cfg.max_tokens, 900),
        )
    except LLMError as exc:
        logger.error("即兴表达 AI 评价调用失败：%s", exc)
        raise ApiError(502, 50001, f"AI 评价调用失败：{exc}") from exc

    try:
        parsed = _extract_json_object(raw_reply)
    except (ValueError, json.JSONDecodeError) as exc:
        logger.warning("即兴评价返回非合法 JSON：%s | 原始：%s", exc, raw_reply[:300])
        raise ApiError(502, 50001, "AI 评价格式解析异常，请重试提交") from exc

    raw_scores = parsed.get("scores") if isinstance(parsed.get("scores"), dict) else {}
    fluency = _clamp_int(raw_scores.get("fluency"), 20, 100, 72)
    vocabulary = _clamp_int(raw_scores.get("vocabulary"), 20, 100, 70)
    grammar = _clamp_int(raw_scores.get("grammar"), 20, 100, 70)
    relevance = _clamp_int(raw_scores.get("relevance"), 20, 100, 76)
    avg = int(round((fluency + vocabulary + grammar + relevance) / 4))
    overall_score = _clamp_int(parsed.get("overall_score"), 20, 100, avg)

    summary = str(parsed.get("summary") or "").strip() or "已完成本次限时即兴表达，建议重点复盘下方句式与发音提示。"
    raw_hl = parsed.get("highlights")
    highlights = [str(x).strip() for x in raw_hl if str(x).strip()][:4] if isinstance(raw_hl, list) else []

    raw_issues = parsed.get("issues")
    issues: list[dict] = []
    if isinstance(raw_issues, list):
        for item in raw_issues[:6]:
            if not isinstance(item, dict):
                continue
            cat = str(item.get("category") or "grammar").strip().lower()
            if cat not in _VALID_ISSUE_CATS:
                cat = "grammar"
            orig = str(item.get("original_text") or "").strip()
            corr = str(item.get("corrected_text") or "").strip()
            if not orig or not corr:
                continue
            issues.append(
                {
                    "category": cat,
                    "original_text": orig[:500],
                    "corrected_text": corr[:500],
                    "phonetic_tip": str(item.get("phonetic_tip") or "").strip()[:160],
                    "explanation": str(item.get("explanation") or "").strip()[:600],
                }
            )

    upgraded_version = str(parsed.get("upgraded_version") or "").strip()

    return {
        "word_count": word_count,
        "wpm": wpm,
        "overall_score": overall_score,
        "scores": {
            "fluency": fluency,
            "vocabulary": vocabulary,
            "grammar": grammar,
            "relevance": relevance,
        },
        "summary": summary,
        "highlights": highlights,
        "issues": issues,
        "upgraded_version": upgraded_version,
    }
