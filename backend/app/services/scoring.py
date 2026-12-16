"""测评评分引擎：英语分项得分 + MBTI 四维倾向。"""

from __future__ import annotations

from ..data.questions import QUESTION_MAP
from ..errors import ApiError
from .persona import build_persona, level_for_score

_LETTER_GROUPS = (("E", "I"), ("S", "N"), ("T", "F"), ("J", "P"))


def _normalize_key(raw: str) -> str:
    return (raw or "").strip().upper()


def score_answers(answers: list[tuple[str, str]]) -> dict:
    """根据 (question_id, selected_key) 列表计算测评结果。

    - 支持部分作答：按已答题归一化，未答题不计分。
    - 未知题目 / 非法选项返回 40001。
    - 重复提交同一题以最后一次为准。
    """
    if not answers:
        raise ApiError(400, 40001, "请至少完成一道题目后再提交")

    chosen: dict[str, str] = {}
    for question_id, selected_key in answers:
        question_id = (question_id or "").strip()
        if question_id not in QUESTION_MAP:
            raise ApiError(400, 40001, f"题目 {question_id or '-'} 不存在")
        chosen[question_id] = _normalize_key(selected_key)

    sub_totals = {"vocab": 0, "comprehension": 0, "expression": 0}
    sub_lows = {"vocab": 0, "comprehension": 0, "expression": 0}
    sub_highs = {"vocab": 0, "comprehension": 0, "expression": 0}
    mbti_points = {letter: 0 for letter in "EISNTFJP"}
    raw_answers: list[dict] = []

    for question_id, selected_key in chosen.items():
        question = QUESTION_MAP[question_id]
        option = next(
            (item for item in question["options"] if item["key"] == selected_key),
            None,
        )
        if option is None:
            raise ApiError(
                400, 40001, f"题目 {question_id} 的选项 {selected_key or '-'} 不合法"
            )

        for key in sub_totals:
            values = [int(item["subs"][key]) for item in question["options"]]
            sub_totals[key] += int(option["subs"][key])
            sub_lows[key] += min(values)
            sub_highs[key] += max(values)
        for letter, weight in option["mbti"].items():
            if letter in mbti_points:
                mbti_points[letter] += int(weight)

        raw_answers.append(
            {"question_id": question_id, "selected_key": selected_key}
        )

    # 分项得分按「已答题中该维度的可选区间」归一化到 20~100：
    # 全部选到该维度最强选项得 100，最弱选项得 20，保证 C1 可达且有区分度。
    sub_scores: dict[str, int] = {}
    for key in sub_totals:
        span = sub_highs[key] - sub_lows[key]
        ratio = (
            (sub_totals[key] - sub_lows[key]) / span if span > 0 else 0.5
        )
        sub_scores[key] = max(20, min(100, int(round(20 + 80 * ratio))))
    english_score = int(
        round(
            0.30 * sub_scores["vocab"]
            + 0.40 * sub_scores["comprehension"]
            + 0.30 * sub_scores["expression"]
        )
    )
    english_score = max(0, min(100, english_score))
    english_level = level_for_score(english_score)

    dimensions: dict[str, int] = {}
    mbti_letters: list[str] = []
    for left, right in _LETTER_GROUPS:
        left_points = mbti_points[left]
        right_points = mbti_points[right]
        total = left_points + right_points
        left_pct = int(round(left_points / total * 100)) if total else 50
        dimensions[f"{left}_{right}"] = left_pct
        mbti_letters.append(left if left_pct >= 50 else right)

    mbti_type = "".join(mbti_letters)
    persona = build_persona(mbti_type, english_level)

    return {
        "english_level": english_level,
        "english_score": english_score,
        "sub_scores": sub_scores,
        "mbti_type": mbti_type,
        "mbti_dimensions": dimensions,
        "persona_title": persona["persona_title"],
        "persona_summary": persona["persona_summary"],
        "ai_strategy_hint": persona["ai_strategy_hint"],
        "raw_answers": raw_answers,
    }


def serialize_assessment(assessment) -> dict:  # noqa: ANN001
    """把 AssessmentResult ORM 对象序列化为契约结构（直接透出 AI 生成的人格称号、摘要与策略）。"""
    from ..utils import iso_z  # 局部导入避免循环

    mbti_type = assessment.mbti_type
    english_level = assessment.english_level
    stored_strategy = (getattr(assessment, "ai_strategy_hint", None) or "").strip()
    if not stored_strategy:
        stored_strategy = build_persona(mbti_type, english_level)["ai_strategy_hint"]
    return {
        "assessment_id": assessment.id,
        "target_language": getattr(assessment, "target_language", "en") or "en",
        "english_level": english_level,
        "english_score": assessment.english_score,
        "sub_scores": assessment.sub_scores or {},
        "mbti_type": mbti_type,
        "mbti_dimensions": assessment.mbti_dimensions or {},
        "persona_title": assessment.persona_title,
        "persona_summary": assessment.persona_summary,
        "ai_strategy_hint": stored_strategy,
        "created_at": iso_z(assessment.created_at),
    }


def serialize_assessment_summary(assessment) -> dict:  # noqa: ANN001
    """用户画像中展示的最近一次测评摘要（优先读取 AI 生成并落库的专属策略）。"""
    from ..utils import iso_z

    stored_strategy = (getattr(assessment, "ai_strategy_hint", None) or "").strip()
    if not stored_strategy:
        stored_strategy = build_persona(assessment.mbti_type, assessment.english_level)[
            "ai_strategy_hint"
        ]
    return {
        "assessment_id": assessment.id,
        "target_language": getattr(assessment, "target_language", "en") or "en",
        "english_level": assessment.english_level,
        "english_score": assessment.english_score,
        "mbti_type": assessment.mbti_type,
        "persona_title": assessment.persona_title,
        "ai_strategy_hint": stored_strategy,
        "created_at": iso_z(assessment.created_at),
    }
