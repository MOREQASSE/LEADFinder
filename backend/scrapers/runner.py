"""Run one platform scraper in a fresh subprocess.

Isolation contract: a scraper crash, OOM kill, hung browser, or DNS storm
inside the worker can never take down the API process. The parent enforces
a hard timeout, kills the whole process tree on expiry, and reads the
worker's JSON result file. Memory is freed when the worker exits.
"""
import asyncio
import json
import os
import subprocess
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
LOG_DIR = BACKEND_DIR / "logs"

# ── Windows Job Object (kill-on-close) ──────────────────────────────
# Each worker (and its Chromium children) is assigned to a job holding
# JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE. The parent keeps the job handle:
# when the handle closes — worker exit, runner kill, or parent death —
# Windows terminates the whole tree. No orphan browsers, ever.
_JOB_OBJECT_LIMIT_INFORMATION = 2  # JobObjectBasicLimitInformation
_JOB_LIMIT_KILL_ON_CLOSE = 0x2000


def _create_kill_on_close_job():
    """Windows-only. Returns a job handle or None if unavailable."""
    if sys.platform != "win32":
        return None
    try:
        import ctypes

        kernel32 = ctypes.windll.kernel32
        # Explicit signatures: without them ctypes truncates 64-bit
        # pointers/handles to 32-bit ints and the calls fail.
        kernel32.CreateJobObjectW.restype = ctypes.c_void_p
        kernel32.CreateJobObjectW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p]
        kernel32.SetInformationJobObject.restype = ctypes.c_int
        kernel32.SetInformationJobObject.argtypes = [
            ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_ulong,
        ]
        job = kernel32.CreateJobObjectW(None, None)
        if not job:
            return None
        # JOBOBJECT_EXTENDED_LIMIT_INFORMATION (class 9) wrapping the basic
        # limits; only LimitFlags is set — no memory/CPU caps.
        class _IO_COUNTERS(ctypes.Structure):
            _fields_ = [(n, ctypes.c_ulonglong) for n in (
                "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
                "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

        class _BASIC_LIMIT(ctypes.Structure):
            _fields_ = [
                ("PerProcessUserTimeLimit", ctypes.c_int64),
                ("PerSessionUserTimeLimit", ctypes.c_int64),
                ("LimitFlags", ctypes.c_ulong),
                ("MinimumWorkingSetSize", ctypes.c_size_t),
                ("MaximumWorkingSetSize", ctypes.c_size_t),
                ("ActiveProcessLimit", ctypes.c_ulong),
                ("Affinity", ctypes.c_size_t),
                ("PriorityClass", ctypes.c_ulong),
                ("SchedulingClass", ctypes.c_ulong),
            ]

        class _EXT_LIMIT(ctypes.Structure):
            _fields_ = [
                ("BasicLimitInformation", _BASIC_LIMIT),
                ("IoInfo", _IO_COUNTERS),
                ("ProcessMemoryLimit", ctypes.c_size_t),
                ("JobMemoryLimit", ctypes.c_size_t),
                ("PeakProcessMemoryUsed", ctypes.c_size_t),
                ("PeakJobMemoryUsed", ctypes.c_size_t),
            ]

        ext = _EXT_LIMIT()
        ext.BasicLimitInformation.LimitFlags = _JOB_LIMIT_KILL_ON_CLOSE
        ok = kernel32.SetInformationJobObject(
            job, 9, ctypes.byref(ext), ctypes.sizeof(ext)
        )
        if not ok:
            _close_handle(job)
            return None
        return job
    except Exception:
        return None


def _assign_to_job(job, pid) -> bool:
    if not job or sys.platform != "win32" or not pid:
        return False
    try:
        import ctypes

        kernel32 = ctypes.windll.kernel32
        kernel32.OpenProcess.restype = ctypes.c_void_p
        kernel32.OpenProcess.argtypes = [ctypes.c_ulong, ctypes.c_bool, ctypes.c_ulong]
        kernel32.AssignProcessToJobObject.restype = ctypes.c_int
        kernel32.AssignProcessToJobObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
        PROCESS_SET_QUOTA = 0x0100
        PROCESS_TERMINATE = 0x0001
        proc_handle = kernel32.OpenProcess(
            PROCESS_SET_QUOTA | PROCESS_TERMINATE, False, pid
        )
        if not proc_handle:
            return False
        try:
            return bool(kernel32.AssignProcessToJobObject(job, proc_handle))
        finally:
            _close_handle(proc_handle)
    except Exception:
        return False


def _close_handle(handle):
    if not handle:
        return
    try:
        import ctypes
        ctypes.windll.kernel32.CloseHandle(handle)
    except Exception:
        pass

# Worker-side scrape budget per platform (seconds); runner adds grace.
PLATFORM_TIMEOUTS = {
    "Indeed": 300,
    "LinkedIn": 300,
    "Joblia": 300,
    "Stagiaires": 240,
    "Google Alerts": 180,
}
DEFAULT_TIMEOUT = 180


class ScrapedResult:
    def __init__(self, leads=None, error=None):
        self.leads = leads or []
        self.error = error


# ── Live progress registry (polled by the Get Leads console) ─────────
# The worker's stdout lines are tailed here as they happen; each line is
# classified into a human stage. This is real work signal — which shard,
# how many candidates, which detail is being checked — not a fake spinner.
import re as _re
import threading as _threading

PROGRESS: dict = {}
_PROGRESS_LOCK = _threading.Lock()
_ANSI_RE = _re.compile(r"\x1b\[[0-9;]*m")


def _classify_stage(line: str, previous: str = "Working") -> str:
    low = line.lower()
    if "challenge" in low or "aborting run" in low or "blocked" in low:
        return "Blocked — skipping cleanly"
    if "kept" in low and "leads" in low:
        return "Finishing"
    if "candidates" in low or "unique jobs" in low or "entries before dedupe" in low:
        return "Candidates found"
    if "deep scanning" in low or "checking details" in low or "detail" in low:
        return "Checking details"
    if "error" in low or "failed" in low:
        return "Hit an error — continuing"
    if "searching" in low or "shard" in low or "scanning rest" in low or "sitemap" in low or "feed" in low:
        return "Searching"
    return previous


def _progress_update(platform: str, line: str = "", stage: str | None = None,
                     done: bool = False, error: str | None = None):
    clean = _ANSI_RE.sub("", line or "").strip()
    # Strip leading timestamps some scrapers prepend.
    clean = _re.sub(r"^\[[^\]]{8,40}\]\s*", "", clean)
    with _PROGRESS_LOCK:
        entry = PROGRESS.get(platform) or {
            "stage": "Starting", "message": "Worker launched",
            "started_at": time.time(), "updated_at": time.time(),
            "done": False, "error": None,
        }
        if entry.get("done") and stage is None:
            return  # late log lines must not overwrite the final state
        if clean:
            entry["message"] = clean[:110]
        entry["stage"] = stage or (_classify_stage(clean, entry["stage"]) if clean else entry["stage"])
        entry["updated_at"] = time.time()
        if done:
            entry["done"] = True
        if error is not None:
            entry["error"] = error
        PROGRESS[platform] = entry


def get_progress_snapshot() -> dict:
    with _PROGRESS_LOCK:
        return {k: dict(v) for k, v in PROGRESS.items()}


def _kill_tree(proc):
    try:
        proc.kill()
    except Exception:
        pass
    if sys.platform == "win32" and proc.pid:
        try:
            subprocess.run(
                ["taskkill", "/T", "/F", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15,
            )
        except Exception:
            pass
    try:
        proc.wait(timeout=10)
    except Exception:
        pass


def _read_log_tail(log_path, lines=4):
    try:
        text = Path(log_path).read_text(encoding="utf-8", errors="replace")
        tail = [ln.rstrip() for ln in text.splitlines() if ln.strip()]
        return " | ".join(tail[-lines:])[:500]
    except Exception:
        return ""


def _run_blocking(platform_name: str, timeout_s: int):
    """Blocking subprocess run (call via to_thread from async code)."""
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    log_path = LOG_DIR / f"platform_{platform_name.replace(' ', '_')}.log"
    out_fd, out_path = tempfile.mkstemp(prefix=f"scrape_{platform_name}_", suffix=".json")
    os.close(out_fd)
    log_file = open(log_path, "a", encoding="utf-8", errors="replace")
    proc = None
    reader = None
    job_handle = _create_kill_on_close_job()
    _progress_update(platform_name, "", stage="Starting", done=False, error=None)
    PROGRESS[platform_name]["started_at"] = time.time()
    try:
        proc = subprocess.Popen(
            [sys.executable, "-m", "scrapers.platform_worker", platform_name, out_path],
            cwd=str(BACKEND_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True, encoding="utf-8", errors="replace", bufsize=1,
        )
        if job_handle:
            _assign_to_job(job_handle, proc.pid)

        def _reader():
            try:
                for raw in proc.stdout:
                    try:
                        log_file.write(raw if raw.endswith("\n") else raw + "\n")
                        log_file.flush()
                    except Exception:
                        pass
                    _progress_update(platform_name, raw)
            except Exception:
                pass

        reader = _threading.Thread(target=_reader, daemon=True, name=f"progress-{platform_name}")
        reader.start()
        try:
            proc.wait(timeout=timeout_s)
        except subprocess.TimeoutExpired:
            _kill_tree(proc)
            _progress_update(platform_name, "", stage="Timed out", done=True,
                             error=f"Timed out after {timeout_s}s")
            tail = _read_log_tail(log_path)
            return [], f"{platform_name} timed out after {timeout_s}s (killed). {tail}"
        # Parse result file if the worker got that far.
        try:
            with open(out_path, encoding="utf-8") as fh:
                payload = json.load(fh)
        except Exception:
            tail = _read_log_tail(log_path)
            _progress_update(platform_name, "", stage="Failed", done=True,
                             error=f"Worker crashed (exit {proc.returncode})")
            return [], f"{platform_name} worker crashed (exit {proc.returncode}). {tail}"
        if payload.get("error"):
            _progress_update(platform_name, "", stage="Failed", done=True,
                             error=str(payload["error"])[:200])
            return [], str(payload["error"])[:500]
        _progress_update(platform_name, "", stage="Done", done=True,
                         error=None)
        PROGRESS[platform_name]["message"] = f"Kept {len(payload.get('leads', []))} leads"
        from scrapers.base import ScrapedLead
        leads = []
        for item in payload.get("leads", []):
            ts = item.get("timestamp")
            try:
                ts = datetime.fromisoformat(ts) if ts else None
            except Exception:
                ts = None
            leads.append(ScrapedLead(
                title=item.get("title", ""), platform=item.get("platform", platform_name),
                url=item.get("url", ""), timestamp=ts, author=item.get("author", ""),
                description=item.get("description", ""), budget_raw=item.get("budget_raw", ""),
                budget_min=item.get("budget_min"), budget_max=item.get("budget_max"),
                budget_currency=item.get("budget_currency", "USD"),
            ))
        return leads, None
    except Exception as e:
        return [], f"{platform_name} runner error: {e}"
    finally:
        if reader is not None:
            reader.join(timeout=3)
        # Closing the job handle kills any worker-tree survivors
        # (e.g. an orphaned Chromium from a hard-crashed worker).
        _close_handle(job_handle)
        try:
            log_file.close()
        except Exception:
            pass
        try:
            os.unlink(out_path)
        except Exception:
            pass


async def run_platform_isolated(platform_name: str, timeout_s: int | None = None) -> ScrapedResult:
    """Run a platform scraper isolated. Never raises; errors return in .error."""
    budget = timeout_s or (PLATFORM_TIMEOUTS.get(platform_name, DEFAULT_TIMEOUT) + 30)
    try:
        leads, error = await asyncio.to_thread(_run_blocking, platform_name, budget)
        return ScrapedResult(leads=leads, error=error)
    except Exception as e:
        return ScrapedResult(leads=[], error=f"{platform_name} runner error: {e}")
