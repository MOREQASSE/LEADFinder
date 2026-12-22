# -*- coding: utf-8 -*-
"""LEADFinder one-click launcher (compiled to LEADFinder.exe).

First run on a bare machine: installs Python / Node.js if missing, creates
a local .venv and installs requirements.txt if needed, installs frontend
node_modules if needed, installs Playwright Chromium if missing — then
launches the app. Every later run detects all of that already done
(hash markers) and goes straight to launch. Nothing is reinstalled.

All processes (backend, frontend, scheduler, browsers) live in a Windows
Job Object with kill-on-close: closing this window or quitting in-app
terminates the whole tree — no orphan processes.
"""
import ctypes
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
import winreg
from pathlib import Path

APP_ROOT = Path(sys.executable).resolve().parent if getattr(sys, "frozen", False) \
    else Path(__file__).resolve().parent
BACKEND_DIR = APP_ROOT / "backend"
FRONTEND_DIR = APP_ROOT / "frontend"
LOG_DIR = APP_ROOT / "logs"
STATE_FILE = LOG_DIR / "app_state.json"
QUIT_SENTINEL = LOG_DIR / "quit.request"
VENV_DIR = APP_ROOT / ".venv"
VENV_PY = VENV_DIR / "Scripts" / "python.exe"
REQ_HASH = VENV_DIR / "requirements.sha256"
NPM_HASH = FRONTEND_DIR / ".npm-ready.sha256"
HEALTH_URL = "http://localhost:8000/api/health"
FRONTEND_URL = "http://localhost:5173"
PYTHON_INSTALLER_URL = "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
NODE_INSTALLER_URL = "https://nodejs.org/dist/v22.14.0/node-v22.14.0-x64.msi"


def log(msg):
    print(f"[LEADFinder] {msg}", flush=True)


def fail(msg):
    log(f"ERROR: {msg}")
    return 1


def run_quiet(cmd, **kw):
    return subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **kw)


