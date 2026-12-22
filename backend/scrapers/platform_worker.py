"""One-platform scrape worker. Usage:
    python -m scrapers.platform_worker <PlatformName> <output_json_path>
Writes {"platform": ..., "leads": [...], "error": ...} to the output path
and exits. Run by scrapers.runner in a fresh subprocess per platform run.
"""
import asyncio
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

WORKER_TIMEOUTS = {
    "Indeed": 280,
    "LinkedIn": 280,
    "Joblia": 280,
    "Stagiaires": 220,
    "Google Alerts": 160,
}
DEFAULT_TIMEOUT = 160

SCRAPER_MAP = {}


def _load_map():
    from scrapers.reddit import RedditScraper
    from scrapers.craigslist import CraigslistScraper
    from scrapers.mastodon import MastodonScraper
    from scrapers.indeed import IndeedScraper
    from scrapers.hackernews import HackerNewsScraper
    from scrapers.google_alerts import GoogleAlertsScraper
    from scrapers.linkedin import LinkedInScraper
    from scrapers.lionbridge import LionbridgeScraper
    from scrapers.joblia import JobliaScraper
    from scrapers.stagiaires import StagiairesScraper
    from scrapers.remoteok import RemoteOKScraper
    from scrapers.remotive import RemotiveScraper
    from scrapers.weworkremotely import WeWorkRemotelyScraper
    from scrapers.rekrute import RekruteScraper
    from scrapers.anapec import AnapecScraper
    return {
        "Reddit": RedditScraper, "Craigslist": CraigslistScraper,
        "Mastodon": MastodonScraper, "Indeed": IndeedScraper,
        "HackerNews": HackerNewsScraper, "Google Alerts": GoogleAlertsScraper,
        "LinkedIn": LinkedInScraper, "Lionbridge": LionbridgeScraper,
        "Joblia": JobliaScraper, "Stagiaires": StagiairesScraper,
        "RemoteOK": RemoteOKScraper, "Remotive": RemotiveScraper,
        "WeWorkRemotely": WeWorkRemotelyScraper, "Rekrute": RekruteScraper,
        "ANAPEC": AnapecScraper,
    }


async def _main(platform_name: str) -> dict:
    from database import async_session, init_db
    await init_db()
    scraper_cls = _load_map().get(platform_name)
    if scraper_cls is None:
        return {"platform": platform_name, "leads": [], "error": f"Unknown platform {platform_name!r}"}
    timeout_s = WORKER_TIMEOUTS.get(platform_name, DEFAULT_TIMEOUT)
    try:
        async with async_session() as db:
            scraper = scraper_cls(db)
            leads = await asyncio.wait_for(scraper.scrape(), timeout=timeout_s)
    except asyncio.TimeoutError:
        return {"platform": platform_name, "leads": [], "error": f"{platform_name} exceeded {timeout_s}s worker budget"}
    except Exception as e:
        return {"platform": platform_name, "leads": [], "error": f"{type(e).__name__}: {e}"}
    serialized = []
    for lead in leads or []:
        ts = getattr(lead, "timestamp", None)
        serialized.append({
            "title": lead.title, "platform": lead.platform, "url": lead.url,
            "timestamp": ts.isoformat() if ts else None,
            "author": lead.author or "", "description": lead.description or "",
            "budget_raw": lead.budget_raw or "", "budget_min": lead.budget_min,
            "budget_max": lead.budget_max, "budget_currency": lead.budget_currency or "USD",
        })
    return {"platform": platform_name, "leads": serialized, "error": None}


def main():
    # Line-buffered output: the hard os._exit below would otherwise discard
    # everything still sitting in Python's stdout buffer (platform logs).
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(line_buffering=True)
        except Exception:
            pass
    if len(sys.argv) != 3:
        print("usage: platform_worker <PlatformName> <output_json_path>", file=sys.stderr)
        sys.exit(2)
    platform_name, out_path = sys.argv[1], sys.argv[2]
    try:
        payload = asyncio.run(_main(platform_name))
    except Exception as e:
        payload = {"platform": platform_name, "leads": [], "error": f"worker crash: {type(e).__name__}: {e}"}
    tmp_path = out_path + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False)
    os.replace(tmp_path, out_path)
    # Hard exit: stray browser threads (e.g. scraper deadline threads) die
    # with the process instead of lingering in a long-lived parent.
    os._exit(0)


if __name__ == "__main__":
    main()
