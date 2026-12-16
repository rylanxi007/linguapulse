"""AI 驱动的英语学习人格测评分析服务（与 AI 伴学共用同一套大模型配置）。"""

from __future__ import annotations

import json
import logging
import re

from ..data.questions import LANGUAGE_META, QUESTION_MAP, localize_text, normalize_language
from ..errors import ApiError
from .llm import LLMError, chat_completion
from .runtime_config import RuntimeLLMConfig

logger = logging.getLogger("app.ai_assessment")

_VALID_LEVELS = {"A2", "B1", "B2", "C1"}
_MBTI_PATTERN = re.compile(r"^[EI][SN][TF][JP]$")


def _clamp_int(value: object, low: int, high: int, default: int) -> int:
    try:
        num = int(round(float(value)))  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return default
    return max(low, min(high, num))


def _extract_json_object(raw: str) -> dict:
    """从大模型输出中稳健提取 JSON 对象（兼容 ```json 代码块或前后附带文字）。"""
    text = (raw or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)

    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("大模型回复中未包含有效的 JSON 对象")

    candidate = text[start : end + 1]
    parsed = json.loads(candidate)
    if not isinstance(parsed, dict):
        raise ValueError("解析结果不是 JSON 对象")
    return parsed


def _derive_level(score: int) -> str:
    if score >= 90:
        return "C1"
    if score >= 75:
        return "B2"
    if score >= 55:
        return "B1"
    return "A2"


def _validate_and_prepare_answers(
    answers: list[tuple[str, str]],
    target_language: str = "en",
) -> tuple[list[dict], list[str]]:
    if not answers:
        raise ApiError(400, 40001, "请至少完成一道题目后再提交")

    code = normalize_language(target_language)
    chosen: dict[str, str] = {}
    for question_id, selected_key in answers:
        qid = (question_id or "").strip()
        if qid not in QUESTION_MAP:
            raise ApiError(400, 40001, f"题目 {qid or '-'} 不存在")
        chosen[qid] = (selected_key or "").strip().upper()

    raw_answers: list[dict] = []
    answer_lines: list[str] = []

    for idx, (qid, key) in enumerate(chosen.items(), start=1):
        question = QUESTION_MAP[qid]
        option = next(
            (item for item in question["options"] if item["key"] == key),
            None,
        )
        if option is None:
            raise ApiError(400, 40001, f"题目 {qid} 的选项 {key or '-'} 不合法")

        raw_answers.append({"question_id": qid, "selected_key": key})
        answer_lines.append(
            f"{idx}. 【{localize_text(question['scenario'], code)}】\n"
            f"   情景：{localize_text(question['prompt_zh'], code)}\n"
            f"   用户选择（{key}）：{localize_text(option['text_zh'], code)}"
        )

    return raw_answers, answer_lines


