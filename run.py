#!/usr/bin/env python3
"""LEADFinder launcher + backend supervisor.

- Starts the frontend (Vite) once.
- Starts the backend (uvicorn) and drains its stderr on a dedicated thread
  into the console and logs/backend.log — an undrained pipe would block the
  backend's log writes and hang it.
- If the backend exits unexpectedly, restarts it with backoff instead of
  leaving the app dead until a human notices.
"""
import subprocess
import sys
import os
import threading
import time
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT, "backend")
FRONTEND_DIR = os.path.join(ROOT, "frontend")
LOG_DIR = os.path.join(ROOT, "logs")
os.makedirs(LOG_DIR, exist_ok=True)
BACKEND_LOG = os.path.join(LOG_DIR, "backend.log")
QUIT_SENTINEL = os.path.join(LOG_DIR, "quit.request")

_shutdown = threading.Event()
_log_lock = threading.Lock()
_current_backend = None


def _log(msg):
    with _log_lock:
        print(msg, flush=True)


def _drain(stream, log_fh):
    try:
        for raw in stream:
            try:
                line = raw.decode(errors="replace").rstrip("\n")
            except Exception:
                continue
            with _log_lock:
                sys.stderr.write(line + "\n")
                sys.stderr.flush()
                try:
                    log_fh.write(line + "\n")
                    log_fh.flush()
                except Exception:
                    pass
    except Exception:
        pass


def _wait_healthy(proc, timeout_s=30):
    deadline = time.time() + timeout_s
    while time.time() < deadline and not _shutdown.is_set():
        if proc.poll() is not None:
            return False
        try:
            with urllib.request.urlopen("http://localhost:8000/api/health", timeout=2) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.5)
    return proc.poll() is None


def _spawn_backend(log_fh):
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"],
        cwd=BACKEND_DIR,
        stderr=subprocess.PIPE,
    )
    if proc.stderr:
        threading.Thread(target=_drain, args=(proc.stderr, log_fh), daemon=True).start()
    return proc


def supervise_backend():
    log_fh = open(BACKEND_LOG, "a", encoding="utf-8", buffering=1)
    backoff = 2
    restarts = 0
    global _current_backend
    while not _shutdown.is_set():
        started = time.time()
        proc = _spawn_backend(log_fh)
        _current_backend = proc
        _log(f"[supervisor] backend started (pid={proc.pid})")
        healthy = _wait_healthy(proc)
        if healthy and not _shutdown.is_set():
            _log("Devaxio LEAD Finder running! Backend: http://localhost:8000 Frontend: http://localhost:5173")
        proc.wait()
        if _shutdown.is_set():
            break
        if os.path.exists(QUIT_SENTINEL):
            _log("[supervisor] quit requested — staying down")
            _shutdown.set()
            break
        ran_for = time.time() - started
        if ran_for > 120:
            backoff = 2
            restarts = 0
        restarts += 1
        _log(f"[supervisor] backend exited (code={proc.returncode}, ran {ran_for:.0f}s) — restarting in {backoff}s (restart #{restarts})")
        _shutdown.wait(backoff)
        backoff = min(backoff * 2, 30)
    try:
        log_fh.close()
    except Exception:
        pass


def start_frontend():
    return subprocess.Popen(["npx", "vite", "--host"], cwd=FRONTEND_DIR, shell=True)


def main():
    frontend = start_frontend()
    supervisor = threading.Thread(target=supervise_backend, daemon=True, name="backend-supervisor")
    supervisor.start()
    try:
        while not _shutdown.is_set():
            if os.path.exists(QUIT_SENTINEL):
                _log("[supervisor] quit requested — shutting frontend down")
                _shutdown.set()
                break
            if frontend.poll() is not None:
                _log("[supervisor] frontend exited — restarting")
                frontend = start_frontend()
            _shutdown.wait(2)
    except KeyboardInterrupt:
        _log("\n[supervisor] shutting down...")
        _shutdown.set()
    finally:
        _shutdown.set()
        if _current_backend is not None and _current_backend.poll() is None:
            try:
                _current_backend.terminate()
            except Exception:
                pass
        for p in (frontend,):
            try:
                p.terminate()
            except Exception:
                pass
        # Backend child is terminated via its own process group on exit;
        # kill anything still listening on 8000 best-effort is left to the OS
        # process exit. Give the supervisor a moment to notice shutdown.
        supervisor.join(timeout=3)
        sys.exit(0)


if __name__ == "__main__":
    main()
