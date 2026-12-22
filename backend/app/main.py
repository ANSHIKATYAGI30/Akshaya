import asyncio
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Ensure backend/ is on sys.path when invoked from project root
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

load_dotenv(BACKEND_DIR.parent / ".env", override=False)

from app.api.routes import router as api_router
from app.database.db import init_db
from app.intelligence import intelligence_router
from app.services.task_manager import monitor_leases_and_heartbeats
from app.services.worker_supervisor import shutdown_all_local_workers
from app.websocket.manager import ws_manager


async def _monitor_loop() -> None:
    while True:
        try:
            await monitor_leases_and_heartbeats()
        except Exception as exc:
            print(f"[AKSHAYA Monitor] Error in lease/heartbeat loop: {exc}")
        await asyncio.sleep(2.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    monitor_task = asyncio.create_task(_monitor_loop())
    try:
        yield
    finally:
        monitor_task.cancel()
        shutdown_all_local_workers()


app = FastAPI(
    title="AKSHAYA Coordinator API",
    description="Distributed compute coordinator for AKSHAYA — The People's AI Supercomputer.",
    version="1.0.0",
    lifespan=lifespan,
)

_default_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://akshaya-mu.vercel.app",
]
_extra_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys(_default_origins + _extra_origins)),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(intelligence_router)


@app.websocket("/ws/events")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json({"type": "sync:connected", "data": {"clients": ws_manager.client_count}})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong", "data": {}})
    except WebSocketDisconnect:
        await ws_manager.disconnect(websocket)
    except Exception:
        await ws_manager.disconnect(websocket)


# Optional static serving of built Vite frontend when running FastAPI standalone
DIST_DIR = BACKEND_DIR.parent / "dist"
if DIST_DIR.exists():
    app.mount("/", StaticFiles(directory=str(DIST_DIR), html=True), name="frontend")
