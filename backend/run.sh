#!/usr/bin/env bash
# WSL / Linux 一键启动脚本
set -euo pipefail

cd "$(dirname "$0")"

if [ ! -d ".venv" ]; then
  echo "[1/3] 创建虚拟环境 .venv ..."
  python3 -m venv .venv
fi

# shellcheck disable=SC1091
source .venv/bin/activate

echo "[2/3] 检查依赖 ..."
if python -c "import fastapi, sqlalchemy, jwt, uvicorn" >/dev/null 2>&1; then
  echo "依赖已安装，跳过 pip install。"
else
  python -m pip install -r requirements.txt
fi

if [ ! -f ".env" ]; then
  echo "[提示] 未找到 .env，已从 .env.example 复制一份；请按需修改。"
  cp .env.example .env
fi

echo "[3/3] 启动服务：http://0.0.0.0:8000 （Swagger: /docs）"
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
