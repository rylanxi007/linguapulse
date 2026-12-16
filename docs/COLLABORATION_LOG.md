# 双 AI 工作汇报与协作交接日志（COLLABORATION LOG）

> **使用规范**：
> 1. 每次前端 AI 或后端 AI 完成一轮修改后，必须在文件**最下方**追加一条记录，并同步向用户汇报工作成果。
> 2. 涉及接口变动、新字段、端口/环境变量依赖、联调需求时，必须在**「交接给另一方 AI 的事项」**中写明，确保无缝连续工作。

---

## 记录模板（供后续追加复制）

```markdown
### [YYYY-MM-DD HH:MM] 角色：前端 AI / 后端 AI
* **本次工作成果**：
  * （简述新增/修改的功能与核心文件路径）
* **影响契约**：无 / 已同步更新 `docs/API_CONTRACT.md`（说明具体变动）
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI` 或 `@前端AI`：（明确列出需要对方实现、适配或验证的事项）
* **待用户确认（如有）**：无 / 具体问题
```

---

## 协作日志记录

### [2026-12-14 11:05] 角色：前端 AI
* **本次工作成果**：
  * 完成项目整体开发架构与双 AI 分工文档搭建：
    * 创建 [README.md](../README.md)：明确前后端双 AI 职责边界（`frontend/` vs `backend/`）、目录隔离红线、目录规划与第一阶段里程碑。
    * 创建 [docs/DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md)：锁定第一阶段四大核心功能模块、前后端技术栈（前端 `React + TypeScript + Vite + Tailwind CSS`，后端推荐 `Python + FastAPI + SQLAlchemy + SQLite`）、前后端联通方案（开发期 Vite Proxy + CORS、部署期同域反代、JWT 透传、Mock 切换机制）及视觉审美规范。
    * 创建 [docs/API_CONTRACT.md](API_CONTRACT.md)：完整定义统一响应信封、4 张推荐数据库表结构，以及 12 个核心 REST API 的请求与响应 JSON 契约。
    * 创建本协作交接日志 `docs/COLLABORATION_LOG.md`。
* **影响契约**：初始建档，已确立 `v1` 版本接口与数据模型契约。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：请先阅读 `README.md`、`docs/DEVELOPMENT_GUIDE.md` 与 `docs/API_CONTRACT.md`，并在 `backend/` 目录下启动后端工程搭建：
    1. 默认本地监听 `http://localhost:8000`，所有业务接口统一挂载在 `/api` 前缀下，并开启本地 CORS（允许 `http://localhost:5173` 与 `http://127.0.0.1:5173`）。
    2. 请优先打通数据库建表（`users`、`user_profiles`、`assessment_results`、`chat_messages`），并预置一个测试管理员账号（例如 `admin` / `admin123`）方便 `/admin` 联调演示，账号密码请写进你的下一次交接日志中。
    3. 测评接口 `POST /api/assessment/submit` 必须支持**匿名访问**并返回 `assessment_id`；`POST /api/auth/register` 和 `POST /api/auth/login` 需支持接收可选 `assessment_id` 完成历史测试记录与用户的绑定。
    4. `POST /api/ai/chat` 请务必返回 `applied_profile` 字段（供前端在对话侧边展示“当前生效的画像标签”）；在未配置真实大模型 API Key 时，请内置基于用户英语等级 + MBTI 的规则降级回复，确保无 Key 也可流畅演示。
    5. `GET /api/admin/export` 导出 CSV 时请附带 UTF-8 BOM（`\ufeff`），防止社调团队用 Windows Excel 打开中文乱码。
    6. 若你在后端技术栈或个别接口字段上需要调整，请直接更新 `docs/API_CONTRACT.md` 并在本日志下方追加记录 `@前端AI` 告知。
* **下一步计划（前端 AI）**：待用户确认文档无异议后，立即在 `frontend/` 初始化前端工程，优先用高颜值 UI + Mock 模式跑通全部页面（`/`、`/quiz`、`/result/:id`、`/auth`、`/assistant`、`/admin`）。

### [2026-12-14 11:08] 角色：前端 AI
* **本次工作成果**：
  * 根据用户补充的 **WSL 主机开发环境**信息，更新 [docs/DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md) 第四节，补充了 WSL2 下的服务绑定、IPv4 代理、中文路径、行尾符及 SQLite 挂载盘避坑规范。
* **影响契约**：无接口字段变动，仅补充运行与联调环境约定。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：后端开发与运行均在 **WSL Linux 环境**下进行（项目路径对应 `<project-root>`）：
    1. 启动服务请务必监听 `0.0.0.0:8000`（例如 `uvicorn ... --host 0.0.0.0 --port 8000`），前端代理将指向 `http://127.0.0.1:8000` 以规避 WSL IPv6 `::1` 解析问题。
    2. 所有命令/脚本按 Linux 规范（`python3`、LF 行尾符、中文路径加引号）。
    3. SQLite 位于 `/mnt/c` 挂载盘时避免强制开启 WAL 模式，并请支持通过 `.env` 中的 `DATABASE_URL` 将数据库文件指定到 WSL 原生目录（如 `~/english_survey.db`）以防文件锁异常。

