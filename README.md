# LinguaPulse · 语脉

> **多语种外语学习人格测评与 AI 个性化伴学 Web 应用**  
> 移动端优先 · 支持 **英语 / 日语 / 西班牙语** · 流式 AI 陪练 · 腾讯云智聆口语诊断与自由说转写 · 3D 翻卡素材库 · 多语种管理后台

---

## 界面预览

### 移动端核心体验

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/01-landing.png" alt="首页与人格测评入口" width="240" /><br />
      <sub><b>首页 · 多语种人格测评入口</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/02-assistant.png" alt="全站联动流式 AI 外语伴学" width="240" /><br />
      <sub><b>AI 助手 · 全站足迹联动流式陪练</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/03-impromptu.png" alt="录音自评诊断与计时即兴表达" width="240" /><br />
      <sub><b>即兴练 · 录音自评与自由说</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="docs/screenshots/04-library.png" alt="表达素材库一二级分类" width="240" /><br />
      <sub><b>表达素材库 · 一二级分类与朗读</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/screenshots/05-flashcards.png" alt="3D 翻面抽卡背诵" width="240" /><br />
      <sub><b>批量背诵 · 堆叠 3D 翻面闪卡</b></sub>
    </td>
    <td align="center" width="33%">
      <br />
      <b>全站纯色暖白编排</b><br /><br />
      <sub>移动端优先设计 · 悬浮三栏底栏</sub><br />
      <sub>Edge Neural TTS 示范朗读</sub><br />
      <sub>支持英语 / 日语 / 西班牙语</sub>
    </td>
  </tr>
</table>

### 桌面端多语种管理后台（`/admin`）

<p align="center">
  <img src="docs/screenshots/06-admin.png" alt="多语种运营与大模型管理后台" width="900" />
</p>

---

## 核心特性

1. **多语种情景式外语学习人格测评**
   - 免登录即可开始 2 分钟 8 题情景测评（内置 16 道真实校园/生活情景题库，支持英语 / 日语 / 西班牙语本地化动态抽题）。
   - 接入大语言模型生成个性化 CEFR 等级与 MBTI 学习人格诊断报告海报，支持注册登录自动绑定与游客本地断点恢复。
2. **全站数据联动的流式 AI 外语陪练（`/assistant`）**
   - 实时 SSE 流式打字机输出、Markdown 精细排版、显式截断提示与一键「继续生成」。
   - 自动汇聚用户的测评画像、口语录音薄弱音素、计时即兴表达得分短板与素材库收藏清单，动态注入 AI 上下文，提供针对性练习建议。
   - 严格限定外语学习领域边界，拒绝跑题闲聊。
3. **口语录音自评诊断 & 计时即兴表达（`/impromptu`）**
   - **录音自评诊断**：对接腾讯云智聆口语评测（新版本 SOE-N WebSocket 协议），自动将浏览器录音转为 16kHz WAV，返回准确度、流利度、完整度与逐词薄弱音素诊断。
   - **计时即兴表达**：随机抽取话题、30s/60s/90s 倒计时口头输出，接入腾讯云 SOE-N 自由说模式转写文字并由 AI 一次性出具多维点评。
4. **表达素材库与 3D 闪卡背诵（`/library`）**
   - 按「场景话题 + 表达类型」一二级分类查阅课堂句式、过渡句、观点句型与同义替换。
   - 内置 Microsoft Edge Neural TTS 示范朗读（后端 `edge-tts` 接口 + LRU 缓存）与真实 CSS 3D 翻面抽卡背诵、收藏与掌握度追踪。
5. **隐藏式多语种管理后台（`/admin`）**
   - 对 C 端完全隐藏，支持各语种用户/测评分布可视化图表、多条件筛选、CSV 导出（UTF-8 BOM）、题库多语种预览、表达素材/即兴话题管理。
   - 支持在后台页面**在线热配置**大模型 API 与腾讯云智聆密钥，并一键测试连通性（无需重启服务）。

---

## 技术栈与目录结构

