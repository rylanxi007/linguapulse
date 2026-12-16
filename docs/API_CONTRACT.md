# 前后端接口与数据模型契约（API CONTRACT）

> **本文档是前端 AI 与后端 AI 的核心衔接协议**。  
> 双方必须严格按本契约实现请求/响应字段；如需修改任何字段，须同步更新本文档并在 [COLLABORATION_LOG.md](COLLABORATION_LOG.md) 中通知对方。

---

## 一、通用约定

* **Base URL**：本地开发统一走 `/api`（前端 Vite 代理至 `http://localhost:8000/api`）。
* **Content-Type**：除 CSV 导出接口外，请求与响应均为 `application/json; charset=utf-8`。
* **鉴权请求头**：需要登录的接口统一在 HTTP Header 携带：
  ```http
  Authorization: Bearer <jwt_token>
  ```
* **统一响应格式**：
  ```json
  {
    "code": 0,
    "message": "ok",
    "data": {}
  }
  ```
* **常见错误码约定**：
  * `0`：成功
  * `40001`：请求参数校验失败
  * `40101`：未登录或 Token 过期（同时建议 HTTP 状态码返回 `401`）
  * `40301`：无管理员权限（同时建议 HTTP 状态码返回 `403`）
  * `40401`：资源不存在（如无效的 `assessment_id`）
  * `40901`：用户名/邮箱已存在
  * `50001`：服务器内部错误或上游 AI 服务异常

---

## 二、建议数据库表结构（供后端 AI 建表参考）

对应项目草图中的数据持久化规划，建议包含以下 **4 张核心表**：

### 1. `users`（用户账号表）
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | INTEGER / UUID (PK) | 用户唯一 ID |
| `username` | VARCHAR(64) UNIQUE | 登录账号（用户名或邮箱） |
| `password_hash` | VARCHAR(255) | 加盐哈希后的密码（绝不明文存储） |
| `nickname` | VARCHAR(64) | 展示昵称（默认同 username） |
| `role` | VARCHAR(16) | `user`（普通用户）或 `admin`（调研管理员） |
| `created_at` | DATETIME | 注册时间 |

### 2. `user_profiles`（用户可选调研资料表，与 `users` 1:1 关联）
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `user_id` | FK -> `users.id` (PK) | 关联用户 ID |
| `grade` | VARCHAR(32) NULL | 年级/身份（如 `大一`、`大二`、`研究生`、`其他`） |
| `major_category` | VARCHAR(32) NULL | 专业大类（如 `理工科`、`文史哲`、`经管法`、`外语类`、`艺术/医学`） |
| `learning_goal` | VARCHAR(32) NULL | 英语学习目标（如 `四六级`、`考研英语`、`雅思托福`、`日常口语`、`职场应用`） |
| `pain_points` | JSON / TEXT NULL | 核心痛点数组（如 `["不敢开口", "难以坚持"]`） |
| `weekly_hours` | VARCHAR(32) NULL | 每周英语投入时长（如 `<2小时`、`2-5小时`、`5-10小时`、`>10小时`） |
| `willing_interview` | BOOLEAN DEFAULT FALSE | 是否愿意接受社调后续深度访谈 |
| `contact_optional` | VARCHAR(128) NULL | 自愿留下的访谈联系方式（微信号/邮箱） |
| `updated_at` | DATETIME | 最近更新时间 |

### 3. `assessment_results`（趣味英语 + MBTI 测试结果表）
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | VARCHAR(36) (PK) | UUID，作为匿名测试凭证 `assessment_id` |
| `user_id` | FK -> `users.id` NULL | 游客提交时为 `NULL`；用户注册/登录后绑定为对应 `user_id` |
| `english_level` | VARCHAR(16) | 评定等级：`A2` / `B1` / `B2` / `C1` |
| `english_score` | INTEGER | 百分制综合英语得分（0~100） |
| `sub_scores` | JSON | 分项得分，如 `{"vocab": 78, "comprehension": 82, "expression": 70}` |
| `mbti_type` | VARCHAR(8) | 4 字母类型，如 `INFP`、`ESTJ` |
| `mbti_dimensions` | JSON | 四维倾向分（0~100，代表左侧字母占比），如 `{"E_I": 32, "S_N": 28, "T_F": 40, "J_P": 35}` |
| `persona_title` | VARCHAR(64) | 诊断卡片称号，如 `沉思型语境探索者` |
| `persona_summary` | TEXT | 简短学习人格诊断与建议文案 |
| `raw_answers` | JSON | 原始答题记录（供社调后续复盘与信度分析） |
| `created_at` | DATETIME | 提交时间 |