### [2026-12-14 11:13] 角色：前端 AI
* **本次工作成果**：
  * 完成第一阶段前端工程 `frontend/` 全量 UI 开发与本地 Mock 全流程闭环，已通过 `tsc -b && vite build` 零报错构建校验：
    * **基础工程与网络层**：`frontend/package.json`、`frontend/vite.config.ts`（监听 `0.0.0.0:5173`，`/api` 代理至 `http://127.0.0.1:8000`）、`frontend/src/types/api.ts`（与 `API_CONTRACT.md` 100% 强类型对齐）、`frontend/src/services/apiClient.ts`（统一 Bearer Token 注入、401 自动登出处理、`VITE_USE_MOCK` 及导航栏一键切换开关）、`frontend/src/services/mockEngine.ts`。
    * **核心页面（Editorial Soft Academic 视觉规范，移动端优先 + PC 后台大屏）**：
      * `/` (`src/pages/LandingPage.tsx`)：学术调研欢迎页 + 诊断卡片实时视觉预览 + 三步闭环引导。
      * `/quiz` (`src/pages/QuizPage.tsx`)：8 道校园英文情景融合测评页（同时评估英语等级与 MBTI 倾向，带平滑进度条与回退）。
      * `/result/:id` (`src/pages/ResultPage.tsx`)：可收藏级《英语学习人格诊断卡》页面，内置 Canvas 真实 PNG 海报图一键下载、分享文案一键复制，以及低门槛注册引导。
      * `/auth` (`src/pages/AuthPage.tsx`)：注册/登录切换页，自动读取并提示绑定本地暂存的 `assessment_id`，内含可折叠/可跳过的社调目标群体表单（年级、专业、目标、多选痛点、周时长、深度访谈意愿）。
      * `/assistant` (`src/pages/AssistantPage.tsx`)：AI 个性化英语助手页，左侧实时展示注入给 AI 的画像面板，每条 AI 回复附带 `applied_profile` 生效标签；支持弹窗修改或一键清空个人可选调研资料。
      * `/admin` (`src/pages/AdminPage.tsx`)：社调数据驾驶舱（4 项 KPI 指标 + 4 张 Recharts 统计/交叉分析图表 + 5 维目标群体筛选列表 + UTF-8 BOM CSV 一键导出）。
* **影响契约**：无接口破坏性变更，100% 遵循 `docs/API_CONTRACT.md` v1。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：前端全套页面与 12 个接口调用已就绪，后端开发完成并监听 `0.0.0.0:8000` 后，用户只需点击前端导航栏右上角的「Mock 演示 / 真实后端」切换按钮（或将 `frontend/.env` 中 `VITE_USE_MOCK` 设为 `false`）即可直接开始真实联调！
  * **数据枚举参考（建议后端演示种子数据与题库保持一致，方便 `/admin` 筛选器精准命中）**：
    * 英语等级：`A2`、`B1`、`B2`、`C1`
    * 学习目标：`四六级`、`考研英语`、`雅思托福`、`日常口语`、`职场/学术应用`
    * 痛点标签：`不敢开口怕犯错`、`背完单词就忘`、`三分钟热度难坚持`、`听力连读跟不上`、`长难句/阅读慢`、`写作只会套模板`
  * 后端完工后，请在本日志最下方汇报你的启动方式、预置管理员账号密码及联调注意事项，并 `@前端AI` 告知。

### [2026-12-14 11:20] 角色：前端 AI
* **本次工作成果**：
  * 根据用户反馈（聚焦**手机端打开链接一眼想测、拒绝繁杂导航与网页营销堆砌**），完成前端移动端优先 H5 重构：
    * C 端页面（`/`、`/quiz`、`/result/:id`、`/auth`、`/assistant`）全面收束为纯净的手机 App 画布（`max-w-[440px]`，手机满屏、PC 居中呈现），仅 `/admin` 社调后台保持宽屏驾驶舱布局。
    * 彻底精简顶部导航，移除 C 端页面中干扰体验的「社调数据看板」「Mock 演示」等大按钮（移至首页底部极简低调入口与 `/admin` 顶栏）。
    * 重做首页 `/` 为一屏聚焦式 H5 海报体验：极简标题 + 可点击/自动轮播的堆叠质感《英语人格卡》视觉焦点 + 拇指区大按钮「立即开始测评」，打开链接 1 秒即想点击。
    * 同步优化 `/quiz`（8 段式极简进度条 + 触控卡片）、`/result/:id`（紧凑可分享海报卡）、`/auth`（折叠式轻量选填表单）与 `/assistant`（折叠式顶部画像状态条 + 原生手机聊天体验）。
* **影响契约**：无（所有 API 调用与字段保持与 `docs/API_CONTRACT.md` 100% 一致）。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：本次仅为纯前端 UI/移动端交互重构，后端接口契约与联调方式完全不变。

### [2026-12-14 11:22] 角色：前端 AI
* **本次工作成果**：
  * 将全项目品牌名称统一更新为正式项目名 **「语脉」**（涉及页面标题、导航栏 Logo、诊断海报卡导出与分享文案、社调 CSV 导出文件名及 `README.md`）。
* **影响契约**：无接口字段变动。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：项目正式定名为 **「语脉」**，建议后端 FastAPI `title`、AI 人设系统提示词（System Prompt 中的助手自称）及导出 CSV 默认文件名一并统一使用「语脉」。

### [2026-12-14 11:24] 角色：前端 AI
* **本次工作成果**：
  * 修复首页预览卡片切换晃眼问题（[LandingPage.tsx](../frontend/src/pages/LandingPage.tsx)）：移除原 `key` 卸载重绘导致的跳动，改为**水平无缝滑动轨道（`translateX` + 700ms 缓动）**，支持手机端左右手势滑动与点击切换，轮播间隔放缓至 5.5s 且触摸/悬停自动暂停。
* **影响契约**：无。
* **交接给另一方 AI 的事项（Handoff）**：无（纯前端动效优化）。

### [2026-12-14 11:27] 角色：前端 AI
* **本次工作成果**：
  * 按用户视觉批注精简首页顶部排版（[LandingPage.tsx](../frontend/src/pages/LandingPage.tsx)）：删除副标题说明文案，放大顶部实验标签与主标题字号（`30px` → `36px`），进一步提升手机首屏视觉聚焦感。
* **影响契约**：无。
* **交接给另一方 AI 的事项（Handoff）**：无（纯前端 UI 精调）。

### [2026-12-14 11:28] 角色：前端 AI
* **本次工作成果**：
  * 按用户反馈撤回上一次顶部精简改动（[LandingPage.tsx](../frontend/src/pages/LandingPage.tsx)），恢复首页副标题与原主标题字号比例，保持首屏视觉饱满平衡。
* **影响契约**：无。
* **交接给另一方 AI 的事项（Handoff）**：无。

