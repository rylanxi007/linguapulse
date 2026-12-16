"""MBTI 学习人格文案与英语等级建议。"""

from __future__ import annotations

from typing import TypedDict


class Persona(TypedDict):
    title: str
    summary: str
    strategy: str
    tag: str


PERSONAS: dict[str, Persona] = {
    "INFP": {
        "title": "共情型语境漫游者",
        "summary": "你对英文语境与情感表达有天然敏感度，擅长在故事和真实语料中吸收语言，但在高压输出场合容易怯场。",
        "strategy": "温和鼓励式纠错 + 故事化情景例句",
        "tag": "温和低压力引导",
    },
    "INFJ": {
        "title": "洞察型意义建构者",
        "summary": "你习惯先理解语言背后的意义与逻辑，表达有深度，但容易因为追求完美而迟迟不开口。",
        "strategy": "意义先行 + 低压写作转口语",
        "tag": "意义先行引导",
    },
    "INTJ": {
        "title": "战略型语言架构师",
        "summary": "你擅长搭建学习系统、拆解目标，进步依赖清晰的路线图，但可能忽略真实交流中的模糊与即兴。",
        "strategy": "结构化路线图 + 高频输出校准",
        "tag": "结构化路线图",
    },
    "INTP": {
        "title": "好奇型规则解构者",
        "summary": "你对语法规则和语言现象充满好奇，喜欢追问为什么，但容易停在分析层面、缺少稳定输出。",
        "strategy": "规则解析 + 小步输出闭环",
        "tag": "规则解析驱动",
    },
    "ISFJ": {
        "title": "稳妥型积累守护者",
        "summary": "你踏实细致，愿意重复和积累，对熟悉的材料掌握牢固，但面对陌生场景时容易紧张。",
        "strategy": "熟悉场景扩展 + 渐进式挑战",
        "tag": "渐进式安全感",
    },
    "ISFP": {
        "title": "审美型语感体验者",
        "summary": "你对语音、节奏和画面感敏锐，喜欢在体验中学习，但长期计划容易中断。",
        "strategy": "多感官输入 + 短周期任务",
        "tag": "多感官沉浸",
    },
    "ISTJ": {
        "title": "严谨型语法守门人",
        "summary": "你重视准确与规范，笔记和错题整理能力强，但可能因为怕犯错而放慢输出速度。",
        "strategy": "错题清单 + 限时输出训练",
        "tag": "规范与错题复盘",
    },
    "ISTP": {
        "title": "冷静型实战拆解者",
        "summary": "你偏好直接上手、在实践中解决问题，不喜欢冗长理论，但容易跳过基础导致表达不稳。",
        "strategy": "任务驱动 + 关键语法补丁",
        "tag": "实战任务驱动",
    },
    "ESTJ": {
        "title": "高效型目标推进者",
        "summary": "你目标感强、执行利落，适合用明确指标推进学习，但可能对缓慢的语感积累缺乏耐心。",
        "strategy": "量化目标 + 阶段复盘",
        "tag": "量化目标推进",
    },
    "ESFJ": {
        "title": "热情型口语协作者",
        "summary": "你在互动和鼓励中状态最好，愿意开口、乐于合作，但容易依赖他人反馈。",
        "strategy": "同伴共学 + 独立输出配额",
        "tag": "同伴共学激励",
    },
    "ENFJ": {
        "title": "共情型表达激励者",
        "summary": "你善于共情和带动气氛，表达有感染力，但有时为了照顾他人而忽略自己的薄弱项。",
        "strategy": "表达优势放大 + 薄弱项专项",
        "tag": "优势表达放大",
    },
    "ENTJ": {
        "title": "果断型学习操盘手",
        "summary": "你擅长设定高目标并快速行动，抗压能力强，但容易追求速度而牺牲准确度。",
        "strategy": "高压模拟 + 精度校准",
        "tag": "高目标强执行",
    },
    "ESTP": {
        "title": "敏捷型情景玩家",
        "summary": "你反应快、敢于试错，在真实情景中学习效率高，但缺少系统复盘时容易原地打转。",
        "strategy": "情景闯关 + 即时复盘",
        "tag": "情景闯关式",
    },
    "ESFP": {
        "title": "活力型语感表演者",
        "summary": "你富有表现力，喜欢轻松有趣的学习方式，在表演和互动中进步明显，但需要外部节奏带动。",
        "strategy": "趣味表演 + 节奏陪伴",
        "tag": "趣味表演驱动",
    },
    "ENFP": {
        "title": "灵感型话题探险家",
        "summary": "你点子多、好奇心强，能快速建立语言与兴趣的连接，但计划容易发散、难以坚持。",
        "strategy": "兴趣话题 + 轻量打卡",
        "tag": "兴趣话题发散",
    },
    "ENTP": {
        "title": "辩论型表达挑战者",
        "summary": "你喜欢挑战观点、享受思维碰撞，口语表达有张力，但可能忽视细节准确性。",
        "strategy": "观点辩论 + 精准度打磨",
        "tag": "观点辩论激发",
    },
}