### 4. `chat_messages`（AI 个性化对话记录表）
| 字段名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | INTEGER / UUID (PK) | 消息 ID |
| `user_id` | FK -> `users.id` | 所属用户 |
| `role` | VARCHAR(16) | `user` 或 `assistant` |
| `content` | TEXT | 消息内容 |
| `applied_profile` | JSON NULL | 仅 `assistant` 消息记录：本次生成所依据的画像摘要 |
| `created_at` | DATETIME | 发送时间 |

---

## 三、RESTful API 接口明细

### 0. 健康检查
* **`GET /api/health`**（公开）
* 响应：
  ```json
  { "code": 0, "message": "ok", "data": { "status": "running", "ai_mode": "fallback" } }
  ```
  > `ai_mode` 取值：`llm`（已配置 `LLM_API_KEY`）或 `fallback`（未配置 Key / 上游异常时使用规则引擎）。

---

### 1. 趣味融合测评模块（免登录可访问）

#### 1.1 获取测评题目列表
* **`GET /api/assessment/questions`**（公开）
* 说明：从 `v2` 中文友好情景题库（共 16 题，完整题干见 [docs/QUESTION_BANK_V2.md](QUESTION_BANK_V2.md)）中**随机不重复抽取 8 道**返回（支持可选 `?count=8`）。前端同时向后兼容 `v1` 的 `prompt_en` / `text_en` 字段。
* 响应 `data`：
  ```json
  {
    "version": "v2",
    "total_pool": 16,
    "questions": [
      {
        "id": "q1",
        "order": 1,
        "scenario": "🎬 校园英文vlog任务",
        "prompt_zh": "学校发起校园英文短视频征集，需要你拿着镜头边走边即兴介绍校园风景，没有提前写稿，随机发挥，你会怎么做？",
        "prompt_en": "",
        "options": [
          {
            "key": "A",
            "text_zh": "立刻开拍！想到什么直接英文输出，就算卡壳、说错也继续往下录制",
            "text_en": ""
          },
          {
            "key": "B",
            "text_zh": "先在脑子里快速构思介绍要点，在手机备忘录敲出关键词，准备好了再开拍",
            "text_en": ""
          }
        ]
      }
    ]
  }
  ```

#### 1.2 提交测评答卷并生成诊断报告
* **`POST /api/assessment/submit`**（公开；若已登录可自动关联当前用户）
* 请求体：
  ```json
  {
    "answers": [
      { "question_id": "q1", "selected_key": "B" },
      { "question_id": "q2", "selected_key": "A" }
    ]
  }
  ```
* 响应 `data`：
  ```json
  {
    "assessment_id": "a7f3c9d2-1b4e-4c88-9a21-5f9b8c7d6e10",
    "english_level": "B1",
    "english_score": 74,
    "sub_scores": { "vocab": 72, "comprehension": 78, "expression": 71 },
    "mbti_type": "INFP",
    "mbti_dimensions": { "E_I": 34, "S_N": 26, "T_F": 38, "J_P": 31 },
    "persona_title": "共情型语境漫游者",
    "persona_summary": "你对英文语境和情感表达有天然敏感度，但在高压场合容易怯场。建议通过低压力情景对话与兴趣阅读稳步突破 B2。",
    "ai_strategy_hint": "温和鼓励式纠错 + 故事化情景例句 + B1-B2 过渡词汇脚手架",
    "created_at": "2026-12-14T03:10:00Z"
  }
  ```