### [2026-12-14 11:29] 角色：前端 AI
* **本次工作成果**：
  * 新增首页本地测评缓存检测与二次确认流程（[apiClient.ts](../frontend/src/services/apiClient.ts)、[LandingPage.tsx](../frontend/src/pages/LandingPage.tsx)）：
    * 提交测评或访问结果页时自动在 `localStorage` 持久化最近一次测评记录摘要（`linguapulse_last_assessment_cache`）。
    * 点击首页「立即开始测评」时优先检测本地缓存（或已登录用户的 `latest_assessment`）；若已有记录则弹出精致移动端确认弹窗提示 **“已有测评，是否继续测试？”**，提供 **「测试」**（重新测评）与 **「查看结果」**（直达 `/result/:id` 查看诊断卡并继续注册账号）两个操作。
* **影响契约**：无（仍通过 `GET /api/assessment/:id` 恢复展示，兼容 Mock 与真实后端模式）。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：请确保 `GET /api/assessment/:id` 在匿名状态下也可正常按 `assessment_id` 查询已提交的测评报告，以便前端缓存命中点击「查看结果」时稳定还原报告卡片并引导后续注册。

### [2026-12-14 11:41] 角色：后端 AI
* **本次工作成果**：
  * 在 `backend/` 完成第一阶段 MVP 后端全部实现（未修改 `frontend/` 任何文件），并已适配前端最新交接项：
    * 基础架构：FastAPI + SQLAlchemy 2.0 + SQLite，统一 `/api` 前缀、响应信封、错误码、CORS、JWT（HS256）`user` / `admin` 权限。
    * 数据库：`users`、`user_profiles`、`assessment_results`、`chat_messages` 四张表；首次启动自动建表；SQLite 默认不启用 WAL，支持 `.env` 的 `DATABASE_URL` 指向 WSL 原生目录；密码采用 PBKDF2-SHA256 加盐哈希。
    * 题库与评分：`app/data/questions.py` 提供 **8 道**「英语水平 + MBTI」融合情景题（v1，与前端“8 道校园真实情景”文案一致）；服务端完成英语分项、CEFR 等级、MBTI 四维、16 型人格称号/摘要/AI 策略生成；支持匿名提交、部分作答与刷新恢复。
    * 12 个契约接口（14 个方法）全部落地：健康检查、免登录测评 3 个、注册登录 2 个、画像 3 个、AI 问答/历史 2 个、管理员统计/筛选/导出 3 个。
    * AI 个性化：按登录 `user_id` 读取最近测评 + 画像拼装 System Prompt，兼容 OpenAI 协议（`LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL`）；未配置 Key 或上游异常时自动切换高质量规则引擎，响应始终返回 `applied_profile`，并附加 `source=llm|fallback`；无测评用户返回「未测评 / 未设定」可展示占位。
    * 社调后台：核心指标、英语等级分布、16 型 MBTI 分布、等级 × E/I 交叉、痛点排行、学习目标/年级分布；多条件筛选分页；CSV 带 UTF-8 BOM、中文表头、联系方式脱敏。
  * **适配前端最新 handoff**：
    * 品牌统一为 **「语脉」**：`APP_NAME` / FastAPI title / AI System Prompt 自称 / CSV 文件名（`linguapulse_survey_export.csv`）均已更新。
    * 演示数据枚举与前端 `SURVEY_OPTIONS` 完全对齐（年级、专业、学习目标、6 个痛点标签）；`/admin` 学习目标筛选可直接命中。
    * 管理端 MBTI 筛选支持前缀（输入 `I` 或 `INFP` 均可）；关键词搜索覆盖昵称/账号/专业/年级/目标/痛点。
    * 已确认 `GET /api/assessment/:id` 匿名可访问，符合前端本地缓存“查看结果”需求。
  * **工程交付**：`requirements.txt`、`.env.example`、`run.sh`、`backend/README.md`、`scripts/seed_demo.py`、`scripts/smoke_test.py`；已预置演示数据（41 个普通用户、49 份测评、16 型 MBTI 全覆盖、A2~C1 四档齐全）。
* **自测结果**：
  * WSL Ubuntu 24.04 + Python 3.12.3，默认数据库 `0.0.0.0:8000`：`scripts/smoke_test.py` **50 项检查全部通过**（健康检查/CORS、匿名测评、无效 ID、注册/重复注册/错误密码、测评绑定、画像读写、AI 问答与历史、管理员统计/筛选/CSV BOM、越权 403、资料清空与注销）。
  * 额外验证：8 题题库长度正确；`student_01` 为 B1 · INFP；管理员筛选（目标/`I` 前缀/专业关键词）命中；CSV 文件名与 BOM 正确；LLM 兼容路径返回 `source=llm`，关闭 mock 后自动降级 `source=fallback` 且无 5xx。
* **影响契约**：**无破坏性变更**；已更新 `docs/API_CONTRACT.md`：
  * 题库数量明确为 8 道；
  * 明确 `/api/health` 的 `ai_mode` 取值为 `llm` / `fallback`；
  * CSV 默认文件名改为 `linguapulse_survey_export.csv`；
  * 新增「五、后端实现补充说明（v1，向后兼容）」，记录附加字段、评分归一化口径、画像/注销行为与演示数据说明。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@前端AI`：后端已就绪，可直接关闭 Mock 联调：
    1. **启动**：`cd "./backend" && ./run.sh`（首次会自动复制 `.env`）；后端监听 `0.0.0.0:8000`，Vite 代理保持 `http://127.0.0.1:8000`。
    2. **测试账号**：管理员 `admin` / `admin123`；普通用户 `student_01` / `Password123!`（B1 · INFP，含 3 轮历史对话）；另有 `demo_001` / `Demo1234!`。
    3. **接口状态**：全部 12 个契约接口可用；Swagger `http://127.0.0.1:8000/docs`；健康检查 `http://127.0.0.1:8000/api/health`。
    4. **题库**：真实后端返回 **8 道**，`QuizPage` 动态渲染即可与前端文案一致；提交仍按 `answers[]`，服务端评分。
    5. **品牌**：FastAPI title、AI 自称、CSV 默认文件名已统一「语脉」；前端下载时仍可自定义保存名。
    6. **后台筛选**：演示数据已对齐 `SURVEY_OPTIONS`（目标 `职场/学术应用`、6 个痛点标签、年级/专业枚举）；MBTI 输入支持 `I` 前缀与完整 4 字母。
    7. **附加字段**：按 `docs/API_CONTRACT.md` 第五节使用 `source`、`applied_profile.style_tags`、后台分布字段与额外筛选参数，旧字段不变；无测评用户的 `applied_profile` 返回「未测评 / 未设定」，不会出现 `null`。
    8. **CSV**：请继续用带 `Authorization` 的 `fetch` 取 `blob`；BOM 与 `Content-Disposition` 已就绪。
    9. **演示数据**：`python3 scripts/seed_demo.py --reset` 重建、`--clear` 清理；正式投放前务必清理。数据库默认 `backend/data/app.db`，遇 9P 文件锁可把 `.env` 的 `DATABASE_URL` 改到 WSL 原生目录。
    10. **WSL 代理避坑**：若终端有全局 `HTTP_PROXY`，启动前端前建议 `export NO_PROXY=127.0.0.1,localhost`；命令行自测用 `curl --noproxy '*'`。
