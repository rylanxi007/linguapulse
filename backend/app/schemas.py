"""Pydantic 请求/响应校验模型。"""

from __future__ import annotations

import re

from pydantic import BaseModel, ConfigDict, Field, field_validator

_USERNAME_RE = re.compile(r"^[A-Za-z0-9_.@+\-]{3,64}$")


def _clean_tag_list(value: list[str] | None, label: str) -> list[str] | None:
    if value is None:
        return None
    cleaned: list[str] = []
    for item in value:
        text = (item or "").strip()
        if not text:
            continue
        if len(text) > 32:
            raise ValueError(f"单个{label}不能超过 32 个字符")
        if text not in cleaned:
            cleaned.append(text)
    if len(cleaned) > 12:
        raise ValueError(f"{label}最多 12 个")
    return cleaned


class ProfileIn(BaseModel):
    """用户可选个人特征（所有字段均可空/跳过）。"""

    model_config = ConfigDict(extra="ignore")

    grade: str | None = Field(default=None, max_length=32)
    major_category: str | None = Field(default=None, max_length=32)
    self_level: str | None = Field(default=None, max_length=32)
    target_language: str | None = Field(default=None, max_length=16)
    interests: list[str] | None = None
    learning_goal: str | None = Field(default=None, max_length=32)
    pain_points: list[str] | None = None
    weekly_hours: str | None = Field(default=None, max_length=32)

    @field_validator("interests")
    @classmethod
    def _check_interests(cls, value: list[str] | None) -> list[str] | None:
        return _clean_tag_list(value, "兴趣标签")

    @field_validator("pain_points")
    @classmethod
    def _check_pain_points(cls, value: list[str] | None) -> list[str] | None:
        return _clean_tag_list(value, "痛点标签")


class RegisterIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = Field(..., min_length=3, max_length=64)
    password: str = Field(..., min_length=6, max_length=128)
    nickname: str | None = Field(default=None, max_length=64)
    assessment_id: str | None = Field(default=None, max_length=36)
    profile: ProfileIn | None = None

    @field_validator("username")
    @classmethod
    def _check_username(cls, value: str) -> str:
        value = value.strip()
        if not _USERNAME_RE.match(value):
            raise ValueError("用户名需为 3-64 位字母、数字或 _ . @ + - 组合")
        return value

    @field_validator("password")
    @classmethod
    def _check_password(cls, value: str) -> str:
        if len(value) < 6:
            raise ValueError("密码至少需要 6 位")
        return value

    @field_validator("nickname")
    @classmethod
    def _clean_nickname(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class LoginIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)
    assessment_id: str | None = Field(default=None, max_length=36)


class ProfileUpdateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    nickname: str | None = Field(default=None, max_length=64)
    profile: ProfileIn | None = None

    @field_validator("nickname")
    @classmethod
    def _clean_nickname(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("昵称不能为空")
        return value


class AnswerIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    question_id: str = Field(..., min_length=1, max_length=16)
    selected_key: str = Field(..., min_length=1, max_length=8)


class AssessmentSubmitIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    target_language: str = Field(default="en", max_length=16)
    answers: list[AnswerIn] = Field(..., min_length=1, max_length=50)


class ChatIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    message: str = Field(..., min_length=1, max_length=2000)

    @field_validator("message")
    @classmethod
    def _clean_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("提问内容不能为空")
        return value


class LLMConfigUpdateIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    base_url: str | None = Field(default=None, max_length=256)
    api_key: str | None = Field(default=None, max_length=512)
    clear_api_key: bool = False
    model: str | None = Field(default=None, max_length=128)
    temperature: float | None = Field(default=None, ge=0.0, le=1.5)
    max_tokens: int | None = Field(default=None, ge=128, le=4096)
    history_messages: int | None = Field(default=None, ge=0, le=30)
    timeout: float | None = Field(default=None, ge=5.0, le=120.0)
    system_prompt_extra: str | None = Field(default=None, max_length=2000)


class AdminResetPasswordIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    new_password: str = Field(..., min_length=6, max_length=128)
