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
    log_file = open(log_path, "ab")
    proc = None
    try:
        proc = subprocess.Popen(
            [sys.executable, "-m", "scrapers.platform_worker", platform_name, out_path],
            cwd=str(BACKEND_DIR),
            stdout=log_file,
            stderr=log_file,
        )
        try:
            proc.wait(timeout=timeout_s)
        except subprocess.TimeoutExpired:
            _kill_tree(proc)
            tail = _read_log_tail(log_path)
            return [], f"{platform_name} timed out after {timeout_s}s (killed). {tail}"
        # Parse result file if the worker got that far.
        try:
            with open(out_path, encoding="utf-8") as fh:
                payload = json.load(fh)
        except Exception:
            tail = _read_log_tail(log_path)
            return [], f"{platform_name} worker crashed (exit {proc.returncode}). {tail}"
        if payload.get("error"):
            return [], str(payload["error"])[:500]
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