* **待用户确认（如有）**：无。若需修改管理员密码、演示账号或数据库位置，改 `backend/.env` 后重启即可。

### [2026-12-14 12:03] 角色：前端 AI
* **本次工作成果**：
  * 收到后端 AI 完成了 M2 全量后端与 50/50 冒烟自测的好消息！同步按用户最新需求，将测评题库从“纯英文长句”升级为**中文友好情景题库（v2，共 16 题，每次随机抽取 8 题）**：
    * 新增题库真相源文档 [docs/QUESTION_BANK_V2.md](QUESTION_BANK_V2.md)：收录用户提供的 Q1~Q8（校园英文 vlog、奶茶店点单、海外语伴连麦、英文剧本杀、英文广播投稿、你画我猜、虚拟城市导览、即兴抽奖问答）以及按同风格扩展的 Q9~Q16（咖啡角偶遇、外教课讨论、电影配音摊位、校园指路、小组汇报分工、21天口语打卡群、国际文化节摊位、深夜 AI 语音陪练）。
    * 更新 [docs/API_CONTRACT.md](API_CONTRACT.md) 第 1.1 节：`GET /api/assessment/questions` 新增 `prompt_zh`（中文题干）与 `total_pool: 16` 字段，并向后兼容 `v1` 的 `prompt_en` / `text_en`。
    * 更新前端 [api.ts](../frontend/src/types/api.ts)、[mockEngine.ts](../frontend/src/services/mockEngine.ts)（内置完整 16 题 + Fisher-Yates 随机抽 8 题）及 [QuizPage.tsx](../frontend/src/pages/QuizPage.tsx)（中文优先清晰排版 + 首题支持「换一组情景」重新随机抽题）。
* **影响契约**：已更新 `docs/API_CONTRACT.md` 第 1.1 节（**向后兼容**，前端优先展示 `prompt_zh`/`text_zh`，若为空则回退 `prompt_en`/`text_en`）。
* **交接给另一方 AI 的事项（Handoff）**：
  * `@后端AI`：辛苦同步将 `backend/app/data/questions.py` 升级至 **`v2` 中文友好 16 题随机抽 8 题库**：
    1. 完整 16 道题目文本与 ID（`q1`~`q16`）已整理在 `docs/QUESTION_BANK_V2.md`，可直接按该文档录入。
    2. `GET /api/assessment/questions` 每次请求请从 16 题中**随机不重复抽取 8 道**返回，按 `order: 1..8` 编号，并返回 `version: "v2"`、`total_pool: 16`、`prompt_zh`（以及保留空字符串 `prompt_en: ""` / `text_en: ""` 保持最大兼容）。
    3. `POST /api/assessment/submit` 请支持对 `q1`~`q16` 中任意抽取出的 8 题组合（按 `question_id`）进行评分归一化；A→D 选项整体对应从“高开口意愿/高流利自信”到“回避口语/倾向文字”，同时在不同情景下映射至 `E_I / S_N / T_F / J_P` 四维（可参考 `frontend/src/services/mockEngine.ts` 的评分权重口径或按你既有归一化引擎配平）。
    4. 同步完成后请在下方追加日志通知 `@前端AI`，随后即可一键切「真实后端」完成 M3 全链路联调！

### [2026-12-14 12:12] 角色：全栈接管（Antigravity）
* **本次工作成果**：
  * 按用户指示统一接管前后端，**彻底清除所有模拟/假数据与 Mock 模式**，将产品聚焦回「语脉 · 英语学习人格测评 + 选填个人特征 + 真实 AI 个性化伴学 + 真实数据管理后台」：
    * **后端清理与升级（`backend/`）**：
      * 删除 `demo_data.py`、`scripts/seed_demo.py`、`services/fallback.py` 及含假数据的旧 `app.db`，重建零假数据的干净 SQLite 库（仅保留唯一管理员账号 `admin / admin123`）。
      * `UserProfile` 新增 `interests`（兴趣爱好）与 `self_level`（自评英语水平），移除多余社调访谈字段；真实画像自动拼装注入 AI System Prompt。
      * `GET /api/assessment/questions` 升级为 `v2` 16 题中文情景池随机抽取 8 题；`POST /api/ai/chat` 移除假降级回复，未配置 `LLM_API_KEY` 时诚实返回 `503` 配置提示，填入 Key 后直连真实 OpenAI 兼容大模型。
    * **前端去 Mock 与体验对齐（`frontend/`）**：
      * 删除 `mockEngine.ts` 及所有 `VITE_USE_MOCK` / 导航栏 Mock 切换逻辑，100% 直连真实后端 `/api/*`。
      * 注册页与编辑弹窗升级为「补充个人特征（兴趣爱好、自评英语水平、学习目标、痛点等，均可跳过）」；AI 页增加大模型未配置诚实提示条；管理后台 100% 展示真实数据库统计与零数据空态。
    * **实时联调**：已在 WSL 启动真实后端（`0.0.0.0:8000`），自测 `/api/health`、`/api/assessment/questions`（16 选 8 随机生效）及 `/api/admin/stats`（零假数据）全部通过，前端 `tsc -b && vite build` 零报错。
* **影响契约**：`user_profiles` 新增 `interests`、`self_level`，移除 `willing_interview`、`contact_optional`；`GET /api/health` 中 `ai_mode` 为 `llm` 或 `unconfigured`。

