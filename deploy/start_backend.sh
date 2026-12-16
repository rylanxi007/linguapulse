#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../backend"

if [ ! -d ".venv" ]; then
  echo "[1/3] 创建 Python 虚拟环境..."
  python3 -m venv .venv
fi

echo "[2/3] 安装/核对依赖..."
.venv/bin/pip install --upgrade pip -q
.venv/bin/pip install -r requirements.txt

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo "已从 .env.example 生成 .env，请务必修改 JWT_SECRET 等生产配置！"
fi

echo "[3/3] 启动语脉后端服务 (0.0.0.0:8000)..."
exec .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
