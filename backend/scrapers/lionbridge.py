import asyncio
import random
import sys
import threading
from datetime import datetime
from urllib.parse import urljoin

from scrapers.base import BaseScraper, ScrapedLead, passes_domain_gate

try:
    from playwright_stealth import stealth_async
    _STEALTH_AVAILABLE = True
except ImportError:
    _STEALTH_AVAILABLE = False

_BASE_URL = "https://lionbridge.darwinbox.com/ms/candidatev2/main/careers"
_ALL_JOBS_URL = f"{_BASE_URL}/allJobs"
_JOB_DETAIL_URL = f"{_BASE_URL}/jobDetails"

_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
_VIEWPORT = {"width": 1280, "height": 800}


async def _random_delay(lo: float = 1.0, hi: float = 3.0) -> None:
    await asyncio.sleep(random.uniform(lo, hi))


class LionbridgeScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Lionbridge"

    async def scrape(self) -> list[ScrapedLead]:
        leads_result: list[ScrapedLead] = []
        error_result: list[Exception | None] = [None]

        base_keywords = await self._get_keywords()
        if not base_keywords:
            base_keywords = ["web developer"]
        keywords = await self._get_mode_keywords(base_keywords)
        is_custom = await self._has_custom_keywords()
        gate_terms = [k.strip().lower() for k in base_keywords if k.strip()] if is_custom else keywords
        search_keyword = keywords[0] if keywords else "web developer"

        remote_only = False
        if self.db:
            try:
                from utils.settings_loader import get_setting
                val = await get_setting(self.db, "lionbridge_remote_only", "")
                remote_only = val == "1"
            except Exception:
                pass

        def run_in_thread(remote=remote_only):
            try:
                if sys.platform == "win32":
                    asyncio.set_event_loop_policy(
                        asyncio.WindowsProactorEventLoopPolicy()
                    )

                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)

                async def internal_scrape() -> list[ScrapedLead]:
                    from playwright.async_api import async_playwright

                    leads: list[ScrapedLead] = []

                    async with async_playwright() as p:
                        browser = await p.chromium.launch(headless=True)
                        context = await browser.new_context(
                            user_agent=_USER_AGENT,
                            viewport=_VIEWPORT,
                        )
                        page = await context.new_page()

                        if _STEALTH_AVAILABLE:
                            await stealth_async(page)

                        try:
                            await page.goto(
                                _ALL_JOBS_URL,
                                wait_until="domcontentloaded",
                                timeout=30_000,
                            )
                            await _random_delay(2, 4)

                            try:
                                await page.wait_for_selector(
                                    ".job-tile, ui-job-tile",
                                    timeout=15_000,
                                )
                            except Exception:
                                print("Lionbridge: no job tiles found")
                                await browser.close()
                                return []

                            # Keyword search: the box is a combobox WITHOUT a
                            # placeholder (role=textbox never matches it).
                            search_ok = False
                            try:
                                box = page.get_by_role("combobox").first
                                if await box.count() == 0:
                                    box = page.locator("input[type='text']").first
                                await box.wait_for(timeout=5_000)
                                await box.click()
                                await _random_delay(0.5, 1)
                                await box.fill(search_keyword)
                                await page.keyboard.press("Enter")
                                await _random_delay(2, 3)
                                search_ok = True
                            except Exception:
                                print("Lionbridge: search box not found, filtering client-side")

                            # NOTE: no UI remote filter — Darwinbox exposes it
                            # inconsistently. Filter by location text instead.
                            # NOTE: no detail-page visits — detail pages render
                            # as a JS shell headless; tiles carry everything.

                            job_tiles = await page.query_selector_all(
                                ".job-tile, ui-job-tile"
                            )
                            if not job_tiles:
                                print("Lionbridge: no job tiles after search")
                                await browser.close()
                                return []

                            seen_urls: set[str] = set()
                            for tile in job_tiles:
                                try:
                                    link_el = await tile.query_selector("a[href*='jobDetails']")
                                    if not link_el:
                                        link_el = await tile.query_selector("a")
                                    if not link_el:
                                        continue

                                    href = await link_el.get_attribute("href") or ""
                                    job_url = urljoin(_ALL_JOBS_URL, href)
                                    if job_url in seen_urls:
                                        continue
                                    seen_urls.add(job_url)

                                    title_el = await tile.query_selector(".job-title, h3, h4")
                                    title = (
                                        (await title_el.inner_text()).strip()
                                        if title_el else ""
                                    )
                                    if not title:
                                        continue

                                    # Location / experience / mode live in
                                    # .sub-section spans (no department on tiles).
                                    meta_lines: list[str] = []
                                    for span in await tile.query_selector_all(".sub-section span"):
                                        try:
                                            t = (await span.inner_text()).strip()
                                            if t:
                                                meta_lines.append(t)
                                        except Exception:
                                            continue
                                    location = meta_lines[0] if meta_lines else ""

                                    if remote and "remote" not in location.lower():
                                        continue

                                    # Description = tile text minus the
                                    # structured lines (title/meta/CTA).
                                    tile_text = (await tile.inner_text()) or ""
                                    drop = {title, *meta_lines, "View and Apply", "View & Apply"}
                                    desc_parts = [
                                        ln.strip() for ln in tile_text.split("\n")
                                        if ln.strip() and ln.strip() not in drop
                                    ]
                                    description = "\n".join(desc_parts)[:1500]
                                    if location:
                                        description = f"Location: {location}\n\n{description}"

                                    # Domain gate (the list search may or may
                                    # not have applied) — same standard as the
                                    # other board scrapers.
                                    if not passes_domain_gate(title, f"{location} {description}", gate_terms, is_custom):
                                        continue

                                    leads.append(
                                        ScrapedLead(
                                            title=title,
                                            platform="Lionbridge",
                                            url=job_url,
                                            timestamp=datetime.utcnow(),
                                            author="Lionbridge",
                                            description=description.strip(),
                                        )
                                    )
                                except Exception:
                                    continue

                            print(f"Lionbridge: kept {len(leads)} leads (search_applied={search_ok})")

                        except Exception as e:
                            print(f"Lionbridge: scrape error: {e}")
                        finally:
                            await browser.close()

                    return leads

                leads_result.extend(loop.run_until_complete(internal_scrape()))
                loop.close()
            except Exception as e:
                print(f"Lionbridge: thread error: {e}")
                error_result[0] = e

        thread = threading.Thread(target=run_in_thread)
        thread.start()
        # Hard deadline: the worker thread can't be cancelled, so stop waiting
        # eventually instead of hanging the whole scrape on one platform.
        import time as _time
        deadline = _time.time() + 600
        while thread.is_alive():
            if _time.time() > deadline:
                print("Lionbridge: exceeded 600s budget, returning partial results")
                break
            await asyncio.sleep(0.5)

        return leads_result
