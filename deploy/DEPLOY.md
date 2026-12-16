# 语脉（LinguaPulse）公网服务器部署指南

本指南适用于从 GitHub 克隆源码后，在 Linux 公网服务器（Ubuntu / Debian / CentOS）部署「语脉（LinguaPulse）」前后端服务。

> [!IMPORTANT]
> **麦克风录音必须使用 HTTPS！**
> 现代浏览器（Chrome / Safari / 微信内置浏览器）仅在 `https://` 或 `localhost` 下允许调用麦克风进行「录音自评诊断」与「计时即兴表达」。部署到公网服务器后，请务必为域名配置 SSL 证书（如 Let's Encrypt / 宝塔面板免费证书）。

---

## 一、克隆代码到服务器

```bash
# 登录服务器并克隆仓库（示例路径 /opt/linguapulse）
git clone https://github.com/<your-username>/linguapulse.git /opt/linguapulse
cd /opt/linguapulse
```

---

## 二、部署后端（Python 3.11+ / FastAPI）

```bash
cd /opt/linguapulse/backend

# 创建虚拟环境并安装全部依赖（含 FastAPI、SQLAlchemy、websockets、edge-tts、python-multipart 等）
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt

# 生成环境变量配置（务必修改 JWT_SECRET！）
cp .env.example .env
nano .env
```

`.env` 关键生产项建议：
- `JWT_SECRET`：改成随机 32 位以上强密钥；
- `CORS_ORIGINS`：可保持 `*` 或改为 `https://你的域名`；
- `LLM_MAX_TOKENS=2048`（也可在 `/admin` 后台在线热修改）。

### 使用 systemd 后台常驻运行（推荐）

```bash
cp /opt/linguapulse/deploy/linguapulse-backend.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now linguapulse-backend
systemctl status linguapulse-backend

# 验证后端健康检查
curl http://127.0.0.1:8000/api/health
```

> **提示**：由于当前使用 SQLite（`backend/data/app.db`），Uvicorn 请保持 `--workers 1`（单进程异步已足够支撑数百并发，且避免 SQLite 多进程写锁）。

---

## 三、构建并部署前端（Nginx 托管 `frontend/dist`）

```bash
# 安装依赖并构建前端生产静态文件（需 Node.js 18+）
cd /opt/linguapulse/frontend
npm ci
npm run build

# 复制 Nginx 配置并修改 server_name 为你的域名
cp /opt/linguapulse/deploy/nginx.conf /etc/nginx/conf.d/linguapulse.conf
nano /etc/nginx/conf.d/linguapulse.conf

nginx -t && systemctl reload nginx
```

> **宝塔面板用户**：新建静态站点指向 `/opt/linguapulse/frontend/dist`，添加反向代理 `/api/` -> `http://127.0.0.1:8000`，并在代理配置中补充 `proxy_buffering off;`（确保 AI 流式打字机不卡顿）和 `client_max_body_size 20M;`；同时在「伪静态」中添加 SPA 回退 `try_files $uri $uri/ /index.html;`。

---

## 四、上线前安全核对

1. 访问 `https://你的域名/admin`（后台入口对 C 端隐藏），使用 `.env` 中设置的管理员账号登录，在线配置大模型 API 与腾讯云智聆口语评测密钥并点击连通测试；
2. 确认已在 `backend/.env` 中修改默认的 `JWT_SECRET` 与 `ADMIN_PASSWORD`；
3. 定期备份 `/opt/linguapulse/backend/data/app.db` 即可完整备份全部用户、测评、对话与练习数据。