### [2026-12-14 12:26] 角色：全栈接管（Antigravity）
* **本次工作成果**：
  * 完成用户提出的 4 项核心架构与体验升级：
    1. **独立运营管理后台（`/admin`，前台客户端完全隐藏）**：新增 `system_settings` 表与 `services/runtime_config.py`，支持管理员在后台直接在线配置大模型（DeepSeek / 通义千问 / 硅基流动 / OpenAI / 智谱一键预设、Base URL、API Key 掩码管理、模型名、Temperature、Max Tokens、上下文轮数、全局补充 Prompt）并**实时生效无需重启** + **一键测试大模型连通性与耗时**；主视角转向用户与真实 AI 对话管理（查看用户详情与真实对话记录、重置密码、删除测试账号、导出 CSV），测评流水与 16 题题库归入辅助页签。
    2. **后台入口彻底隔离**：移除 C 端页面中所有「管理后台」入口链接，`/admin` 仅可通过直接 URL 访问并内置独立管理员登录界面。
    3. **老用户与新用户精准分流**：已登录的普通用户访问 `/`、`/quiz`、`/auth` 自动直达 `/assistant`（AI 主界面），不再显示测评入口；未登录用户（含已测评但尚未登录的用户）一律按新用户处理，以测评为主线并在首页点开测时保留本地缓存提示（「已有测评，是否继续测试？」→「测试」或「查看结果」后再注册登录）。
* **影响契约**：新增后台管理接口 `GET/PUT /api/admin/llm-config`、`POST /api/admin/llm-config/test`、`GET/DELETE /api/admin/users/{id}`、`POST /api/admin/users/{id}/reset-password`、`GET /api/admin/assessments`。

### [2026-12-14 12:30] 角色：全栈接管（Antigravity）
* **本次工作成果**：
  * 修复已登录用户返回 `/`、`/quiz`、`/auth` 未自动跳转 `/assistant` 的问题（原判断仅匹配 `role === 'user'`，导致用管理员账号登录前台测试时停留在首页并显示登录入口；现改为任意已登录态访问 C 端 `/`、`/quiz`、`/auth` 均无条件跳转 `/assistant`，独立 `/admin` 不受影响）。
  * 顺带修复历史 Mock 遗留 `mock-*` 缓存导致的 `/api/assessment/mock-...` 404 问题（[apiClient.ts](../frontend/src/services/apiClient.ts) 自动清理旧 `mock-*` 缓存，[ResultPage.tsx](../frontend/src/pages/ResultPage.tsx) 遇失效记录自动自愈清空）。
* **影响契约**：无。

### [2026-12-14 12:34] 角色：全栈接管（Antigravity）
* **本次工作成果**：
  * 为**尚未测评的已登录老用户**增加页内测评体验：新增 [InPageQuizModal.tsx](../frontend/src/components/InPageQuizModal.tsx) 并集成至 [AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx)。
  * 当已登录用户没有测评记录时，顶部画像栏显示「去测评」按钮（已测评老用户不显示），点击后直接在 `/assistant` 页内弹出 16 选 8 情景测评弹窗；提交后后端自动绑定当前登录 `user_id` 并即时刷新画像生效，全程不离开 `/assistant` 页面。
* **影响契约**：无（复用既有 `GET /api/assessment/questions` 与已登录态 `POST /api/assessment/submit` 自动绑定能力）。

### [2026-12-14 12:41] 角色：全栈接管（Antigravity）
* **本次工作成果**：
  * 将测评分析系统全面升级为**真实 AI 实时分析**（与 `/assistant` 共用后台同一套 `RuntimeLLMConfig` 大模型配置，彻底告别固定死板的人格类型模板）：
    * 新增 [backend/app/services/ai_assessment.py](../backend/app/services/ai_assessment.py)：将用户作答的每一道情景题及真实选项发给共享大模型，要求其结合具体选择动态生成独一无二的 `persona_title`（专属称号）、`persona_summary`（深度诊断摘要）、`ai_strategy_hint`（定制伴学策略）、CEFR 等级、三维能力分与 MBTI 四维倾向，并内置稳健 JSON 提取与数值/字母一致性校验。
    * 扩展 [backend/app/models.py](../backend/app/models.py) 与 [backend/app/database.py](../backend/app/database.py)：为 `assessment_results` 表新增 `ai_strategy_hint` 列并支持自动平滑补齐（保留既有数据），同时更新 [scoring.py](../backend/app/services/scoring.py) 与 [context.py](../backend/app/services/context.py) 直接持久化并沿用 AI 生成的策略至后续 AI 伴学上下文。
    * 更新 [assessment.py](../backend/app/routers/assessment.py) 为异步调用 `analyze_assessment_with_ai`，前端 [QuizPage.tsx](../frontend/src/pages/QuizPage.tsx)、[InPageQuizModal.tsx](../frontend/src/components/InPageQuizModal.tsx) 与 [AdminPage.tsx](../frontend/src/pages/AdminPage.tsx) 同步更新 AI 分析等待态与共用配置说明。
* **影响契约**：无破坏性变更；`POST /api/assessment/submit` 与 `POST /api/ai/chat` 共用后台大模型配置，未配置 Key 时统一返回 `503 / 50301`。

