from contextlib import asynccontextmanager
import json
import os
import signal
import subprocess
import sys
import asyncio
import threading
import time
from pathlib import Path
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

from database import init_db
from routers import auth, leads, replies, settings, dashboard, ai_config, automation, portfolio, experience, bulk_email

_scheduler_proc: subprocess.Popen | None = None
_scheduler_stop = threading.Event()
_scheduler_log_fh = None


def _spawn_scheduler():
    """Spawn the scheduler worker with output to a log file (never an
    undrained PIPE — a full pipe blocks the worker's writes and hangs it)."""
    global _scheduler_proc, _scheduler_log_fh
    backend_dir = Path(__file__).resolve().parent
    logs_dir = backend_dir / "logs"
    logs_dir.mkdir(parents=True, exist_ok=True)
    if _scheduler_log_fh is None:
        _scheduler_log_fh = open(logs_dir / "scheduler.log", "ab")
    worker_path = backend_dir / "scrape_worker.py"
    _scheduler_proc = subprocess.Popen(
        [sys.executable, str(worker_path)],
        cwd=str(backend_dir),
        stdout=_scheduler_log_fh,
        stderr=_scheduler_log_fh,
    )
    print(f"[main] Scheduler worker started (pid={_scheduler_proc.pid})", flush=True)
    return _scheduler_proc


def _scheduler_monitor():
    """Respawn the scheduler worker if it dies, until shutdown."""
    while not _scheduler_stop.wait(5):
        try:
            if _scheduler_proc is None or _scheduler_proc.poll() is not None:
                print("[main] Scheduler worker died — respawning", flush=True)
                _spawn_scheduler()
        except Exception as e:
            print(f"[main] Scheduler monitor error: {e}", flush=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _scheduler_proc
    await init_db()
    _scheduler_stop.clear()
    _spawn_scheduler()
    threading.Thread(target=_scheduler_monitor, daemon=True, name="scheduler-monitor").start()
    yield
    _scheduler_stop.set()
    if _scheduler_proc and _scheduler_proc.poll() is None:
        if sys.platform == "win32":
            _scheduler_proc.kill()
        else:
            _scheduler_proc.terminate()
        try:
            _scheduler_proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            _scheduler_proc.kill()
            _scheduler_proc.wait()

app = FastAPI(title="Devaxio LEAD Finder", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://localhost:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(leads.router)
app.include_router(replies.router)
app.include_router(settings.router)
app.include_router(dashboard.router)
app.include_router(ai_config.router)
app.include_router(automation.router)
app.include_router(portfolio.router)
app.include_router(experience.router)
app.include_router(bulk_email.router)

@app.get("/api/health")
@app.get("/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}


_quit_started = False


def _quit_sequence():
    """Write the quit sentinel (supervisor stays down), ask uvicorn to shut
    down gracefully (lifespan stops the scheduler worker), and hard-kill the
    launcher tree only as a fallback if graceful shutdown stalls."""
    time.sleep(1.0)
    try:
        logs_dir = Path(__file__).resolve().parent.parent / "logs"
        logs_dir.mkdir(parents=True, exist_ok=True)
        (logs_dir / "quit.request").write_text("quit requested")
    except Exception:
        pass
    time.sleep(0.5)
    try:
        os.kill(os.getpid(), signal.SIGTERM)
    except Exception:
        pass
    time.sleep(8)
    # Fallback: still alive after graceful window — kill the whole tree.
    try:
        launcher_pid = os.environ.get("LEADFINDER_LAUNCHER_PID", "")
        if not launcher_pid:
            state = Path(__file__).resolve().parent.parent / "logs" / "app_state.json"
            if state.exists():
                launcher_pid = str(json.loads(state.read_text()).get("launcher_pid") or "")
        target = launcher_pid or str(os.getpid())
        if target:
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(target)],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass


@app.post("/api/system/quit")
async def quit_app(current_user=Depends(auth.get_current_user)):
    global _quit_started
    if _quit_started:
        return {"status": "quitting"}
    _quit_started = True
    threading.Thread(target=_quit_sequence, daemon=True, name="app-quit").start()
    return {"status": "quitting", "message": "LEADFinder is shutting down..."}