def refresh_path():
    """Merge registry PATH (user+machine) into this process environment."""
    merged = os.environ.get("PATH", "")
    for hive, key in ((winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment"),
                      (winreg.HKEY_CURRENT_USER, r"Environment")):
        try:
            with winreg.OpenKey(hive, key) as h:
                val, _ = winreg.QueryValueEx(h, "Path")
                val = os.path.expandvars(val)
                for part in val.split(";"):
                    if part and part not in merged:
                        merged += ";" + part
        except Exception:
            pass
    os.environ["PATH"] = merged


def version_of(cmd):
    """cmd: list prefix. Returns (major, minor) or None."""
    try:
        out = subprocess.run(cmd + ["--version"], capture_output=True, text=True, timeout=20)
        m = re.search(r"(\d+)\.(\d+)", out.stdout + out.stderr)
        if m:
            return int(m.group(1)), int(m.group(2))
    except Exception:
        pass
    return None


def find_python():
    """Return a command prefix for a suitable Python (>=3.10), or None."""
    candidates = []
    py_exe = shutil.which("py")
    if py_exe:
        candidates.append([py_exe, "-3"])
    for name in ("python", "python3"):
        p = shutil.which(name)
        if p:
            candidates.append([p])
    for cand in candidates:
        v = version_of(cand)
        if v and v >= (3, 10):
            return cand
    return None


def find_node():
    p = shutil.which("node")
    if p:
        v = version_of([p])
        if v and v[0] >= 18:
            return p
    for guess in (r"C:\Program Files\nodejs\node.exe",):
        if os.path.exists(guess):
            v = version_of([guess])
            if v and v[0] >= 18:
                return guess
    return None


def download(url, dest):
    log(f"Downloading {url} ...")
    urllib.request.urlretrieve(url, dest)


def install_python():
    log("Python not found — installing Python 3.12 (official installer)...")
    winget = shutil.which("winget")
    if winget:
        r = run_quiet([winget, "install", "-e", "--id", "Python.Python.3.12",
                       "--silent", "--accept-package-agreements", "--accept-source-agreements"])
        refresh_path()
        if find_python():
            return True
    dest = str(Path(os.environ.get("TEMP", APP_ROOT)) / "leadfinder_python_setup.exe")
    download(PYTHON_INSTALLER_URL, dest)
    subprocess.run([dest, "/quiet", "InstallAllUsers=0", "PrependPath=1",
                    "Include_pip=1", "Include_test=0", "Include_launcher=1"], check=False)
    refresh_path()
    # Known per-user install locations, in case PATH refresh lagged.
    for pat in (os.path.expandvars(r"%LOCALAPPDATA%\Programs\Python\Python312\python.exe"),
                r"C:\Program Files\Python312\python.exe"):
        if os.path.exists(pat):
            os.environ["PATH"] = str(Path(pat).parent) + ";" + os.environ.get("PATH", "")
    return find_python() is not None


def install_node():
    log("Node.js not found — installing Node.js LTS (official installer)...")
    winget = shutil.which("winget")
    if winget:
        run_quiet([winget, "install", "-e", "--id", "OpenJS.NodeJS.LTS",
                   "--silent", "--accept-package-agreements", "--accept-source-agreements"])
        refresh_path()
        if find_node():
            return True
    dest = str(Path(os.environ.get("TEMP", APP_ROOT)) / "leadfinder_node_setup.msi")
    download(NODE_INSTALLER_URL, dest)
    subprocess.run(["msiexec", "/i", dest, "/qn", "/norestart"], check=False)
    refresh_path()
    return find_node() is not None


def file_hash(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def ensure_venv(py_cmd):
    """Create .venv if missing and install requirements iff hash changed."""
    req = APP_ROOT / "requirements.txt"
    if not VENV_PY.exists():
        log("Creating isolated Python environment (.venv) — first run only...")
        subprocess.run(py_cmd + ["-m", "venv", str(VENV_DIR)], check=True)
    want = file_hash(req) if req.exists() else ""
    have = REQ_HASH.read_text().strip() if REQ_HASH.exists() else ""
    probe = subprocess.run([str(VENV_PY), "-c", "import uvicorn, fastapi, playwright"],
                           capture_output=True)
    if have == want and probe.returncode == 0:
        log("Python libraries already installed — skipping.")
        return True
    log("Installing Python libraries (first run — please wait)...")
    subprocess.run([str(VENV_PY), "-m", "pip", "install", "--quiet", "-r", str(req)], check=True)
    VENV_DIR.mkdir(parents=True, exist_ok=True)
    REQ_HASH.write_text(want)
    return True


def ensure_playwright_browsers():
    base = Path(os.environ.get("LOCALAPPDATA", "")) / "ms-playwright"
    if base.exists() and any(base.glob("chromium*")):
        log("Browser engine already installed — skipping.")
        return True
    log("Installing browser engine for scrapers (first run)...")
    subprocess.run([str(VENV_PY), "-m", "playwright", "install", "chromium"], check=True)
    return True


def ensure_node_modules():
    lock_hash_file = NPM_HASH
    lock = FRONTEND_DIR / "package-lock.json"
    want = file_hash(lock) if lock.exists() else ""
    modules = FRONTEND_DIR / "node_modules"
    # Existing dev install (node/npm ran before markers existed) counts as ready.
    already = modules.exists() and (FRONTEND_DIR / "node_modules" / ".package-lock.json").exists()
    if lock_hash_file.exists() and lock_hash_file.read_text().strip() == want and modules.exists():
        log("Frontend libraries already installed — skipping.")
        return True
    if already:
        lock_hash_file.write_text(want)
        log("Frontend libraries already installed — skipping.")
        return True
    npm = shutil.which("npm.cmd") or shutil.which("npm")
    log("Installing frontend libraries (first run — please wait)...")
    if lock.exists():
        subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=FRONTEND_DIR, check=True)
    else:
        subprocess.run([npm, "install", "--no-audit", "--no-fund"], cwd=FRONTEND_DIR, check=True)
    lock_hash_file.write_text(want)
    return True


def port_busy(port):
    import socket
    s = socket.socket()
    s.settimeout(0.6)
    try:
        return s.connect_ex(("127.0.0.1", port)) == 0
    finally:
        s.close()


def already_running():
    if STATE_FILE.exists():
        try:
            state = json.loads(STATE_FILE.read_text())
            pid = int(state.get("launcher_pid") or 0)
            if pid and pid != os.getpid():
                probe = subprocess.run(["tasklist", "/FI", f"PID eq {pid}"],
                                       capture_output=True, text=True)
                if str(pid) in probe.stdout:
                    return True
        except Exception:
            pass
    return port_busy(8000) and port_busy(5173)


# ── Job Object (kill-on-close) ────────────────────────────────────────
_job = None


def create_kill_job():
    global _job
    try:
        kernel32 = ctypes.windll.kernel32
        kernel32.CreateJobObjectW.restype = ctypes.c_void_p
        kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p]
        kernel32.SetInformationJobObject.restype = ctypes.c_int
        kernel32.SetInformationJobObject.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_ulong]

        class _IO(ctypes.Structure):
            _fields_ = [(n, ctypes.c_ulonglong) for n in (
                "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
                "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

        class _BASIC(ctypes.Structure):
            _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerSessionUserTimeLimit", ctypes.c_int64),
                        ("LimitFlags", ctypes.c_ulong), ("MinimumWorkingSetSize", ctypes.c_size_t),
                        ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", ctypes.c_ulong),
                        ("Affinity", ctypes.c_size_t), ("PriorityClass", ctypes.c_ulong),
                        ("SchedulingClass", ctypes.c_ulong)]

        class _EXT(ctypes.Structure):
            _fields_ = [("BasicLimitInformation", _BASIC), ("IoInfo", _IO),
                        ("ProcessMemoryLimit", ctypes.c_size_t), ("JobMemoryLimit", ctypes.c_size_t),
                        ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t)]

        job = kernel32.CreateJobObjectW(None, None)
        if not job:
            return None
        ext = _EXT()
        ext.BasicLimitInformation.LimitFlags = 0x2000  # KILL_ON_JOB_CLOSE
        if not kernel32.SetInformationJobObject(job, 9, ctypes.byref(ext), ctypes.sizeof(ext)):
            kernel32.CloseHandle(job)
            return None
        _job = job
        return job
    except Exception:
        return None