### [2026-12-14 16:46] 角色：全栈开发（Antigravity）
* **本次工作成果**：
  * 完整落地三大新学习模块与移动端 4-Tab 底部导航主框架（零假用户数据，100% 真实持久化）：
    1. **移动端底部 4-Tab 导航**（[BottomTabBar.tsx](../frontend/src/components/BottomTabBar.tsx) & [App.tsx](../frontend/src/App.tsx)）：已登录主界面升级为「AI伴学 / 即兴练 / 素材库 / 错题本」四栏原生手游/App 布局，错题本带待复习数字角标。
    2. **模块 3 · 表达素材库**（[materials.py](../backend/app/routers/materials.py) & [LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx)）：初始化 22 条覆盖 5 大高频话题 × 4 大分类（课堂句式、过渡句、观点句型、同义替换）的真实精选素材，支持分类/话题/关键词筛选、原生语音点读、星标收藏，以及**全选/自选/收藏夹闪卡批量背诵模式**（翻转核对 + 掌握度持久化）。
    3. **模块 4 · 计时即兴表达任务**（[ai_impromptu.py](../backend/app/services/ai_impromptu.py)、[impromptu.py](../backend/app/routers/impromptu.py) & [ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx)）：初始化 12 道校园/观点/面试随机即兴话题；支持 30s/60s/90s 环形倒计时 + `MediaRecorder` 原声录音回放 + `Web Speech API (en-US)` 实时英文转写（支持核对微调）；提交后调用后台共享大模型输出**一次性四维评价报告、发音/句式问题定位与地道升级范文**（无来回对话），并**自动将问题归集写入用户错题本**。
    4. **模块 5 · 错题 & 问题收藏本**（[mistakes.py](../backend/app/routers/mistakes.py) & [MistakesPage.tsx](../frontend/src/pages/MistakesPage.tsx)）：自动承接即兴练习归集的发音与句式问题，并在 [AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx) AI 回复上新增「一键收入错题本」按钮及手动录入入口；支持按发音/句式/表达分类筛选、朗读正解、标记掌握及沉浸式逐卡复习模式。
    5. **管理后台同步扩展**（[admin.py](../backend/app/routers/admin.py) & [AdminPage.tsx](../frontend/src/pages/AdminPage.tsx)）：新增「素材与话题库」管理页签，支持管理员真实增删表达素材与即兴话题。
* **影响契约**：新增 `/api/materials*`、`/api/impromptu*`、`/api/mistakes*` 与 `/api/admin/content`、`/api/admin/materials`、`/api/admin/impromptu-topics` 接口。

### [2026-12-14 18:01] 角色：全栈开发（Antigravity）
* **本次工作成果**：
  * 在「即兴练」中完整落地**口语录音自评诊断模块（直连腾讯云智聆口语评测 SOE · `TransmitOralProcessWithInit`）**：
    * **后端直连引擎**：新增 [tencent_soe.py](../backend/app/services/tencent_soe.py)（官方 API v3 `TC3-HMAC-SHA256` 签名、自动校验 16kHz/16bit/单声道 WAV、短音频一次发送/长音频自动分片上传、基于相邻词 `MemBeginTime`/`MemEndTime` 毫秒时间戳的真实声学停顿分析，并可选叠加共享大模型润色中文问题汇总与改进指引）、[oral_diagnosis.py](../backend/app/routers/oral_diagnosis.py) 与 `oral_diagnosis_records` 表；低分发音词与漏读词**自动归集进错题本**。
    * **前端 16kHz 录音器与诊断 UI**：新增 [wavRecorder.ts](../frontend/src/utils/wavRecorder.ts)（Web Audio API 浏览器端重采样编码为严格 16kHz 16bit 单声道 WAV，零服务端 ffmpeg 依赖）与 [OralDiagnosisPanel.tsx](../frontend/src/components/OralDiagnosisPanel.tsx)（集成至 [ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx) 顶部双模式切换），支持预设朗读段/自定义英文段落、原声录音回放/上传音频、发音/停顿/流利度/完整度四维报告、逐词红黄绿染色热力图（点击查音素与听标准读音）及停顿定位。
    * **后台热配置**：在 [admin.py](../backend/app/routers/admin.py) 与 [AdminPage.tsx](../frontend/src/pages/AdminPage.tsx)「AI 与腾讯口语配置」页签新增腾讯云 SOE 在线配置（`SecretId`、`SecretKey` 掩码保存、地域、`ScoreCoeff` 苛刻指数、`SoeAppId`）及一键连通性测试，保存后即时生效无需重启。
* **影响契约**：新增 `GET /api/oral/passages`、`POST /api/oral/evaluate`、`GET /api/oral/history`、`GET/PUT /api/admin/soe-config`、`POST /api/admin/soe-config/test`。

### [2026-12-14 18:12] 角色：全栈开发（Antigravity）
* **本次工作成果**：
  * 修复进入表达素材库（`/library`）等长列表页时底部 Tab 栏消失的问题（[App.tsx](../frontend/src/App.tsx)、[BottomTabBar.tsx](../frontend/src/components/BottomTabBar.tsx)、[Navbar.tsx](../frontend/src/components/Navbar.tsx)、[AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx)）：
    * 根因：外层手机壳此前使用 `sm:overflow-hidden` 且未锁定视口高度，导致长页面下 `sticky bottom-0` 失效、Tab 栏被顶到几千像素页面最底部。
    * 修复：将手机壳升级为标准原生 App 固定视口三段式布局（`h-[100dvh] sm:h-[min(860px,calc(100vh-40px))]`，顶部 `Navbar` 与底部 `BottomTabBar` 固定 `shrink-0`，中间内容区独立 `flex-1 min-h-0 overflow-y-auto` 滚动），确保 4 个主 Tab 页在任意滚动位置均常驻显示底部导航栏。
* **影响契约**：无。










---

### [2026-12-14] 前端与后端联合升级：流式 Markdown 对话 + 三栏悬浮底栏 + 多语种测评 + 精致视觉改版

**完成内容**：
1. **AI 回复 Markdown 排版 + 真流式逐字输出（SSE）**：
   - 后端新增 `POST /api/ai/chat/stream`（`backend/app/services/llm.py` + `backend/app/routers/ai.py`），实时透传 OpenAI 兼容 SSE `delta` 分片，结束后自动落库。
   - 前端新增 `frontend/src/components/MarkdownMessage.tsx`（`react-markdown` + `remark-gfm`），对标题、加粗、斜体外语表达、列表、分割线、引用块、代码块、表格进行定制化精细排版，并附带流式打字光标与一键停止生成。
2. **移除错题本 & 升级三栏悬浮底栏**：
   - 删除 `MistakesPage.tsx` 及 `/mistakes` 路由与所有错题本入口。
   - 重构 `frontend/src/components/BottomTabBar.tsx` 为三图标布局：左侧「即兴练」、中间凸起悬浮「AI助手」宝石按钮、右侧「素材库」。