LEVELS: dict[str, dict[str, str]] = {
    "A2": {
        "label": "基础起步",
        "scaffold": "A2→B1 高频短句脚手架",
        "advice": "先把高频生活场景的短句说顺，用图片、音频和重复建立语感",
    },
    "B1": {
        "label": "稳步进阶",
        "scaffold": "B1→B2 过渡词汇",
        "advice": "用低压力情景对话和兴趣阅读扩大表达储备，再逐步增加输出长度",
    },
    "B2": {
        "label": "自如表达",
        "scaffold": "B2→C1 复杂句升级",
        "advice": "增加真实语料输入与观点输出，训练复杂句和语域切换的准确度",
    },
    "C1": {
        "label": "高阶精进",
        "scaffold": "C1 学术表达打磨",
        "advice": "保持高质量输入，打磨学术写作与即兴表达的地道度",
    },
}

DIMENSION_TAGS: dict[str, str] = {
    "E": "互动反馈驱动",
    "I": "低压力独立准备",
    "N": "主题联想串联",
    "S": "结构化例句清单",
    "T": "规则与错因分析",
    "F": "鼓励式情感支持",
    "J": "打卡式计划推进",
    "P": "短任务灵活切换",
}

DIMENSION_STYLE: dict[str, str] = {
    "E": "你从互动中获得能量，找同伴对话、要即时反馈会让你进入状态。",
    "I": "你需要先独处准备，再小范围输出，别一上来就逼自己当众演讲。",
    "N": "你喜欢意义与联想，用主题、故事和画面串知识会比孤立背记更牢。",
    "S": "你需要具体清单和例句，把抽象建议落成可执行的步骤会更安心。",
    "T": "先搞清规则和错因，你会更有掌控感。",
    "F": "先照顾感受和兴趣，允许自己犯错，进步反而更稳。",
    "J": "给自己一个可打卡的计划，完成感会推着你往前走。",
    "P": "用短任务和多种材料切换，别把计划排得太满。",
}


def level_for_score(score: int) -> str:
    if score < 55:
        return "A2"
    if score < 75:
        return "B1"
    if score < 90:
        return "B2"
    return "C1"


def level_label(level: str | None) -> str:
    return LEVELS.get(level or "", {}).get("label", "待测评")


def build_persona(mbti: str, level: str) -> dict[str, str]:
    """生成诊断卡片的称号、摘要与 AI 策略提示。"""
    persona = PERSONAS.get(mbti, PERSONAS["INFP"])
    level_info = LEVELS.get(level, LEVELS["B1"])
    summary = (
        f"{persona['summary']}"
        f"当前处于{level_info['label']}阶段，建议{level_info['advice']}。"
    )
    strategy_hint = f"{persona['strategy']} + {level_info['scaffold']}"
    return {
        "persona_title": persona["title"],
        "persona_summary": summary,
        "ai_strategy_hint": strategy_hint,
        "strategy_tag": persona["tag"],
    }


def next_level(level: str) -> str:
    return {"A2": "B1", "B1": "B2", "B2": "C1", "C1": "C1"}.get(level, "B1")
