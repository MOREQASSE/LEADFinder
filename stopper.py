# -*- coding: utf-8 -*-
"""LEADFinder Stop (compiled to LEADFinder-Stop.exe).

Signals the supervisor to stay down (quit sentinel), terminates the
launcher's whole process tree, falls back to freeing ports 8000/5173 if
needed, verifies everything is gone, and cleans up state files.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

APP_ROOT = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) \
    else Path(__file__).resolve().parent
LOG_DIR = APP_ROOT / "logs"
STATE_FILE = LOG_DIR / "app_state.json"
QUIT_SENTINEL = LOG_DIR / "quit.request"
PORTS = (8000, 5173)


def log(msg):
    print(f"[LEADFinder Stop] {msg}", flush=True)


def pid_alive(pid):
    if not pid:
        return False
    out = subprocess.run(["tasklist", "/FI", f"PID eq {pid}"], capture_output=True, text=True).stdout
    return str(pid) in out


def kill_tree(pid, force=True):
    if not pid:
        return
    args = ["taskkill", "/T", "/PID", str(pid)] + (["/F"] if force else [])
    subprocess.run(args, capture_output=True)


def listening_pids(port):
    out = subprocess.run(["netstat", "-ano", "-p", "tcp"], capture_output=True, text=True).stdout
    pids = set()
    for line in out.splitlines():
        if f":{port}" in line and "LISTENING" in line:
            parts = line.split()
            if parts and parts[-1].isdigit():
                pids.add(int(parts[-1]))
    return pids


def ports_free():
    return all(not listening_pids(p) for p in PORTS)


def main():
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    # 1. Tell the supervisor: do NOT restart the backend.
    try:
        QUIT_SENTINEL.write_text("stop requested")
    except Exception:
        pass

    # 2. Kill the launcher tree (covers backend + frontend + scheduler).
    launcher_pid = None
    if STATE_FILE.exists():
        try:
            launcher_pid = int(json.loads(STATE_FILE.read_text()).get("launcher_pid") or 0)
        except Exception:
            launcher_pid = None
    if launcher_pid and pid_alive(launcher_pid):
        log(f"Closing LEADFinder (pid {launcher_pid}) and all its processes...")
        kill_tree(launcher_pid, force=True)
    else:
        log("No running launcher found — checking ports directly...")

    # 3. Fallback: free our ports if anything survived.
    deadline = time.time() + 20
    while time.time() < deadline:
        if ports_free():
            break
        for port in PORTS:
            for pid in listening_pids(port):
                if pid != os.getpid():
                    log(f"Freeing port {port} (pid {pid})...")
                    kill_tree(pid, force=True)
        time.sleep(1)

    ok = ports_free()
    # 4. Clean state so the next launch starts fresh.
    for f in (STATE_FILE, QUIT_SENTINEL):
        try:
            if f.exists():
                f.unlink()
        except Exception:
            pass

    if ok:
        log("LEADFinder closed cleanly. No processes left behind.")
    else:
        log("WARNING: ports 8000/5173 still busy — some processes could not be closed.")
        time.sleep(3)
        return 1
    time.sleep(2)
    return 0


if __name__ == "__main__":
    sys.exit(main())
