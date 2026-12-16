# 开发设计文档（DEVELOPMENT GUIDE）

> 本文档面向**前端 AI**、**后端 AI** 及项目团队，明确第一阶段（MVP）的**完整功能清单**、**开发语言与框架**、**前后端交互联通机制**及**前端视觉审美规范**。

---

## 一、项目定位与业务闭环（社会调查赛道）

本项目服务于**大创 · 社会调查赛道**，兼具**“高质量样本采集工具”**与**“调研成果衍生产品原型”**双重价值：

```mermaid
flowchart LR
    A[用户扫码/进入网页] --> B[免登录趣味测试<br/>英语水平 + MBTI 融合]
    B --> C[生成英语人格诊断卡片<br/>可保存/分享裂变]
    C --> D{是否保存档案并体验 AI?}
    D -- 仅查看 --> E[匿名测试数据已沉淀<br/>计入社调基础样本]
    D -- 注册/完善画像 --> F[选填调研背景信息<br/>注册并登录账号]
    F --> G[后端持久化用户画像<br/>绑定匿名测试记录]
    G --> H[AI 个性化英语助手<br/>按画像注入上下文回答]
    G --> I[社调后台数据驾驶舱<br/>交叉统计 + 目标群体筛选 + CSV 导出]
```

---

## 二、明确的开发功能清单（第一阶段 MVP）

### 模块 1：免登录趣味融合测评（英语水平 + MBTI）
* **欢迎引导页（`/`）**：展示项目学术调研说明、隐私保护承诺（支持匿名跳过非必要资料），提供“开始测试”与“已有账号登录”入口。
* **情景互动测评页（`/quiz`）**：
  * 8~10 道英文情景互动选择题，单次测试同时产出两个维度结果：
    1. **英语水平评估**：对应 CEFR 等级（`A2` / `B1` / `B2` / `C1`）及分项能力得分（词汇、情景理解、表达准确度）。
    2. **MBTI 学习人格倾向**：`E/I`、`S/N`、`T/F`、`J/P` 四个维度倾向值与组合标签（如 `INFP`、`ENTJ`）。
  * 支持平滑进度条、上一题回退、答题防误触。
* **英语人格诊断卡片页（`/result/:id`）**：
  * 自动生成高颜值诊断报告卡（英语等级徽章 + 学习人格称号 + 四维进度条 + 专属学习建议）。
  * 支持截图/保存卡片图片，底部引导用户“注册账号保存档案，解锁专属 AI 英语助手”。

### 模块 2：选择性信息填报与用户账号体系（寻找目标群体）
* **注册与登录页（`/auth`）**：
  * **基础认证**：支持用户名/邮箱 + 密码注册与登录（密码后端加盐哈希存储，登录后下发 JWT）。
  * **测试结果自动绑定**：注册时自动携带前端暂存的 `assessment_id`，将游客测试记录关联到新账号。
  * **可选调研画像表单（均可跳过）**：
    * 学历/年级（大一~研三/其他）
    * 专业大类（理工/文史/经管/外语/艺术/医学等）
    * 当前英语学习目标（四六级/考研/雅思托福/日常口语/职场英语）
    * 最大英语学习痛点（多选：不敢开口、记不住词、难以坚持、听不懂、写作模板化等）
    * 每周英语学习时长
    * 是否愿意参与后续社调深度访谈（及可选联系方式）
* **用户画像维护与隐私控制**：
  * 登录后可随时查看、修改自己的可选调研信息，或一键清除/删除个人扩展资料。

### 模块 3：AI 个性化英语助手（调研成果衍生落地）
* **AI 交互主页面（`/assistant`）**：
  * **画像生效可视化栏**：页面顶部/侧边直观展示当前注入给 AI 的用户画像（英语水平等级 + MBTI 沟通风格策略 + 当前学习目标），答辩演示时一目了然。
  * **个性化多轮问答**：用户发起提问后，后端按登录 `user_id` 查询数据库中的用户画像，将画像上下文与当前问题拼接发送给大模型（或无 Key 时的规则降级引擎），返回匹配用户英语难度与性格偏好的回答。
  * **快捷场景提问**：预设“情景口语模拟”“按我的性格制定7天计划”“帮我用适合我的难度改写句子”等一键提问卡片。
  * **历史对话留存**：刷新页面可拉取该账号的历史问答记录。

### 模块 4：社调后台数据驾驶舱（支撑调研报告与分析）
* **管理员后台（`/admin`，需管理员账号鉴权）**：
  * **核心指标概览**：总测试人次、注册转化率、有效画像数、愿意接受深度访谈人数。
  * **可视化交叉图表**：英语水平分布图、MBTI 分布图、**英语水平 × MBTI 交叉分布图**、核心学习痛点 TOP 排行（可直接截图放入调研报告/PPT）。
  * **目标群体精准筛选列表**：支持按英语等级、MBTI 类型、学习目标、痛点、是否接受访谈进行多条件筛选与搜索。
  * **一键导出 CSV/Excel**：导出脱敏后的全量调研表（UTF-8 with BOM，防止 Excel 乱码），直接供团队导入 SPSS / Python 做统计分析。

