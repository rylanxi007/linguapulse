"""SQLAlchemy 2.0 ORM 模型：业务与系统配置表（纯真实数据）。"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base
from .utils import utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    nickname: Mapped[str] = mapped_column(String(64), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="user")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)

    profile: Mapped["UserProfile | None"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    assessments: Mapped[list["AssessmentResult"]] = relationship(
        back_populates="user", passive_deletes=True
    )
    chat_messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="user", passive_deletes=True
    )


class UserProfile(Base):
    """用户可选个人特征画像（兴趣爱好、自评英语水平、目标、痛点等）。"""

    __tablename__ = "user_profiles"

    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    grade: Mapped[str | None] = mapped_column(String(32), nullable=True)
    major_category: Mapped[str | None] = mapped_column(String(32), nullable=True)
    self_level: Mapped[str | None] = mapped_column(String(32), nullable=True)
    interests: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    learning_goal: Mapped[str | None] = mapped_column(String(32), nullable=True)
    target_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    pain_points: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    weekly_hours: Mapped[str | None] = mapped_column(String(32), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )

    user: Mapped[User] = relationship(back_populates="profile")


class AssessmentResult(Base):
    __tablename__ = "assessment_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    english_level: Mapped[str] = mapped_column(String(16), nullable=False)
    target_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    english_score: Mapped[int] = mapped_column(Integer, nullable=False)
    sub_scores: Mapped[dict] = mapped_column(JSON, nullable=False)
    mbti_type: Mapped[str] = mapped_column(String(8), nullable=False)
    mbti_dimensions: Mapped[dict] = mapped_column(JSON, nullable=False)
    persona_title: Mapped[str] = mapped_column(String(64), nullable=False)
    persona_summary: Mapped[str] = mapped_column(Text, nullable=False)
    ai_strategy_hint: Mapped[str | None] = mapped_column(Text, nullable=True)
    raw_answers: Mapped[list] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, index=True
    )

    user: Mapped[User | None] = relationship(back_populates="assessments")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    applied_profile: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, index=True
    )

    user: Mapped[User] = relationship(back_populates="chat_messages")


class SystemSetting(Base):
    """后台动态系统配置表（支持管理员在后台在线配置大模型参数并即时生效）。"""

    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )


class ExpressionMaterial(Base):
    """模块 3：表达素材库主表（课堂句式、过渡句、观点句型、同义替换）。"""

    __tablename__ = "expression_materials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en", index=True)
    topic: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    level: Mapped[str] = mapped_column(String(8), nullable=False, default="B1")
    content_en: Mapped[str] = mapped_column(Text, nullable=False)
    content_zh: Mapped[str] = mapped_column(Text, nullable=False)
    example_en: Mapped[str] = mapped_column(Text, nullable=False, default="")
    synonyms: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    usage_note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)


class UserMaterialBookmark(Base):
    """用户素材收藏与批量背诵进度表。"""

    __tablename__ = "user_material_bookmarks"
    __table_args__ = (UniqueConstraint("user_id", "material_id", name="uq_user_material"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    material_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("expression_materials.id", ondelete="CASCADE"), nullable=False, index=True
    )
    bookmarked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    mastery_status: Mapped[str] = mapped_column(String(16), nullable=False, default="new")
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, onupdate=utcnow
    )


class ImpromptuTopic(Base):
    """模块 4：计时即兴表达随机话题池。"""

    __tablename__ = "impromptu_topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en", index=True)
    title_zh: Mapped[str] = mapped_column(String(128), nullable=False)
    prompt_en: Mapped[str] = mapped_column(Text, nullable=False)
    scene_tag: Mapped[str] = mapped_column(String(32), nullable=False, default="校园日常")
    level: Mapped[str] = mapped_column(String(8), nullable=False, default="B1")
    keywords: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)


class ImpromptuRecord(Base):
    """模块 4：用户计时即兴表达真实练习记录（单次输出 + 一次性 AI 评价）。"""

    __tablename__ = "impromptu_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    topic_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("impromptu_topics.id", ondelete="SET NULL"), nullable=True
    )
    topic_title: Mapped[str] = mapped_column(String(128), nullable=False)
    topic_prompt_en: Mapped[str] = mapped_column(Text, nullable=False)
    time_limit_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    duration_sec: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    transcript: Mapped[str] = mapped_column(Text, nullable=False)
    word_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    wpm: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    overall_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    scores: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    summary: Mapped[str] = mapped_column(Text, nullable=False, default="")
    highlights: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    issues: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    upgraded_version: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, index=True
    )


class UserMistake(Base):
    """模块 5：个人错题 & 问题收藏本（自动归集即兴发音/句式问题 + 手动/伴学收藏）。"""

    __tablename__ = "user_mistakes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_type: Mapped[str] = mapped_column(String(24), nullable=False, default="impromptu")
    source_label: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    category: Mapped[str] = mapped_column(String(24), nullable=False, default="grammar")
    original_text: Mapped[str] = mapped_column(Text, nullable=False)
    corrected_text: Mapped[str] = mapped_column(Text, nullable=False)
    phonetic_tip: Mapped[str] = mapped_column(String(160), nullable=False, default="")
    explanation: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending", index=True)
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, index=True
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class OralDiagnosisRecord(Base):
    """口语录音自评诊断记录（对接腾讯云智聆口语评测 SOE，发音/停顿/流利度报告）。"""

    __tablename__ = "oral_diagnosis_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    passage_title: Mapped[str] = mapped_column(String(128), nullable=False)
    ref_text: Mapped[str] = mapped_column(Text, nullable=False)
    eval_mode: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    duration_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    suggested_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pron_accuracy: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pron_fluency: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pron_completion: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pause_score: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pause_analysis: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    words_detail: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    issue_summary: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    improvement_guide: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    soe_session_id: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=utcnow, index=True
    )
