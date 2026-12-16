# 语脉（LinguaPulse）后端服务

「语脉」多语种外语学习人格测评与 AI 个性化伴学后端服务，采用 **Python 3.11+ / FastAPI / SQLAlchemy 2.0 / SQLite / PyJWT** 实现。

所有业务接口统一挂载在 `/api` 前缀下，返回统一信封结构：

```json
{ "code": 0, "message": "ok", "data": {} }
```

---

## 目录结构

```text
backend/
├── app/
│   ├── main.py                  # FastAPI 入口、CORS、路由挂载、启动初始化
│   ├── config.py                # .env 环境变量加载
│   ├── database.py              # SQLAlchemy 引擎/会话与幂等表结构迁移
│   ├── models.py                # ORM 数据模型
│   ├── schemas.py               # Pydantic 请求校验模型
│   ├── security.py              # PBKDF2-HMAC-SHA256 密码哈希 + HS256 JWT
│   ├── deps.py                  # 登录态 / 可选登录 / 管理员依赖
│   ├── errors.py                # 统一错误信封与错误码
│   ├── responses.py             # 统一成功信封
│   ├── seed.py                  # 首次启动自动创建管理员与初始素材/即兴话题
│   ├── data/questions.py        # 16 题多语种情景测评题库（英/日/西本地化）
│   ├── routers/                 # health / assessment / auth / user / ai / impromptu / materials / oral_diagnosis / tts / admin
│   └── services/                # LLM 流式调用、AI 测评、全站学习足迹上下文、腾讯云 SOE-N 客户端等
├── scripts/
│   └── smoke_test.py            # 端到端接口自测脚本
├── requirements.txt
├── .env.example
└── run.sh
```

---

## 快速启动

```bash
cd backend
cp .env.example .env             # 请修改 JWT_SECRET、ADMIN_PASSWORD 及密钥配置
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- 健康检查：`http://127.0.0.1:8000/api/health`
- Swagger 文档：`http://127.0.0.1:8000/docs`

---

## 环境变量说明（`.env`）

| 变量 | 说明 |
| :--- | :--- |
| `DATABASE_URL` | 数据库连接串，默认 `sqlite:///./data/app.db` |
| `JWT_SECRET` | JWT 签名密钥，生产环境务必替换为 32 位以上随机长串 |
| `ACCESS_TOKEN_EXPIRE_DAYS` | Token 有效期（天），默认 `7` |
| `CORS_ORIGINS` | 允许的跨域来源（逗号分隔） |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | 首次启动初始化的管理员账号密码 |
| `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` | OpenAI 兼容协议大模型配置（亦可在 `/admin` 后台热更新） |
| `LLM_MAX_TOKENS` | 单次最大生成 Token 数，默认 `2048` |
| `TENCENT_SECRET_ID` / `TENCENT_SECRET_KEY` | 腾讯云智聆口语评测（新版 SOE-N）密钥（亦可在 `/admin` 后台热更新） |
| `TENCENT_SOE_APP_ID` | 可选，留空时自动通过 CAM `GetUserAppId` 获取 |

---

## 核心 API 分组

- **基础与测评**：`/api/health`、`/api/assessment/questions`、`/api/assessment/submit`、`/api/assessment/{id}`
- **账号与画像**：`/api/auth/register`、`/api/auth/login`、`/api/user/profile`
- **AI 伴学**：`/api/ai/chat`、`/api/ai/chat/stream`（SSE 流式）、`/api/ai/history`
- **口语与即兴**：`/api/oral/passages`、`/api/oral/diagnose`、`/api/oral/history`、`/api/impromptu/topic`、`/api/impromptu/transcribe`、`/api/impromptu/submit`、`/api/impromptu/history`
- **表达素材与语音**：`/api/materials`、`/api/materials/bookmark`、`/api/materials/flashcards`、`/api/tts/speak`
- **管理后台（admin 权限）**：`/api/admin/stats`、`/api/admin/users`、`/api/admin/export`、`/api/admin/assessments`、`/api/admin/content`、`/api/admin/settings`

---

## 端到端自测

启动服务后另开终端执行：

```bash
cd backend
source .venv/bin/activate
python3 scripts/smoke_test.py
```
