"""无大模型 API Key（或上游失败）时的高质量规则降级回复引擎。

目标：即使零配置演示，也能给出明显“结合了英语等级 + MBTI + 学习目标”的回答，
而不是固定模板。前端可通过响应中的 applied_profile 展示画像已生效。
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .persona import DIMENSION_STYLE, LEVELS, PERSONAS, level_label


@dataclass
class FallbackContext:
    nickname: str
    message: str
    english_level: str | None = None
    english_score: int | None = None
    mbti_type: str | None = None
    persona_title: str | None = None
    learning_goal: str | None = None
    pain_points: list[str] = field(default_factory=list)
    weekly_hours: str | None = None
    strategy_tag: str | None = None


_INTENT_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("speaking", ("口语", "开口", "发音", "朗读", "读英语", "不敢说", "说英语", "对话", "交流", "面试", "演讲", "表达")),
    ("listening", ("听力", "听不懂", "语速", "听写", "听辨")),
    ("vocab", ("单词", "词汇", "背词", "记不住词", "词量", "生词")),
    ("writing", ("写作", "作文", "模板", "邮件", "改写", "写句", "翻译")),
    ("grammar", ("语法", "时态", "从句", "主谓", "冠词")),
    ("plan", ("计划", "坚持", "安排", "7天", "七天", "一周", "每天", "打卡", "拖延", "时间")),
    ("exam", ("六级", "四级", "雅思", "托福", "考研", "考试", "刷题", "真题", "分数", "过级")),
]

_SAMPLES: dict[str, list[tuple[str, str]]] = {
    "A2": [
        ("I practice English for ten minutes every day.", "我每天练十分钟英语。"),
        (
            "Can you say that again, please? I want to make sure I understand.",
            "你能再说一遍吗？我想确认自己理解了。",
        ),
    ],
    "B1": [
        (
            "I'm trying to speak more fluently, so I record myself every day.",
            "我在努力说得更流利，所以每天给自己录音。",
        ),
        (
            "What I find hardest is staying consistent, not learning new words.",
            "对我来说最难的是坚持，而不是学新词。",
        ),
    ],
    "B2": [
        (
            "What holds me back is the fear of sounding less competent than I actually am.",
            "阻碍我的是害怕自己听起来不如实际水平。",
        ),
        (
            "I'd rather build a small daily habit than rely on last-minute cramming.",
            "我更愿意建立每天的小习惯，而不是考前突击。",
        ),
    ],
    "C1": [
        (
            "Sustained, deliberate practice beats sporadic bursts of motivation.",
            "持续而刻意的练习胜过间歇性的热情。",
        ),
        (
            "I'm working on sounding more idiomatic without overpolishing every sentence.",
            "我在练习让表达更地道，同时不过度打磨每个句子。",
        ),
    ],
}

_STEPS: dict[str, list[str]] = {
    "speaking": [
        "先把目标从「说得好」降到「说完整」：每天用「观点 + 原因 + 例子」三句话回答一个小问题。",
        "做 8 分钟影子跟读：选 30 秒音频，先模仿语调，再替换关键词说出自己的版本。",
        "录音后只复盘一个点（停顿、时态或发音），一次改所有问题反而会更不敢开口。",
    ],
    "listening": [
        "按「盲听抓主旨 → 逐句精听 → 跟读复述」三段式，练一段 1 分钟的材料即可。",
        "把连读、弱读和数字时间点记进听辨错题本，第二天原速再听一遍。",
        "用 1.25 倍速复听已经听懂的材料，逐步扩大舒适区。",
    ],
    "vocab": [
        "把每日词量降到 15 个，优先选「{goal}」场景里真正会用到的高频词。",
        "用「词块 + 例句 + 画面」记，不要孤立背中文释义。",
        "当晚用 5 分钟拿 5 个新词讲一件小事，完成从输入到输出的闭环。",
    ],
    "writing": [
        "先写中文逻辑骨架（观点—理由—例子），再翻成英文，避免模板先行。",
        "每段只放一个中心句，用连接词把因果、转折和递进说清楚。",
        "交稿前做一次专项检查：时态、主谓一致、冠词各扫一遍。",
    ],
    "grammar": [
        "先锁定你最常犯的 2 个错误，别同时开太多战线。",
        "用「错句 → 改句 → 自造句」三步对比练习，理解规则在真实表达里怎么用。",
        "在当天写作或口语里刻意使用目标结构 3 次，才算真正掌握。",
    ],
    "plan": [
        "把「学好英语」拆成 3 个可验证的小结果，例如「能完成 1 分钟英文自我介绍」。",
        "每天固定 20 分钟输入 + 每周 2 次 15 分钟输出，写进日历而不是待办清单。",
        "设一个最低完成线（如 10 分钟），先保证连续性，再谈强度。",
    ],
    "exam": [
        "先做一套真题当「诊断式模考」，只统计错因：词汇、长难句、听辨、时间分配。",
        "按错因安排 20 分钟专项训练，每天只攻一个薄弱项，避免低效刷量。",
        "每两天用 3 句话复述一篇材料，把阅读/听力输入转成可输出的表达。",
    ],
    "default": [
        "先选定一个本周真实会用的场景：自我介绍、课堂发言、点餐或实习面试。",
        "准备 5 个可复用句块，大声练到不用想就能说。",
        "找低压力对象输出一次，记录卡壳点，再针对性回补。",
    ],
}

_MICRO_TASKS: dict[str, str] = {
    "speaking": "今天先花 3 分钟，用「观点 + 原因 + 例子」录一段 30 秒语音，只要求说完，不要求完美。",
    "listening": "今天找一段 1 分钟音频，先盲听一遍写下 2 个关键词，再精听核对。",
    "vocab": "今天挑 5 个高频词，各造一个和你生活有关的句子，并读出声。",
    "writing": "今天写 5 句话的小段落，只检查时态和主谓一致，然后改到全对。",
    "grammar": "今天造 3 个目标结构的句子，其中至少 1 句来自你的专业课内容。",
    "plan": "今天先写下本周唯一的学习成果，再倒推每天 20 分钟做什么。",
    "exam": "今天只做一篇真题阅读，重点记录错因，不追求分数。",
    "default": "今天用英文说出 3 件你正在做的事，再挑一句改得更自然。",
}


def detect_intent(message: str) -> str:
    text = (message or "").lower()
    for intent, keywords in _INTENT_KEYWORDS:
        if any(keyword in text for keyword in keywords):
            return intent
    if "不敢" in text:
        return "speaking"
    if "记不住" in text:
        return "vocab"
    return "default"


def _profile_line(ctx: FallbackContext) -> str:
    if not ctx.english_level or ctx.english_level not in LEVELS:
        return (
            "你还没有绑定测评结果，我先给一套通用方案；"
            "完成 8 道情景测评后，我可以按你的真实等级和人格重新校准。"
        )
    parts = [
        f"你目前是 {ctx.english_level}（{level_label(ctx.english_level)}"
        + (f"，综合 {ctx.english_score} 分" if ctx.english_score is not None else "")
        + "）"
    ]
    if ctx.mbti_type and ctx.mbti_type in PERSONAS:
        parts.append(f"{ctx.mbti_type} · {ctx.persona_title or ''}".strip(" ·"))
    if ctx.learning_goal:
        parts.append(f"目标是{ctx.learning_goal}")
    if ctx.pain_points:
        parts.append(f"最近最主要的卡点是「{ctx.pain_points[0]}」")
    return "，".join(parts) + "。"


def _style_line(ctx: FallbackContext) -> str:
    if not ctx.mbti_type:
        return "下面这套方案按「低压力、可执行、有即时反馈」来设计。"
    styles = [DIMENSION_STYLE[letter] for letter in ctx.mbti_type if letter in DIMENSION_STYLE]
    return "从你的学习风格看，" + "".join(styles)


def generate_fallback_reply(ctx: FallbackContext) -> str:
    intent = detect_intent(ctx.message)
    level = ctx.english_level if ctx.english_level in LEVELS else "B1"
    level_info = LEVELS.get(level, LEVELS["B1"])
    goal = ctx.learning_goal or "你的英语目标"

    steps = [
        step.format(goal=goal, level=level, pain=ctx.pain_points[0] if ctx.pain_points else "")
        for step in _STEPS.get(intent, _STEPS["default"])
    ]
    samples = _SAMPLES.get(level, _SAMPLES["B1"])

    lines: list[str] = []
    lines.append(f"{ctx.nickname}，我先按你的画像把这个问题拆开，而不是给一套通用模板。")
    lines.append("")
    lines.append(_profile_line(ctx))
    lines.append("")
    lines.append(_style_line(ctx))
    lines.append("")
    lines.append(f"所以在这个问题上，我建议你用「{level_info['scaffold']}」的节奏来练：")
    lines.append("")
    for index, step in enumerate(steps, start=1):
        lines.append(f"{index}. {step}")
    lines.append("")
    lines.append(f"给你两组 {level} 难度的可用句块（先读懂，再换成自己的内容）：")
    for english, chinese in samples:
        lines.append(f"- {english}")
        lines.append(f"  {chinese}")
    lines.append("")
    lines.append(_MICRO_TASKS.get(intent, _MICRO_TASKS["default"]))
    if ctx.strategy_tag:
        lines.append("")
        lines.append(
            f"之后我会继续按「{ctx.strategy_tag}」的方式陪你练；如果你愿意，"
            "也可以把今天写的句子发给我，我帮你做一次针对性修改。"
        )
    return "\n".join(lines)


def build_fallback_context(
    *,
    nickname: str,
    message: str,
    assessment=None,  # noqa: ANN001
    profile=None,  # noqa: ANN001
) -> FallbackContext:
    profile_data = {}
    if profile is not None:
        profile_data = {
            "learning_goal": profile.learning_goal,
            "pain_points": profile.pain_points or [],
            "weekly_hours": profile.weekly_hours,
        }
    mbti = assessment.mbti_type if assessment else None
    return FallbackContext(
        nickname=nickname,
        message=message,
        english_level=assessment.english_level if assessment else None,
        english_score=assessment.english_score if assessment else None,
        mbti_type=mbti,
        persona_title=assessment.persona_title if assessment else None,
        learning_goal=profile_data.get("learning_goal"),
        pain_points=profile_data.get("pain_points") or [],
        weekly_hours=profile_data.get("weekly_hours"),
        strategy_tag=PERSONAS[mbti]["tag"] if mbti in PERSONAS else None,
    )