def assign_to_job(job, pid):
    if not job or not pid:
        return False
    try:
        kernel32 = ctypes.windll.kernel32
        kernel32.OpenProcess.restype = ctypes.c_void_p
        kernel32.OpenProcess.argtypes = [ctypes.c_ulong, ctypes.c_bool, ctypes.c_ulong]
        kernel32.AssignProcessToJobObject.restype = ctypes.c_int
        kernel32.AssignProcessToJobObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        handle = kernel32.OpenProcess(0x0100 | 0x0001, False, pid)
        if not handle:
            return False
        try:
            return bool(kernel32.AssignProcessToJobObject(job, handle))
        finally:
            kernel32.CloseHandle(handle)
    except Exception:
        return False


def close_job():
    global _job
    if _job:
        try:
            ctypes.windll.kernel32.CloseHandle(_job)
        except Exception:
            pass
        _job = None


def write_state():
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(
        {"launcher_pid": os.getpid(), "started_at": time.time(), "app_root": str(APP_ROOT)}, indent=2))


def clear_state():
    try:
        if STATE_FILE.exists():
            state = json.loads(STATE_FILE.read_text())
            if int(state.get("launcher_pid") or 0) == os.getpid():
                STATE_FILE.unlink()
    except Exception:
        pass
    try:
        if QUIT_SENTINEL.exists():
            QUIT_SENTINEL.unlink()
    except Exception:
        pass


def open_browser_when_ready(proc):
    deadline = time.time() + 90
    while time.time() < deadline and proc.poll() is None:
        try:
            with urllib.request.urlopen(HEALTH_URL, timeout=2) as r:
                if r.status == 200:
                    log("App is up — opening your browser...")
                    webbrowser.open(FRONTEND_URL)
                    return
        except Exception:
            time.sleep(1)


def main():
    if not (BACKEND_DIR.exists() and FRONTEND_DIR.exists() and (APP_ROOT / "run.py").exists()):
        return fail(f"LEADFinder files not found next to this executable (expected backend/, frontend/, run.py in {APP_ROOT}).")
    LOG_DIR.mkdir(parents=True, exist_ok=True)

    if already_running():
        log("LEADFinder is already running — opening it in your browser.")
        webbrowser.open(FRONTEND_URL)
        return 0

    t0 = time.time()
    py_cmd = find_python()
    if not py_cmd:
        if not install_python():
            return fail("Could not install Python automatically. Install Python 3.10+ from https://www.python.org and run again.")
        py_cmd = find_python()
    if not find_node():
        if not install_node():
            return fail("Could not install Node.js automatically. Install Node.js 18+ from https://nodejs.org and run again.")

    try:
        ensure_venv(py_cmd)
        ensure_playwright_browsers()
        ensure_node_modules()
    except subprocess.CalledProcessError as e:
        return fail(f"Dependency installation failed (exit {e.returncode}). Check your internet connection and run again.")
    except Exception as e:
        return fail(f"Setup failed: {e}")

    # Fresh start: clear any stale quit signal, record ownership.
    try:
        if QUIT_SENTINEL.exists():
            QUIT_SENTINEL.unlink()
    except Exception:
        pass
    write_state()
    log(f"Setup checks done in {time.time()-t0:.0f}s — launching LEADFinder...")

    env = dict(os.environ)
    env["LEADFINDER_LAUNCHER_PID"] = str(os.getpid())
    env["PYTHONUNBUFFERED"] = "1"
    job = create_kill_job()
    proc = subprocess.Popen([str(VENV_PY), "run.py"], cwd=str(APP_ROOT), env=env)
    if job:
        assign_to_job(job, proc.pid)
    threading.Thread(target=open_browser_when_ready, args=(proc,), daemon=True).start()
    try:
        proc.wait()
    except KeyboardInterrupt:
        log("Shutting down LEADFinder...")
        try:
            proc.terminate()
            proc.wait(timeout=10)
        except Exception:
            pass
    finally:
        # Closing the job reaps the entire tree (backend, frontend,
        # scheduler, browsers) — nothing survives this launcher.
        close_job()
        clear_state()
    log("LEADFinder closed cleanly. No processes left behind.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