async def analyze_assessment_with_ai(
    answers: list[tuple[str, str]],
    cfg: RuntimeLLMConfig,
    *,
    target_language: str = "en",
) -> dict:
    """使用后台配置的真实大模型，根据用户的真实作答现场生成个性化外语人格测评结果。"""
    code = normalize_language(target_language)
    lang_name = LANGUAGE_META[code]["name"]
    raw_answers, answer_lines = _validate_and_prepare_answers(answers, code)

    if not cfg.enabled:
        raise ApiError(
            503,
            50301,
            "管理员暂未配置大模型 API Key，请前往后台「AI 与腾讯口语配置」完成配置后再进行 AI 测评分析。",
        )

    system_prompt = (
        f"你是「语脉」的资深外语习得评估专家与学习心理顾问。当前用户正在测评的目标外语是【{lang_name}】。\n"
        f"用户刚刚完成了几道校园{lang_name}开口与表达情景选择题。请你根据用户每一道题的**真实具体选择**，"
        f"综合推断其当前{lang_name}表达自信与能力水平（统一对应 CEFR A2/B1/B2/C1）、三个能力维度得分、MBTI 学习风格四维倾向，"
        f"并为其**量身创作独一无二的{lang_name}学习人格称号、深度诊断摘要和专属 AI 伴学策略**（严禁套用千篇一律的死板模板）。\n\n"
        "请严格仅输出一个合法 JSON 对象，不要输出任何额外解释或 Markdown 之外的文字，字段结构如下：\n"
        "{\n"
        '  "english_level": "A2 或 B1 或 B2 或 C1",\n'
        '  "english_score": 0到100之间的整数,\n'
        '  "sub_scores": {\n'
        '    "vocab": 0到100之间的整数（词汇与表达储备感知）,\n'
        '    "comprehension": 0到100之间的整数（语境理解与应变力）,\n'
        '    "expression": 0到100之间的整数（开口勇气与口语输出力）\n'
        "  },\n"
        '  "mbti_type": "4位大写字母，如 INFP / ENTP / ISTJ",\n'
        '  "mbti_dimensions": {\n'
        '    "E_I": 10到90的整数（代表 E 外向占比，>=50 为 E，<50 为 I）,\n'
        '    "S_N": 10到90的整数（代表 S 实务占比，>=50 为 S，<50 为 N）,\n'
        '    "T_F": 10到90的整数（代表 T 逻辑占比，>=50 为 T，<50 为 F）,\n'
        '    "J_P": 10到90的整数（代表 J 计划占比，>=50 为 J，<50 为 P）\n'
        "  },\n"
        f'  "persona_title": "4~10个中文字的专属{lang_name}学习人格称号，有画面感且贴合本次作答",\n'
        f'  "persona_summary": "80~140字中文个性化洞察，点出用户在刚刚{lang_name}情景中展现的具体习惯、优势与卡点，语气真诚温暖",\n'
        f'  "ai_strategy_hint": "25~55字中文，概括后续 AI 伴学针对{lang_name}应采用的精准教学策略"\n'
        "}\n"
        "注意：mbti_type 的 4 个字母必须与 mbti_dimensions 的四个百分比数值完全一致！所有中文字段严禁使用任何表情包（Emoji）或颜文字。"
    )

    user_prompt = (
        "以下是用户本次测评的真实作答记录，请开始深度分析并输出 JSON：\n\n"
        + "\n\n".join(answer_lines)
    )

    try:
        raw_reply = await chat_completion(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            cfg,
            max_tokens_override=max(cfg.max_tokens, 750),
        )
    except LLMError as exc:
        logger.error("AI 测评分析调用大模型失败：%s", exc)
        raise ApiError(502, 50001, f"AI 测评分析调用大模型失败：{exc}") from exc

    try:
        parsed = _extract_json_object(raw_reply)
    except (ValueError, json.JSONDecodeError) as exc:
        logger.warning("AI 测评返回非合法 JSON：%s | 原始输出：%s", exc, raw_reply[:300])
        raise ApiError(502, 50001, "AI 测评返回格式异常，请稍后重试一次") from exc

    # 校验并规整字段，确保前后端数据结构 100% 稳健
    raw_subs = parsed.get("sub_scores") if isinstance(parsed.get("sub_scores"), dict) else {}
    vocab = _clamp_int(raw_subs.get("vocab"), 20, 100, 70)
    comprehension = _clamp_int(raw_subs.get("comprehension"), 20, 100, 72)
    expression = _clamp_int(raw_subs.get("expression"), 20, 100, 68)

    default_score = int(round(0.30 * vocab + 0.40 * comprehension + 0.30 * expression))
    english_score = _clamp_int(parsed.get("english_score"), 20, 100, default_score)

    raw_level = str(parsed.get("english_level") or "").strip().upper()
    english_level = raw_level if raw_level in _VALID_LEVELS else _derive_level(english_score)

    raw_dims = (
        parsed.get("mbti_dimensions")
        if isinstance(parsed.get("mbti_dimensions"), dict)
        else {}
    )
    e_i = _clamp_int(raw_dims.get("E_I"), 10, 90, 50)
    s_n = _clamp_int(raw_dims.get("S_N"), 10, 90, 50)
    t_f = _clamp_int(raw_dims.get("T_F"), 10, 90, 50)
    j_p = _clamp_int(raw_dims.get("J_P"), 10, 90, 50)

    raw_mbti = str(parsed.get("mbti_type") or "").strip().upper()
    if _MBTI_PATTERN.match(raw_mbti):
        mbti_type = raw_mbti
        # 确保维度数值与字母方向保持一致
        if (mbti_type[0] == "E" and e_i < 50) or (mbti_type[0] == "I" and e_i >= 50):
            e_i = 100 - e_i if e_i != 50 else (62 if mbti_type[0] == "E" else 38)
        if (mbti_type[1] == "S" and s_n < 50) or (mbti_type[1] == "N" and s_n >= 50):
            s_n = 100 - s_n if s_n != 50 else (62 if mbti_type[1] == "S" else 38)
        if (mbti_type[2] == "T" and t_f < 50) or (mbti_type[2] == "F" and t_f >= 50):
            t_f = 100 - t_f if t_f != 50 else (62 if mbti_type[2] == "T" else 38)
        if (mbti_type[3] == "J" and j_p < 50) or (mbti_type[3] == "P" and j_p >= 50):
            j_p = 100 - j_p if j_p != 50 else (62 if mbti_type[3] == "J" else 38)
    else:
        mbti_type = (
            ("E" if e_i >= 50 else "I")
            + ("S" if s_n >= 50 else "N")
            + ("T" if t_f >= 50 else "F")
            + ("J" if j_p >= 50 else "P")
        )

    persona_title = str(parsed.get("persona_title") or "").strip()[:64]
    persona_summary = str(parsed.get("persona_summary") or "").strip()
    ai_strategy_hint = str(parsed.get("ai_strategy_hint") or "").strip()

    if not persona_title or not persona_summary:
        raise ApiError(502, 50001, "AI 测评生成内容不完整，请重新提交一次")

    if not ai_strategy_hint:
        ai_strategy_hint = f"结合 {english_level} 难度与 {mbti_type} 节奏进行个性化情景伴学"

    return {
        "english_level": english_level,
        "english_score": english_score,
        "sub_scores": {
            "vocab": vocab,
            "comprehension": comprehension,
            "expression": expression,
        },
        "mbti_type": mbti_type,
        "mbti_dimensions": {
            "E_I": e_i,
            "S_N": s_n,
            "T_F": t_f,
            "J_P": j_p,
        },
        "persona_title": persona_title,
        "persona_summary": persona_summary,
        "ai_strategy_hint": ai_strategy_hint,
        "raw_answers": raw_answers,
    }