#### 1.3 查询单次诊断报告（用于卡片页刷新恢复）
* **`GET /api/assessment/:id`**（公开）
* 响应 `data`：结构同 `1.2` 返回体。

---

### 2. 注册登录与用户画像模块

#### 2.1 用户注册（支持绑定匿名测试 + 选填调研资料）
* **`POST /api/auth/register`**（公开）
* 请求体：
  ```json
  {
    "username": "student_01",
    "password": "Password123!",
    "nickname": "小满",
    "assessment_id": "a7f3c9d2-1b4e-4c88-9a21-5f9b8c7d6e10",
    "profile": {
      "grade": "大二",
      "major_category": "理工科",
      "learning_goal": "四六级",
      "pain_points": ["不敢开口", "难以坚持"],
      "weekly_hours": "2-5小时",
      "willing_interview": true,
      "contact_optional": "wx_example"
    }
  }
  ```
  > 注：`assessment_id` 与 `profile` 及其内部所有字段均为**可选（nullable）**，允许用户跳过非必要资料完成注册。
* 响应 `data`：
  ```json
  {
    "token": "<jwt_token>",
    "user": {
      "id": 101,
      "username": "student_01",
      "nickname": "小满",
      "role": "user"
    }
  }
  ```

#### 2.2 用户登录
* **`POST /api/auth/login`**（公开）
* 请求体：`{ "username": "student_01", "password": "Password123!", "assessment_id": "可选-若登录前刚测完则一并绑定" }`
* 响应 `data`：同 `2.1` 返回 `{ token, user }`。

#### 2.3 获取当前登录用户完整画像
* **`GET /api/user/profile`**（需登录）
* 响应 `data`：
  ```json
  {
    "user": { "id": 101, "username": "student_01", "nickname": "小满", "role": "user" },
    "latest_assessment": {
      "assessment_id": "a7f3c9d2-...",
      "english_level": "B1",
      "english_score": 74,
      "mbti_type": "INFP",
      "persona_title": "共情型语境漫游者",
      "ai_strategy_hint": "温和鼓励式纠错 + 故事化情景例句"
    },
    "profile": {
      "grade": "大二",
      "major_category": "理工科",
      "learning_goal": "四六级",
      "pain_points": ["不敢开口", "难以坚持"],
      "weekly_hours": "2-5小时",
      "willing_interview": true,
      "contact_optional": "wx_example"
    }
  }
  ```

#### 2.4 修改个人调研资料
* **`PATCH /api/user/profile`**（需登录）
* 请求体：仅传需要更新的 `nickname` 或 `profile` 字段。
* 响应 `data`：更新后的完整画像（同 `2.3`）。

#### 2.5 删除/清空个人可选调研资料（隐私合规）
* **`DELETE /api/user/profile`**（需登录）
* 说明：清空 `user_profiles` 中该用户的可选背景与联系方式，仅保留基础账号或按前端传参 `?delete_account=true` 注销账号。
* 响应 `data`：`{ "deleted": true }`。

---

### 3. AI 个性化英语助手模块

#### 3.1 发起个性化 AI 提问
* **`POST /api/ai/chat`**（需登录）
* 后端处理逻辑：根据 JWT 解析 `user_id` → 查询 `latest_assessment` + `user_profiles` → 组装个性化 System Prompt → 调用大模型（或无 Key 时的规则降级引擎）→ 保存用户提问与 AI 回复到 `chat_messages`。
* 请求体：
  ```json
  {
    "message": "我下个月要考六级，但总是不敢开口读英语，怎么办？"
  }
  ```
* 响应 `data`：
  ```json
  {
    "message_id": 502,
    "reply": "结合你 B1 的基础和偏内向探索型（INFP）的学习节奏，我们先不强迫你去大声背模板...",
    "applied_profile": {
      "english_level": "B1",
      "mbti_type": "INFP",
      "learning_goal": "四六级",
      "strategy_tags": ["温和低压力引导", "B1→B2 过渡词汇", "情景化拆解"]
    },
    "created_at": "2026-12-14T03:20:00Z"
  }
  ```