---

## 三、开发语言与技术框架选型

为保证**高颜值 UI、开发效率高、接入大模型顺手、且方便双 AI 独立并行开发**，技术栈约定如下：

### 1. 前端技术栈（前端 AI 负责，目录：`frontend/`）
| 类别 | 选定技术 | 选型理由 |
| :--- | :--- | :--- |
| **开发语言** | **TypeScript 5.x** | 与 `API_CONTRACT.md` 强类型对齐，前后端联调不易出现字段拼写错误 |
| **核心框架** | **React 19 + Vite 6** | 启动秒开、生态成熟、组件封装极适合多步骤测评卡片与数据大屏 |
| **样式方案** | **Tailwind CSS 4** | 快速打造精致、克制、移动端优先的现代视觉界面 |
| **路由管理** | **React Router v7** | 清晰划分 `/`、`/quiz`、`/result/:id`、`/auth`、`/assistant`、`/admin` |
| **图表与图标** | **Recharts** + **Lucide React** | 轻量高颜值，用于个人能力图与 `/admin` 社调统计大屏 |
| **HTTP 请求** | 原生 `fetch` 封装统一 `apiClient` | 零额外依赖，统一处理 `Authorization` Token、错误码和 Mock 切换 |

### 2. 后端技术栈（后端 AI 负责，目录：`backend/`）
| 类别 | 推荐锁定技术 | 选型理由 |
| :--- | :--- | :--- |
| **开发语言** | **Python 3.11+** | 接大模型 API（OpenAI 兼容格式 / DeepSeek / 通义千问 / Gemini）最顺手，且方便处理社调 CSV 导出与统计聚合 |
| **Web 框架** | **FastAPI** + **Uvicorn** | 自动生成 Swagger 文档 (`/docs`)、Pydantic 强校验、异步高性能、代码极简 |
| **数据库 & ORM** | **SQLite**（开发/轻量演示）+ **SQLAlchemy 2.0** | 零配置开箱即用，后期若部署正式服务器仅改一行连接串即可切换 PostgreSQL / MySQL |
| **身份鉴权** | **JWT (`PyJWT` / `python-jose`)** + **密码哈希 (`passlib[bcrypt]`)** | 标准无状态 Token 认证，支持 `user` / `admin` 角色权限校验 |
| **AI 接入层** | **OpenAI Python SDK（兼容任意 OpenAI 协议大模型）** + 本地降级策略 | 通过 `.env` 配置 `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL`，无 Key 时自动返回基于画像规则的模拟回答，确保零故障演示 |

> **给后端 AI 的说明**：如宿主环境更适合 Node.js (Express/NestJS + Prisma) 等其他栈，可在 `docs/COLLABORATION_LOG.md` 说明后调整；**只要严格遵守 `docs/API_CONTRACT.md` 的端口、路由与 JSON 契约，前端即可无感联通。**

---

## 四、前后端交互如何实现联通（端到端架构）

前后端通过**标准 HTTP/JSON RESTful API** 完全解耦联通，具体通过以下 **5 个机制** 确保无缝对接：

### 1. 网络通道联通（开发期 & WSL 环境 & 部署期）
* **本地开发期（WSL2 主机环境特别约定）**：
  * **服务绑定地址**：后端必须绑定 `0.0.0.0:8000`（如 `uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload`），前端 Vite 绑定 `0.0.0.0:5173`，确保 WSL 内、Windows 宿主机浏览器以及局域网手机调试均能访问。
  * **IPv4 代理避坑**：前端在 `frontend/vite.config.ts` 中将 `/api` 代理目标显式写为 `http://127.0.0.1:8000`（而非 `localhost`），避免 WSL 下 Node 将 `localhost` 解析为 IPv6 `::1` 导致连接被拒。
  * **CORS 白名单**：后端需允许 `http://localhost:5173`、`http://127.0.0.1:5173` 跨域访问。
  * **WSL 文件系统与 SQLite 避坑**：若项目位于 Windows 挂载路径（WSL 下通常为 `/mnt/c/.../linguapulse`）。请注意：
    1. 所有 shell 命令中的路径需加双引号（含中文目录）；文本文件与脚本统一使用 `LF` 行尾符。
    2. SQLite 在 `/mnt/c`（9P 挂载盘）上启用 WAL 模式可能触发文件锁异常，后端须支持通过 `.env` 的 `DATABASE_URL` 自定义数据库文件位置（如放到 WSL 原生目录 `~/english_survey.db` 或保持默认非 WAL 模式）。
    3. Python 虚拟环境（`.venv`）与依赖安装均按 Linux/WSL 规范执行（`python3 -m venv`、`source .venv/bin/activate`），并在 `.gitignore` 中忽略 `.venv`、`node_modules`、`*.db`、`.env`。
