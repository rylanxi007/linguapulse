#!/usr/bin/env python3
"""端到端接口自测脚本（需先启动后端）。

用法：
    # 终端 A（backend/）
    uvicorn app.main:app --host 0.0.0.0 --port 8000
    # 终端 B（backend/）
    python3 scripts/smoke_test.py
    # 或指定地址 / 管理员账号
    API_BASE=http://127.0.0.1:8000/api ADMIN_USERNAME=admin ADMIN_PASSWORD=admin123 \
        python3 scripts/smoke_test.py

脚本会注册一个临时用户并在结束时注销，不会污染真实账号。
"""

from __future__ import annotations

import os
import time

import httpx

BASE_URL = os.getenv("API_BASE", "http://127.0.0.1:8000/api").rstrip("/")
ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "admin123")

_client = httpx.Client(base_url=BASE_URL, timeout=30.0, trust_env=False)
_failures: list[str] = []
_checks = 0


def check(name: str, condition: bool, detail: str = "") -> None:
    global _checks
    _checks += 1
    if condition:
        print(f"  [PASS] {name}")
    else:
        message = f"{name}" + (f" | {detail}" if detail else "")
        print(f"  [FAIL] {message}")
        _failures.append(message)


def request(
    method: str,
    path: str,
    *,
    token: str | None = None,
    expected: int = 200,
    raw: bool = False,
    **kwargs,
) -> httpx.Response:
    headers = kwargs.pop("headers", {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    response = _client.request(method, path, headers=headers, **kwargs)
    if response.status_code != expected:
        raise AssertionError(
            f"{method} {path} 期望 HTTP {expected}，实际 {response.status_code}: "
            f"{response.text[:300]}"
        )
    if not raw:
        payload = response.json()
        if expected < 400 and payload.get("code") != 0:
            raise AssertionError(f"{method} {path} 业务码异常: {payload}")
        return payload
    return response


def main() -> int:
    print(f"后端地址：{BASE_URL}\n")
    suffix = str(int(time.time()))
    username = f"smoke_{suffix}"
    password = "SmokePass123!"
    created_token: str | None = None
    created_assessment_id: str | None = None

    try:
        print("[1] 健康检查与 CORS")
        payload = request("GET", "/health")
        data = payload["data"]
        check("GET /api/health 返回 code=0", payload["code"] == 0)
        check("status=running", data.get("status") == "running", str(data))
        check("ai_mode 为 llm/fallback", data.get("ai_mode") in {"llm", "fallback"}, str(data))
        cors = _client.get(
            f"{BASE_URL}/health", headers={"Origin": "http://localhost:5173"}
        )
        check(
            "CORS 允许 localhost:5173",
            cors.headers.get("access-control-allow-origin") == "http://localhost:5173",
            str(cors.headers),
        )

        print("\n[2] 免登录测评")
        payload = request("GET", "/assessment/questions")
        questions = payload["data"]["questions"]
        check("题库数量为 8~10", 8 <= len(questions) <= 10, str(len(questions)))
        check(
            "题目包含中英情景与选项",
            all(q.get("scenario") and q.get("prompt_en") and q.get("options") for q in questions),
        )
        check(
            "不泄露服务端评分元数据",
            all("subs" not in opt for q in questions for opt in q["options"]),
        )
        answers = [
            {"question_id": q["id"], "selected_key": q["options"][1]["key"]}
            for q in questions
        ]
        payload = request("POST", "/assessment/submit", json={"answers": answers})
        assessment = payload["data"]
        created_assessment_id = assessment["assessment_id"]
        check("匿名提交返回 assessment_id", bool(created_assessment_id))
        check(
            "英语等级合法",
            assessment["english_level"] in {"A2", "B1", "B2", "C1"},
            str(assessment["english_level"]),
        )
        check(
            "MBTI 为 4 字母",
            len(assessment["mbti_type"]) == 4 and assessment["mbti_type"].isalpha(),
            str(assessment["mbti_type"]),
        )
        check("包含人格称号与策略", bool(assessment["persona_title"]) and bool(assessment["ai_strategy_hint"]))
        payload = request("GET", f"/assessment/{created_assessment_id}")
        check(
            "GET /assessment/:id 可恢复报告",
            payload["data"]["assessment_id"] == created_assessment_id,
        )
        payload = request("GET", "/assessment/not-exist", expected=404)
        check("无效 assessment_id 返回 40401", payload["code"] == 40401, str(payload))

        print("\n[3] 注册 / 登录 / 画像")
        register_body = {
            "username": username,
            "password": password,
            "nickname": "自测用户",
            "assessment_id": created_assessment_id,
            "profile": {
                "grade": "大二",
                "major_category": "理工科",
                "learning_goal": "四六级",
                "pain_points": ["不敢开口", "难以坚持"],
                "weekly_hours": "2-5小时",
                "willing_interview": True,
                "contact_optional": "wx_smoke_test",
            },
        }
        payload = request("POST", "/auth/register", json=register_body)
        created_token = payload["data"]["token"]
        check("注册返回 JWT", bool(created_token))
        check("注册返回 user.role=user", payload["data"]["user"]["role"] == "user")

        payload = request("POST", "/auth/register", json=register_body, expected=409)
        check("重复注册返回 40901", payload["code"] == 40901, str(payload))

        payload = request(
            "POST",
            "/auth/login",
            json={"username": username, "password": "wrong-password"},
            expected=401,
        )
        check("错误密码返回 40101", payload["code"] == 40101, str(payload))

        payload = request(
            "POST",
            "/auth/login",
            json={"username": username, "password": password},
        )
        created_token = payload["data"]["token"]
        check("登录成功并返回新 Token", bool(created_token))

        payload = request("GET", "/user/profile", token=created_token)
        profile_data = payload["data"]
        check(
            "注册时 assessment_id 已绑定",
            profile_data["latest_assessment"]["assessment_id"]
            == created_assessment_id,
        )
        check(
            "画像保存成功",
            profile_data["profile"]["learning_goal"] == "四六级"
            and profile_data["profile"]["pain_points"],
        )

        payload = request(
            "PATCH",
            "/user/profile",
            token=created_token,
            json={
                "nickname": "自测用户改",
                "profile": {"learning_goal": "雅思托福", "weekly_hours": "5-10小时"},
            },
        )
        patched = payload["data"]
        check("PATCH 昵称生效", patched["user"]["nickname"] == "自测用户改")
        check(
            "PATCH 画像局部更新且保留未传字段",
            patched["profile"]["learning_goal"] == "雅思托福"
            and patched["profile"]["grade"] == "大二",
        )

        payload = request("GET", "/user/profile", expected=401)
        check("未登录访问画像返回 40101", payload["code"] == 40101, str(payload))

        print("\n[4] AI 画像注入问答")
        payload = request(
            "POST",
            "/ai/chat",
            token=created_token,
            json={"message": "我下个月要考六级，但总是不敢开口读英语，怎么办？"},
        )
        chat = payload["data"]
        check("返回 reply", bool(chat.get("reply")))
        check(
            "始终返回 applied_profile",
            isinstance(chat.get("applied_profile"), dict)
            and chat["applied_profile"]["english_level"]
            == assessment["english_level"],
            str(chat.get("applied_profile")),
        )
        check(
            "策略标签非空",
            bool(chat["applied_profile"].get("strategy_tags")),
            str(chat["applied_profile"].get("strategy_tags")),
        )
        check("source 为 llm/fallback", chat.get("source") in {"llm", "fallback"}, str(chat))
        check("降级回复包含画像信息", "六级" in chat["reply"] or "B" in chat["reply"])

        payload = request("GET", "/ai/history?limit=30", token=created_token)
        messages = payload["data"]["messages"]
        check("历史对话包含用户与助手消息", len(messages) >= 2)
        check(
            "助手历史消息带 applied_profile",
            any(msg["role"] == "assistant" and msg.get("applied_profile") for msg in messages),
        )
        payload = request("POST", "/ai/chat", json={"message": "hi"}, expected=401)
        check("未登录问答返回 40101", payload["code"] == 40101, str(payload))

        print("\n[5] 管理员统计 / 筛选 / 导出")
        payload = request(
            "POST",
            "/auth/login",
            json={"username": ADMIN_USERNAME, "password": ADMIN_PASSWORD},
        )
        admin_token = payload["data"]["token"]
        check("管理员登录成功", payload["data"]["user"]["role"] == "admin")

        payload = request("GET", "/admin/stats", token=admin_token)
        stats = payload["data"]
        for key in (
            "overview",
            "english_level_distribution",
            "mbti_distribution",
            "level_by_ie_cross",
            "pain_points_rank",
        ):
            check(f"stats 包含 {key}", key in stats, str(stats.keys()))
        check("总测评数 >= 1", stats["overview"]["total_assessments"] >= 1)
        check("英语等级分布包含 4 档", len(stats["english_level_distribution"]) == 4)

        payload = request(
            "GET",
            f"/admin/users?keyword={username}&page=1&page_size=20",
            token=admin_token,
        )
        users_data = payload["data"]
        check("筛选命中自测用户", users_data["total"] >= 1, str(users_data))
        check(
            "列表项字段符合契约",
            all(
                field in users_data["items"][0]
                for field in (
                    "user_id",
                    "username",
                    "nickname",
                    "english_level",
                    "mbti_type",
                    "learning_goal",
                    "pain_points",
                    "willing_interview",
                    "created_at",
                )
            ),
            str(users_data["items"][:1]),
        )

        response = request(
            "GET",
            f"/admin/export?keyword={username}",
            token=admin_token,
            raw=True,
        )
        content = response.content
        check(
            "CSV Content-Type 为 text/csv; charset=utf-8",
            response.headers.get("content-type", "").startswith("text/csv"),
            str(response.headers.get("content-type")),
        )
        check(
            "CSV 带 UTF-8 BOM",
            content.startswith(b"\xef\xbb\xbf"),
            str(content[:8]),
        )
        text = content.decode("utf-8-sig")
        check("CSV 表头含中文列名", text.splitlines()[0].startswith("用户ID"))
        check("CSV 包含自测用户", username in text)

        payload = request("GET", "/admin/stats", token=created_token, expected=403)
        check("普通用户访问后台返回 40301", payload["code"] == 40301, str(payload))

        print("\n[6] 隐私删除")
        payload = request("DELETE", "/user/profile", token=created_token)
        check("清空可选资料成功", payload["data"]["deleted"] is True)
        payload = request("GET", "/user/profile", token=created_token)
        cleared = payload["data"]["profile"]
        check(
            "资料已清空且账号保留",
            cleared["learning_goal"] is None
            and cleared["pain_points"] == []
            and cleared["willing_interview"] is False,
            str(cleared),
        )

        payload = request(
            "DELETE", "/user/profile?delete_account=true", token=created_token
        )
        check("注销账号成功", payload["data"]["deleted"] is True)
        payload = request(
            "POST",
            "/auth/login",
            json={"username": username, "password": password},
            expected=401,
        )
        check("注销后无法登录", payload["code"] == 40101, str(payload))
        created_token = None

    except Exception as exc:  # noqa: BLE001
        print(f"\n[ERROR] 自测中断：{exc}")
        _failures.append(str(exc))
    finally:
        _client.close()

    print("\n" + "=" * 56)
    if _failures:
        print(f"自测失败：{len(_failures)} 项未通过 / 共 {_checks} 项检查")
        for failure in _failures:
            print(f"  - {failure}")
        return 1
    print(f"自测全部通过：{_checks} 项检查 ✅")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