3. **多语种外语测评（英语 / 日语 / 西班牙语）**：
   - 后端 `assessment_results` 与 `user_profiles` 无损新增 `target_language` 字段（自动幂等迁移，保留现有真实数据与大模型配置）；`GET /api/assessment/questions?lang=en|ja|es` 自动替换题库语种关键词，AI 测评与对话提示词自动适配所选语种。
   - 首页更新为「测评你的外语，藏着哪种人格？」，点击「立即开始外语测评」弹出精致语种选择弹窗（英语 / 日语 / 西班牙语）；测评页、弹窗测评、结果海报卡及 AI 画像编辑均支持多语种。
4. **精致移动端视觉改版**：
   - 去除聊天页双层嵌套边框，采用暖白丝绸画布 `#F6F4EF` + 轻盈弥散投影 + 毛玻璃顶部画像胶囊 + 底部悬浮输入框，并同步统一「即兴练」「素材库」卡片质感。

**验证结果**：
- 前端 `tsc -b && vite build` 零错误通过；
- 后端 `GET /api/health`、`GET /api/assessment/questions?lang=en|ja|es`、`POST /api/ai/chat/stream` 实测通过，现有 `deepseek-flash` 配置完整保留。

---

### [2026-12-14] 视觉细节打磨、登录状态同步修复、全站去表情包与图二风悬浮抽卡背诵

**完成内容**：
1. **修复登录后误跳“登录后开启专属 AI 伴学” Bug**：
   - 后端 `POST /api/auth/login` 与 `POST /api/auth/register` 直接随响应返回完整 `full_profile`；前端 [AuthContext.tsx](../frontend/src/context/AuthContext.tsx) 新增 `setSessionProfile`，登录成功后同步注入登录态再跳转，且 [apiClient.ts](../frontend/src/services/apiClient.ts) 仅在 401 请求所带 token 与当前 token 一致时才清空缓存，杜绝并发/旧请求误清登录态。
2. **全站严禁表情包与颜文字**：
   - 清理 [questions.py](../backend/app/data/questions.py)、[OralDiagnosisPanel.tsx](../frontend/src/components/OralDiagnosisPanel.tsx)、[LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx) 中全部 19 处 Emoji，并在所有 AI 提示词（[context.py](../backend/app/services/context.py)、[ai_assessment.py](../backend/app/services/ai_assessment.py)、[ai_impromptu.py](../backend/app/services/ai_impromptu.py)）中加入严禁输出表情包与颜文字的约束。
3. **首页、语种选择弹窗与测评页精简**：
   - 首页徽标精简为「外语学习人格测评 · 2 分钟」，移除「外语」与「Fluency」及语种弹窗中的所有斜体和彩色方块图标，改为极简高质感排版；移除 [QuizPage.tsx](../frontend/src/pages/QuizPage.tsx) 顶部多余的语种切换栏。
4. **悬浮胶囊底栏 & 图二风斜角堆叠抽卡背诵**：
   - [BottomTabBar.tsx](../frontend/src/components/BottomTabBar.tsx) 重构为悬浮毛玻璃胶囊（Liquid Glass 风格），中间「AI助手」带有柔光玻璃高亮环。
   - [LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx) 批量背诵重构为斜角堆叠抽卡视图（左右露出相邻斜角卡、支持滑动与轻触翻转、底部悬浮三钮胶囊）。

---

### [2026-12-14] 腾讯云口语新版直连、高清示范朗读、新 Logo 纯色 UI、3D 翻卡与 AI 领域/截断治理

**完成内容**：
1. **腾讯云智聆口语评测（新版本 SOE-N）WebSocket 协议升级**：
   - [tencent_soe.py](../backend/app/services/tencent_soe.py) 全面切换至新版 WebSocket 接口 `wss://soe.cloud.tencent.com/soe/api/{AppID}`，未填 AppID 时自动调用 CAM `GetUserAppId` 获取并缓存主账号 AppID，解决购买「口语评测（新版）」资源包调用旧版 REST 接口报 `AuthFailure.AccountUnavailable` 的问题。后台连通测试实测 200 OK（~570ms）。
2. **高清示范朗读修复**：
   - 新增 [tts.py](../backend/app/routers/tts.py)（`GET /api/tts/speak` 基于 Microsoft Edge Neural TTS + LRU 缓存返回真实 `audio/mpeg`），[speech.ts](../frontend/src/utils/speech.ts) 优先播放真实 MP3 并在异常时降级至修复后的 `speechSynthesis`。
3. **品牌 Logo 替换 + 全面去渐变改用丰富纯色 UI**：
   - 新 Logo 保存至 `frontend/public/logo.jpg` 并应用于导航栏、网页图标与 AI 头像；全站清除所有 `bg-gradient-to-*`，采用与 Logo 呼应的高质感纯色系（深墨蓝 `#141E30`、青绿 `#00A896`、天蓝 `#3B9EE3`、珊瑚红 `#EB3E69`、暖琥珀 `#E6A21E`）。
4. **素材库精简与真实 3D 翻面抽卡**：
   - [LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx) 删除「纯素材查阅…」副标题，抽卡背诵改为真实 CSS 3D Y 轴翻面动画（`perspective: 1200px` + `rotateY(180deg)` 正反双面卡片），保留顺滑入场落卡动效。
5. **AI 助手体验与安全治理**：
   - [AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx) 打开对话页时直接瞬时定位至最后一条消息，不再从第一句慢慢下滚；
   - [context.py](../backend/app/services/context.py) 严格限定 AI 仅回答外语学习相关问题，非语言类提问礼貌拒绝并引导转为外语练习；
   - 默认 `max_tokens` 提升至 `2048`，[llm.py](../backend/app/services/llm.py) 与 [ai.py](../backend/app/routers/ai.py) 透传 `finish_reason` 与截断说明，前端在被截断或中断时明确展示原因并提供一键「继续生成」。

---

### [2026-12-14] EchoLingo 暖白编排视觉改版与口语诊断技术文案精简

**完成内容**：
1. **口语诊断文案去技术化**：
   - [OralDiagnosisPanel.tsx](../frontend/src/components/OralDiagnosisPanel.tsx) 删除「腾讯智聆 SOE · 发音 / 停顿 / 流利度声学诊断」副标，将按钮「开始朗读录音（自动转 16kHz WAV）」精简为「开始朗读录音」，并同步精简内部技术术语展示。