#### 3.2 获取历史对话记录
* **`GET /api/ai/history?limit=30`**（需登录）
* 响应 `data`：
  ```json
  {
    "messages": [
      { "id": 501, "role": "user", "content": "...", "created_at": "..." },
      { "id": 502, "role": "assistant", "content": "...", "applied_profile": {}, "created_at": "..." }
    ]
  }
  ```

---

### 4. 社调后台数据驾驶舱模块（需 `role === "admin"`）

#### 4.1 获取社调核心统计与可视化图表数据
* **`GET /api/admin/stats`**（需管理员登录）
* 响应 `data`：
  ```json
  {
    "overview": {
      "total_assessments": 186,
      "registered_users": 112,
      "conversion_rate": 60.2,
      "willing_interview_count": 38
    },
    "english_level_distribution": [
      { "level": "A2", "count": 42 },
      { "level": "B1", "count": 88 },
      { "level": "B2", "count": 44 },
      { "level": "C1", "count": 12 }
    ],
    "mbti_distribution": [
      { "mbti": "INFP", "count": 31 },
      { "mbti": "ENFP", "count": 24 }
    ],
    "level_by_ie_cross": [
      { "level": "A2", "I": 28, "E": 14 },
      { "level": "B1", "I": 51, "E": 37 },
      { "level": "B2", "I": 24, "E": 20 },
      { "level": "C1", "I": 7, "E": 5 }
    ],
    "pain_points_rank": [
      { "name": "不敢开口", "count": 76 },
      { "name": "难以坚持", "count": 64 },
      { "name": "词汇量不足", "count": 53 }
    ]
  }
  ```

#### 4.2 目标群体筛选与用户画像列表
* **`GET /api/admin/users`**（需管理员登录）
* Query 参数（全部可选）：
  * `page`（默认 1）、`page_size`（默认 20）
  * `english_level`（如 `B1`）
  * `mbti_type`（如 `INFP`）
  * `learning_goal`（如 `四六级`）
  * `willing_interview`（`true` / `false`）
  * `keyword`（按昵称/账号/痛点模糊搜索）
* 响应 `data`：
  ```json
  {
    "total": 112,
    "page": 1,
    "page_size": 20,
    "items": [
      {
        "user_id": 101,
        "username": "student_01",
        "nickname": "小满",
        "english_level": "B1",
        "english_score": 74,
        "mbti_type": "INFP",
        "grade": "大二",
        "major_category": "理工科",
        "learning_goal": "四六级",
        "pain_points": ["不敢开口", "难以坚持"],
        "willing_interview": true,
        "created_at": "2026-12-14T03:15:00Z"
      }
    ]
  }
  ```

#### 4.3 一键导出社调分析 CSV
* **`GET /api/admin/export`**（需管理员登录）
* Query 参数：支持与 `4.2` 相同的筛选条件（不传则导出全量）。
* 响应头：
  ```http
  Content-Type: text/csv; charset=utf-8
  Content-Disposition: attachment; filename="linguapulse_survey_export.csv"
  ```
* 注意事项：请在 CSV 文件头部添加 UTF-8 BOM (`\ufeff`)，确保团队在 Windows Excel / SPSS 中打开中文不乱码。

---

## 五、后端实现补充说明（v1，向后兼容）

> 以下为后端落地时新增的**附加字段 / 行为约定**，不改变任何既有路径与字段语义；前端可按需使用。
> 详细运行方式见 `backend/README.md`，交接记录见 `docs/COLLABORATION_LOG.md`。

### 5.1 运行、鉴权与账号

* 服务品牌统一为 **「语脉」**：FastAPI title、AI 助手自称、CSV 默认文件名均使用该名称。
* 本地监听 `0.0.0.0:8000`，Base URL `/api`；CORS 默认允许 `http://localhost:5173`、`http://127.0.0.1:5173`，并暴露 `Content-Disposition` 响应头供下载文件名读取。
* JWT 默认 HS256、有效期 7 天；密码使用 PBKDF2-HMAC-SHA256 + 随机盐存储（不依赖 bcrypt 原生编译）。
* 首次启动自动建表，并预置管理员 `admin` / `admin123`（可通过 `.env` 的 `ADMIN_USERNAME` / `ADMIN_PASSWORD` 修改；已存在账号不会覆盖密码）。
* 用户名/邮箱登录不区分大小写；登录响应只含 `{ token, user }`。

