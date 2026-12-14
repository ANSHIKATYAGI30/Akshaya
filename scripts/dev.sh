#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

PYTHON_BIN="${ROOT_DIR}/.venv/bin/python"
if [ ! -x "$PYTHON_BIN" ]; then
  PYTHON_BIN="$(command -v python3)"
fi

# Start FastAPI Uvicorn coordinator on port 8001
"$PYTHON_BIN" -m uvicorn app.main:app --app-dir "$ROOT_DIR/backend" --host 127.0.0.1 --port 8001 --log-level warning &
UVICORN_PID=$!

cleanup() {
  if kill -0 "$UVICORN_PID" 2>/dev/null; then
    kill -TERM "$UVICORN_PID" 2>/dev/null || true
    wait "$UVICORN_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Wait briefly for FastAPI health endpoint
for _ in $(seq 1 25); do
  if curl -sf http://127.0.0.1:8001/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

# Forward control-plane args (e.g. --port 3000 --host 0.0.0.0) to Vite
exec ./node_modules/.bin/vite "$@"