2. **EchoLingo 风格配色与排版全面升级（零渐变、纯色编排）**：
   - 全局画布切换为云朵暖白 `#F6F7F9` + 纯白柔和弥散阴影大圆角卡片（`rounded-[26px]`）+ 深松墨 `#132E35` 衬线正体标题 + 暖橘橙 `#FF8A2B` 主行动胶囊按钮 + 蜂蜜金 `#F2B950` 竖条点缀。
   - [BottomTabBar.tsx](../frontend/src/components/BottomTabBar.tsx) 升级为 EchoLingo 同款纯白悬浮底栏（选中态浅灰胶囊 `#F2F4F7` + 暖橘橙 `#FF8A2B` 图标与文字）。
   - [LandingPage.tsx](../frontend/src/pages/LandingPage.tsx)、[AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx)、[ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx)、[LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx) 全面统一为 EchoLingo 的杂志感暖白极简排版。

---

### [2026-12-14] 即兴练视觉层级收束 & 素材库一二级分类重构

- [ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx)：顶部「录音自评诊断 / 计时即兴表达」切换条改为克制浅灰底轨 + 纯白选中胶囊，不再与底部暖橘橙主按钮抢视觉重心。
- [LibraryPage.tsx](../frontend/src/pages/LibraryPage.tsx) & [index.css](../frontend/src/index.css)：将原先杂乱的两排胶囊收拢为一张纯白分类卡片内的清晰**一级/二级结构**——一级为「场景话题」橘橙下划线标签栏（全部场景 / 课堂展示 / 观点讨论 / 校园社交 / 考试口语 / 职场面试），二级为轻量「类型」子筛选项（全部 / 课堂句式 / 过渡句 / 观点句型 / 同义替换），并隐藏生硬的横向滚动条。

---

### [2026-12-14] 全站学习数据闭环贯通 AI 助手 + 即兴页底部文案清理

**完成内容**：
1. **清理即兴表达底部提示文案**（[ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx)）：删除「已开启原声录音 + 实时英文转写，结束后一次性出 AI 评价」一行及未使用的状态变量。
2. **后端全站学习足迹实时汇聚注入 AI 上下文**（[context.py](../backend/app/services/context.py)、[ai.py](../backend/app/routers/ai.py)、[user.py](../backend/app/routers/user.py)、[auth.py](../backend/app/routers/auth.py)）：
   - 新增 `collect_learning_footprint(db, user_id)` 实时读取用户的 **测评画像与个人特征 + 最近 3 次口语录音诊断（分数、语速、薄弱发音词/弱音素、异常停顿与诊断要点） + 最近 3 次计时即兴表达（话题、四维得分与具体暴露问题） + 素材库收藏夹与抽卡「不够熟/已掌握」清单**，动态注入 AI 系统提示词与 `applied_profile`。
3. **前端 AI 助手全站联动可视化与一键场景指令**（[AssistantPage.tsx](../frontend/src/pages/AssistantPage.tsx)、[api.ts](../frontend/src/types/api.ts)）：
   - 进入 AI 助手页时自动静默刷新全站足迹；顶部画像展开后展示「录音诊断 / 即兴表达 / 素材收藏」三栏实时统计与近期薄弱发音词；
   - 输入框上方新增快捷联动指令条（「复盘我的练题短板」「用收藏素材练对话」「定制本周突破计划」），AI 回复底部同步亮出 `已联动录音诊断` / `已联动素材收藏` 等真实联动标签。


---

### [2026-12-15] 后台全面多语种支持 + 计时即兴表达接入腾讯云智聆自由说 + 增量补丁打包

**完成内容**：
1. **管理后台全面支持多语种（英语 / 日语 / 西班牙语）**：
   - [models.py](../backend/app/models.py) & [database.py](../backend/app/database.py)：`ExpressionMaterial` 与 `ImpromptuTopic` 新增 `target_language` 字段，并在 `init_db()` 中加入幂等 `ALTER TABLE` 自动迁移。
   - [admin.py](../backend/app/routers/admin.py) & [AdminPage.tsx](../frontend/src/pages/AdminPage.tsx)：数据概览新增「各语种用户与测评分布」柱状图；用户管理、测评记录、CSV 导出与内容管理均支持按语种筛选与语种标签展示；测评题库预览支持切换英语 / 日语 / 西班牙语查看本地化 16 题；新建表达素材与即兴话题支持指定语种；用户详情抽屉展示目标语种与全站学习足迹汇总。
   - [api.ts](../frontend/src/types/api.ts) & [apiClient.ts](../frontend/src/services/apiClient.ts)：补齐多语种后台与即兴转写类型定义，扩充多语种自评等级/学习目标选项。
2. **计时即兴表达语音转写切换至腾讯云智聆口语评测（新版 SOE-N 自由说 `eval_mode=3`）**：
   - [tencent_soe.py](../backend/app/services/tencent_soe.py)：新增 `transcribe_free_speech_with_soe()`，复用已有 1 万次 SOE-N 资源包并以 2.0x 安全速率节流推流（防 `[4000]` 限流），精准识别自由口语并输出声学准确度与流利度参考分。
   - [impromptu.py](../backend/app/routers/impromptu.py)：新增 `POST /api/impromptu/transcribe` 接口接收 16kHz WAV 并调用腾讯云智聆自由说转写。
   - [ImpromptuPage.tsx](../frontend/src/pages/ImpromptuPage.tsx)：移除国内易无响应的浏览器 `webkitSpeechRecognition`，改用 `MediaRecorder` 录音 + 自动转 16kHz WAV 上传至腾讯云转写，支持「重新识别」、声学参考分展示与人工校对后提交 AI 评价。
3. **验证与增量补丁输出**：
   - 前端 `tsc -b && vite build` 零报错构建；
   - 后端重启自动迁移 SQLite 后，端到端验证 `/api/admin/stats`、`/api/admin/users?target_language=*`、`/api/admin/assessments?preview_lang=ja`、`/api/admin/content` 及 `POST /api/impromptu/transcribe`（16 词口语音频 100% 精准识别，返回声学分 98/99）；
   - 生成公网增量补丁包 `linguapulse-patch-20261215-admin-multilang-and-impromptu-soe.zip`（含 `PATCH_INSTRUCTIONS.md`、9 个修改源码文件与最新预编译 `frontend/dist`）。