* **线上部署期（手机扫码调研用）**：
  * 前端通过 `npm run build` 打包为静态文件 `dist/`；
  * 使用 Nginx（或由 FastAPI 托管静态文件）实现**同域部署**：`/` 返回前端页面，`/api/*` 反向代理至后端服务 `127.0.0.1:8000`，彻底消除跨域并支持 HTTPS 扫码访问。

### 2. 统一请求封装与鉴权透传（`apiClient`）
```mermaid
sequenceDiagram
    participant U as 浏览器 (React 前端)
    participant P as Vite 代理 / Nginx (/api)
    participant B as FastAPI 后端
    participant D as SQLite / MySQL 数据库
    participant AI as 大模型 API

    U->>P: POST /api/assessment/submit (免登录提交答卷)
    P->>B: 转发请求
    B->>D: 写入 assessment_results (user_id=NULL)
    B-->>U: 返回 { assessment_id, english_level, mbti_type, ... }
    Note over U: 前端将 assessment_id 存入 localStorage

    U->>P: POST /api/auth/register (携带账号密码 + assessment_id + 可选资料)
    P->>B: 转发请求
    B->>D: 创建 users & user_profiles，并将 assessment_results.user_id 绑定为新用户
    B-->>U: 返回 { token (JWT), user }
    Note over U: 前端保存 token 到 localStorage

    U->>P: POST /api/ai/chat (Header: Authorization: Bearer <token>)
    P->>B: 转发请求并校验 JWT
    B->>D: 按 user_id 查询最新测试结果 + 用户画像
    B->>AI: 拼接 [画像 System Prompt + 用户问题]
    AI-->>B: 生成个性化回答
    B->>D: 落库 chat_messages
    B-->>U: 返回 { reply, applied_profile }
```

### 3. 统一数据信封与错误处理
* **所有接口**返回统一 JSON 结构：`{ "code": 0, "message": "ok", "data": ... }`。
* 前端 `apiClient` 统一拦截：
  * `code === 0`：直接解包 `data` 给页面组件使用；
  * HTTP `401`（Token 失效/未登录）：自动清除本地 Token 并平滑跳转 `/auth`；
  * 其他非 0 错误码：统一弹出轻量 Toast 提示后端返回的 `message`。

### 4. 并行开发防阻塞：Mock / 真实后端一键切换
* 前端环境变量 `frontend/.env` 中设置 `VITE_USE_MOCK=true | false`：
  * `true`（前端独立开发与视觉评审阶段）：请求拦截层直接返回符合 `API_CONTRACT.md` 结构的本地高保真 Mock 数据，整个产品可立即交互演示。
  * `false`（后端就绪联调阶段）：一行配置切换为真实 `fetch('/api/...')` 调用，**无需修改任何页面组件代码**。

### 5. 联调验收清单（前后端对齐标准）
联调时按以下 5 步依次打通即视为第一阶段联通成功：
1. 后端启动在 `8000` 端口，`GET /api/health` 返回 `code: 0`。
2. 游客完成 `/quiz` 并提交，后端成功入库并返回 `assessment_id`。
3. 游客在 `/auth` 注册并填写可选调研资料，后端绑定 `assessment_id` 并返回 JWT。
4. 登录态在 `/assistant` 发消息，后端读取画像返回个性化回答及 `applied_profile` 标签。
5. 管理员登录 `/admin`，正确加载统计图表、筛选列表，并成功下载 UTF-8 CSV 文件。

---

## 五、前端视觉与审美规范（前端 AI 执行基准）

* **视觉基调**：**现代学术轻编辑风（Editorial Soft Academic）** —— 温暖象牙白底色（`#FAFAF7`）、深墨蓝正文（`#182230`）、克制的靛蓝/青玉强调色与精致的 MBTI 卡片微渐变，彻底告别“廉价表单/土味问卷星”观感。
* **移动端优先**：C 端页面（`/`、`/quiz`、`/result`、`/auth`、`/assistant`）在 `375px~430px` 手机竖屏下达到原生 App 级精致体验，PC 端自动居中呈现舒适画幅；B 端 `/admin` 面向 PC 宽屏优化数据看板排版。
* **社调伦理可见性**：测评入口与注册页均清晰展示“学术调研用途说明”“MBTI 仅为学习参考”“可选资料可跳过及随时删除”。