### 5.2 测评与评分口径

* 题库版本 `v1`，共 8 道中英融合情景题；`subs` / `mbti` 评分元数据仅存服务端，不返回前端。
* 支持部分作答：按已回答题目计算；未知题目或非法选项返回 `40001`。
* 三个分项（`vocab` / `comprehension` / `expression`）按**已答题可选区间**归一化到 `20~100`；综合分 = 30% 词汇 + 40% 理解 + 30% 表达；等级阈值：A2 `<55`、B1 `55~74`、B2 `75~89`、C1 `≥90`。
* `mbti_dimensions` 仍为四维「左侧字母占比」：`E_I` / `S_N` / `T_F` / `J_P`（0~100，≥50 取左字母），例如 INFP 的 `E_I=34` 表示 I 占 66%。
* `persona_title` / `persona_summary` 在提交时落库；`ai_strategy_hint` 由「MBTI + 英语等级」实时生成，保证历史报告文案一致。

### 5.3 附加响应字段（均可忽略）

| 接口 | 附加字段 | 说明 |
| :--- | :--- | :--- |
| `GET /api/health` | `app` / `version` / `llm_model` | 服务名、版本、当前模型（未配置为 `null`） |
| `POST /api/ai/chat` | `source` | `llm` 或 `fallback`，供前端提示“规则引擎模式” |
| `POST /api/ai/chat` | `applied_profile.english_score` / `persona_title` / `style_tags` | 画像可视化的补充标签 |
| `GET /api/user/profile` | `latest_assessment.created_at` | 最近测评时间 |
| `GET /api/admin/stats` | `learning_goal_distribution` / `grade_distribution` | 学习目标、年级分布 |
| `GET /api/admin/users` | item 增加 `persona_title` / `weekly_hours` / `contact_optional` / `assessment_id` / `assessment_created_at` | 便于筛选列表与详情抽屉 |
| `GET /api/admin/users` | 额外筛选参数 `grade` / `major_category` / `pain_point` | 与既有参数可组合 |

* `GET /api/admin/stats` 的 `mbti_distribution` 固定返回 16 种类型（无数据时 `count=0`），便于图表坐标稳定；英语等级固定返回 A2/B1/B2/C1 四档。
* `GET /api/admin/users` 返回 `role=user` 的账号；若无测评，`english_level` / `mbti_type` 等为 `null`。
* 无测评用户调用 `POST /api/ai/chat` 时，`applied_profile.english_level` / `mbti_type` 返回 `"未测评"`、`learning_goal` 返回 `"未设定"`，便于画像栏直接展示；有测评时仍为正常等级/类型。

### 5.4 行为约定

* `register` / `login` 传入不存在或已被其他用户绑定的 `assessment_id` 时**安全忽略**，不阻断注册/登录。
* 注册时总会创建一条画像记录（未填字段为 `null`、`pain_points=[]`、`willing_interview=false`），因此 `GET /api/user/profile` 的 `profile` 始终是对象而非 `null`。
* `DELETE /api/user/profile`（不带参数）仅清空可选资料并保留账号；`?delete_account=true` 注销账号，同时删除画像与对话，历史测评 `user_id` 置空保留为匿名社调样本。
* CSV 导出中的联系方式已脱敏（保留首尾字符），其余列保持完整。

### 5.5 演示数据

* `python3 scripts/seed_demo.py` 可生成 40 个合成用户、50 份左右测评与示例对话；`--reset` 重建、`--clear` 清理。
* 演示普通用户：`student_01` / `Password123!`（B1 · INFP，含历史对话）；`demo_001` / `Demo1234!`。
* 正式投放前请执行 `python3 scripts/seed_demo.py --clear`。