| 层级 | 技术选型 |
| :--- | :--- |
| 前端 | React 19 · TypeScript · Vite 6 · Tailwind CSS 4 · Recharts · React Markdown |
| 后端 | Python 3.11+ · FastAPI · SQLAlchemy 2.0 · SQLite · PyJWT · httpx · websockets · edge-tts |
| AI / 语音 | 任意 OpenAI 兼容协议大模型（DeepSeek / OpenAI / 通义千问等）· 腾讯云智聆口语评测（新版 SOE-N） |

```text
linguapulse/
├── frontend/                   # React + Vite 移动端优先前端
│   ├── public/                 # 静态资源与品牌 Logo
│   ├── src/
│   │   ├── components/         # 导航栏、悬浮底栏、口语诊断面板、Markdown 渲染等
│   │   ├── context/            # 全局鉴权与会话上下文
│   │   ├── pages/              # 首页、测评、结果卡、登录注册、AI助手、即兴练、素材库、管理后台
│   │   ├── services/           # 统一 API 客户端与 SSE 流式解析
│   │   ├── types/              # TypeScript 接口类型定义
│   │   └── utils/              # WAV 音频重采样编码、语音播放、本地状态持久化
│   └── .env.example
├── backend/                    # FastAPI 后端服务
│   ├── app/
│   │   ├── data/               # 16 题多语种情景题库与初始素材/话题种子
│   │   ├── routers/            # auth / assessment / user / ai / impromptu / materials / oral_diagnosis / tts / admin
│   │   ├── services/           # LLM 流式调用、全站学习足迹上下文、腾讯云 SOE-N 客户端等
│   │   ├── models.py           # SQLAlchemy ORM 数据模型
│   │   └── database.py         # 数据库连接与幂等自动迁移
│   ├── requirements.txt
│   └── .env.example
├── deploy/                     # 生产环境 Nginx / Systemd 部署模板与说明
├── docs/                       # 架构文档、API 契约、题库规范与迭代日志
├── LICENSE                     # MIT 开源协议
└── README.md
```

---

## 快速开始（本地开发）

### 环境要求

- **Python** 3.11+
- **Node.js** 18+

### 1. 启动后端（默认监听 `0.0.0.0:8000`）

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt

cp .env.example .env             # 请按需修改 JWT_SECRET、ADMIN_PASSWORD 及 API 密钥
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

- 首次启动会自动初始化 SQLite 数据库（`backend/data/app.db`）、创建初始表达素材与即兴话题，以及管理员账号（默认账号密码见 `backend/.env`）。
- API 文档：`http://127.0.0.1:8000/docs`
- 健康检查：`http://127.0.0.1:8000/api/health`

### 2. 启动前端（默认监听 `0.0.0.0:5173`）

```bash
cd frontend
npm install
npm run dev
```

- 前端入口：`http://localhost:5173/`
- 管理后台：`http://localhost:5173/admin`（登录后可在「系统设置」中在线配置大模型 API Key 与腾讯云智聆密钥并一键测通）

---

## 生产部署

详见 [deploy/DEPLOY.md](deploy/DEPLOY.md)，仓库内已附带：

- [deploy/nginx.conf](deploy/nginx.conf)：含 SPA 路由回退与 SSE 流式反代配置（`proxy_buffering off;`）
- [deploy/linguapulse-backend.service](deploy/linguapulse-backend.service)：Systemd 后台常驻服务模板
- [deploy/start_backend.sh](deploy/start_backend.sh)：Linux 后端一键初始化启动脚本

> **麦克风权限提醒**：现代浏览器仅在 `https://` 或 `localhost` 环境下允许调用麦克风录音。公网部署后请务必为域名启用 HTTPS 证书。

---

## 安全与配置说明

- 本仓库**不包含任何真实 API Key、腾讯云密钥或线上数据库文件**；`.env`、`*.db`、`*.csv` 均已加入 `.gitignore`。
- 请勿将你自己的 `backend/.env` 或 `backend/data/app.db` 提交到公共仓库。
- 上线生产环境前，请务必修改 `backend/.env` 中的 `JWT_SECRET` 和 `ADMIN_PASSWORD`。

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
