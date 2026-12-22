"""Indeed scraper (Playwright) — brought to the same standard as the other
board scrapers (Joblia/Stagiaires/RemoteOK/Remotive/WWR/Rekrute):

* preset-bound gates: card-level AND full-description-level
  ``passes_domain_gate`` on the user's preset terms (custom presets use
  preset terms only; the board carries the mode, the preset carries the
  domain), token-aware excludes via ``_term_in``
* clean-network behavior: Cloudflare challenge pages are detected and
  skipped — challenge text is NEVER stored as a lead (the old version's
  main defect). From a flagged egress IP this correctly returns []
* regional host: ``ma.indeed.com`` when the configured country is Morocco,
  canonical ``viewjob?jk=`` URLs (sponsored /pagead/clk links rot)
* mode type gate: internship scout requires internship-titled roles
  (plus Indeed's ``jt=internship`` filter); job hunter rejects them
* in-run title+company dedupe, DB URL dedupe (canonical and utm forms),
  detail cap via ``indeed_max_details`` setting
* stealth via the installed playwright-stealth 2.x API
  (``Stealth().apply_stealth_async``), optional persistent profile
  (``indeed_persistent=1``) and proxy (``indeed_proxy``) settings for
  networks where Indeed challenges fresh headless contexts
"""
import asyncio
import random
import re
import sys
import threading
import time
from datetime import datetime
from urllib.parse import urlencode, urlparse, urlunparse, parse_qs, urljoin

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate,
    title_looks_internship, domain_token_counts, _rank_gate_terms,
    _rotated_slice, is_connection_error,
)
from scrapers.jobposting import looks_like_challenge
from sqlalchemy import select

_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
_VIEWPORT = {"width": 1280, "height": 800}


def _canonical_job_url(href: str, host: str) -> str:
    """Turn card hrefs (sponsored /pagead/clk or /rc/clk redirects that rot)
    into stable canonical job URLs when a jobkey is present."""
    if not href:
        return ""
    if href.startswith("/"):
        parsed = urlparse(href)
        qs = parse_qs(parsed.query, keep_blank_values=True)
        jk = (qs.get("jk") or [None])[0]
        if jk:
            return f"https://{host}/viewjob?jk={jk}"
        return f"https://{host}{href}"
    if href.startswith("http"):
        # Absolute clk/pagead links: extract jk when present.
        parsed = urlparse(href)
        qs = parse_qs(parsed.query, keep_blank_values=True)
        jk = (qs.get("jk") or [None])[0]
        if jk and ("/pagead/clk" in parsed.path or "/rc/clk" in parsed.path):
            return f"https://{host}/viewjob?jk={jk}"
        return href
    return urljoin(f"https://{host}/", href)


def _parse_salary(text: str):
    """Extract (budget_min, budget_max) numbers from a salary string.
    Thousand-separator spaces ("10 000") are removed first — splitting on
    them produced (10, 0) for "MAD 10 000 - 15 000"."""
    if not text:
        return None, None
    compact = re.sub(r"(\d)\s(\d{3}\b)", r"\1\2", str(text))
    compact = re.sub(r"(\d)\s(\d{3}\b)", r"\1\2", compact)
    numbers = re.findall(r"\d[\d,]*(?:\.\d+)?", compact)
    cleaned = []
    for n in numbers:
        try:
            cleaned.append(float(n.replace(",", "")))
        except ValueError:
            continue
    if not cleaned:
        return None, None
    if len(cleaned) == 1:
        return cleaned[0], None
    return cleaned[0], cleaned[-1]


def _salary_currency(text: str) -> str:
    low = fold_text(text or "")
    if "mad" in low or "dh" in low or "dirham" in low:
        return "MAD"
    return "USD"


def _add_utm(url: str) -> str:
    parsed = urlparse(url)
    qs = parse_qs(parsed.query, keep_blank_values=True)
    qs["utm_source"] = ["leadfinder"]
    new_query = urlencode({k: v[0] for k, v in qs.items()})
    return urlunparse(parsed._replace(query=new_query))


async def _random_delay(lo: float = 1.0, hi: float = 3.0) -> None:
    await asyncio.sleep(random.uniform(lo, hi))


async def _apply_stealth(page) -> None:
    """playwright-stealth 2.x API with fallback to the legacy function."""
    try:
        from playwright_stealth import Stealth
        await Stealth().apply_stealth_async(page)
        return
    except Exception:
        pass
    try:
        from playwright_stealth import stealth_async
        await stealth_async(page)
    except Exception:
        pass


_CHALLENGE_TITLES = ("security check", "un instant", "just a moment", "attention required")


async def _page_is_challenge(page) -> bool:
    """Title/body-based challenge detection (markers sit beyond the first
    4k of HTML head markup, so content() slicing misses them)."""
    try:
        title = (await page.title() or "").lower()
        if any(m in title for m in _CHALLENGE_TITLES):
            return True
        body = await page.inner_text("body")
        return looks_like_challenge(body[:3000])
    except Exception:
        return False


class IndeedScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Indeed"

    async def _build_search(self):
        base_keywords = await self._get_keywords(
            "web developer,software engineer,frontend developer,network engineer"
        )
        is_custom = await self._has_custom_keywords()
        if is_custom:
            gate_terms = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            gate_terms = await self._get_mode_keywords(base_keywords)
        if not gate_terms:
            gate_terms = ["web developer", "software engineer", "frontend developer"]
        exclude_terms = await self._get_mode_exclude(await self._get_exclude("free,cheap"))
        geo = await self._get_geo_context()
        location = geo.get("location", "") or ""
        mode = await self._get_mode()
        loc_fold = fold_text(location)
        host = "ma.indeed.com" if any(x in loc_fold for x in ("morocco", "maroc")) else "www.indeed.com"
        # Partitioned coverage: rank terms by specificity and rotate a slice
        # each run (previously only the first 3 terms were ever searched).
        # Pagination via &start= offsets (10-step; overlaps dedupe safely).
        max_queries = await self._int_setting("indeed_max_queries", 6, 1, 20)
        pages_per_query = await self._int_setting("indeed_pages_per_query", 2, 1, 4)
        cursor = 0
        if self.db:
            try:
                from utils.settings_loader import get_setting
                cursor = int(await get_setting(self.db, "indeed_query_cursor", "0") or 0)
            except Exception:
                cursor = 0
        ranked = _rank_gate_terms(gate_terms)
        queries = _rotated_slice(ranked, cursor, max_queries)
        if self.db and queries:
            await self._save_setting("indeed_query_cursor", str(cursor + len(queries)))
        urls = []
        for kw in queries:
            for page_idx in range(pages_per_query):
                params = {"q": kw, "fromage": "30" if mode == "internship_scout" else "14"}
                if location:
                    params["l"] = location
                if mode == "internship_scout":
                    params["jt"] = "internship"
                if host == "ma.indeed.com":
                    params["hl"] = "fr"
                if page_idx:
                    params["start"] = str(page_idx * 10)
                urls.append((f"https://{host}/jobs?{urlencode(params)}", kw))
        return urls, gate_terms, exclude_terms, mode, host

    @staticmethod
    async def _extract_cards(page) -> list:
        cards = await page.query_selector_all("div.job_seen_beacon")
        if not cards:
            cards = await page.query_selector_all("td.resultContent")
        results = []
        for card in cards:
            try:
                title_el = await card.query_selector(
                    "a.jcs-JobTitle, a[id^='job_'], a[role='button']"
                )
                if not title_el:
                    continue
                title_span = await title_el.query_selector("span")
                title = (
                    (await title_span.inner_text()).strip()
                    if title_span else (await title_el.inner_text()).strip()
                )
                href = await title_el.get_attribute("href") or ""
                company_el = await card.query_selector("[data-testid='company-name']")
                company = (await company_el.inner_text()).strip() if company_el else ""
                loc_el = await card.query_selector("[data-testid='text-location']")
                location = (await loc_el.inner_text()).strip() if loc_el else ""
                salary_el = await card.query_selector(
                    "[data-testid='attribute_snippet'], "
                    "[data-testid='attribute_snippet_text'], "
                    "div.salary-snippet, div.metadata"
                )
                salary_text = (await salary_el.inner_text()).strip() if salary_el else ""
                results.append({
                    "title": title,
                    "href": href,
                    "company": company,
                    "location": location,
                    "salary_text": salary_text,
                })
            except Exception:
                continue
        return results

    @staticmethod
    async def _fetch_description(page, url: str) -> str:
        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=20_000)
            await _random_delay(2, 4)
            desc_selectors = [
                "#jobDescriptionText",
                "[data-testid='jobDescriptionText']",
                "div.jobsearch-jobDescriptionText",
                "div.job-description",
                "div#JobDescription",
            ]
            for sel in desc_selectors:
                desc_el = await page.query_selector(sel)
                if desc_el:
                    text = (await desc_el.inner_text()).strip()
                    if text and len(text) > 30 and not looks_like_challenge(text):
                        return text
            body_text = await page.inner_text("body")
            if body_text and len(body_text) > 200 and not looks_like_challenge(body_text):
                return body_text[:2000]
            if body_text:
                print("Indeed: detail page is a bot-wall challenge, dropping description")
        except Exception as e:
            print(f"Indeed: description fetch error for {url}: {e}")
        return ""

    async def scrape(self) -> list[ScrapedLead]:
        leads_result: list[ScrapedLead] = []
        error_result: list[Exception | None] = [None]

        search_urls, gate_terms, exclude_terms, mode, host = await self._build_search()
        used_keywords = [kw for _, kw in search_urls]
        is_custom = await self._has_custom_keywords()
        existing_urls = await self._existing_urls("Indeed")
        max_details = await self._int_setting("indeed_max_details", 15, 1, 50)
        seen_cache = await self._load_seen_dict("indeed_seen_jobs")
        seen_new: list = []

        def run_in_thread():
            try:
                if sys.platform == "win32":
                    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())
                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)

                async def internal_scrape() -> list[ScrapedLead]:
                    leads: list[ScrapedLead] = []
                    from playwright.async_api import async_playwright
                    from pathlib import Path

                    headless = True
                    proxy = None
                    persistent = False
                    if self.db:
                        try:
                            from utils.settings_loader import get_setting
                            headless = (await get_setting(self.db, "indeed_headless", "1") or "1") != "0"
                            proxy = (await get_setting(self.db, "indeed_proxy", "") or "").strip() or None
                            persistent = (await get_setting(self.db, "indeed_persistent", "0") or "0") == "1"
                        except Exception:
                            pass

                    proxy_cfg = {"server": proxy} if proxy else None
                    locale = "fr-FR" if host == "ma.indeed.com" else "en-US"
                    tz = "Africa/Casablanca" if host == "ma.indeed.com" else None

                    async with async_playwright() as p:
                        ctx = None
                        browser = None
                        try:
                            if persistent:
                                profile_dir = str(Path(__file__).resolve().parent.parent / "indeed_profile")
                                ctx = await p.chromium.launch_persistent_context(
                                    profile_dir, headless=headless,
                                    user_agent=_USER_AGENT, viewport=_VIEWPORT,
                                    locale=locale, timezone_id=tz, proxy=proxy_cfg,
                                )
                            else:
                                browser = await p.chromium.launch(
                                    headless=headless,
                                    proxy=proxy_cfg,
                                    args=["--disable-blink-features=AutomationControlled"],
                                )
                                ctx = await browser.new_context(
                                    user_agent=_USER_AGENT, viewport=_VIEWPORT,
                                    locale=locale, timezone_id=tz, proxy=proxy_cfg,
                                )
                            async def _route_handler(route):
                                if route.request.resource_type in ("image", "media", "font"):
                                    await route.abort()
                                else:
                                    await route.continue_()
                            try:
                                await ctx.route("**/*", _route_handler)
                            except Exception:
                                pass

                            page = ctx.pages[0] if (persistent and ctx.pages) else await ctx.new_page()
                            await _apply_stealth(page)

                            all_cards: list = []
                            challenged = False
                            conn_failures = 0
                            for search_url, _kw in search_urls:
                                print(f"Indeed: searching '{_kw}'")
                                try:
                                    await page.goto(search_url, wait_until="domcontentloaded", timeout=25_000)
                                    conn_failures = 0
                                    await _random_delay()
                                    try:
                                        await page.wait_for_selector(
                                            "div.job_seen_beacon, div[data-testid='job-card'], "
                                            "li[data-testid='job-card-listitem']",
                                            timeout=12_000,
                                        )
                                    except Exception:
                                        if await _page_is_challenge(page):
                                            print(f"Indeed: Cloudflare challenge on {search_url} — "
                                                  "no cards trusted from this network/session")
                                            challenged = True
                                            break
                                        continue
                                    # Fast path: single JS pass; DOM fallback inside _extract_cards.
                                    js_cards = []
                                    try:
                                        js_cards = await page.evaluate("""() => {
                                          const out = [];
                                          document.querySelectorAll('div.job_seen_beacon, td.resultContent').forEach(card => {
                                            const a = card.querySelector("a.jcs-JobTitle, a[id^='job_'], a[role='button']");
                                            if (!a) return;
                                            const ts = a.querySelector('span');
                                            const t = (ts ? ts.innerText : a.innerText) || '';
                                            const c = card.querySelector("[data-testid='company-name']");
                                            const l = card.querySelector("[data-testid='text-location']");
                                            const s = card.querySelector("[data-testid='attribute_snippet'], [data-testid='attribute_snippet_text'], div.salary-snippet, div.metadata");
                                            out.push({title: t.trim(), href: a.getAttribute('href') || '', company: c ? c.innerText.trim() : '', location: l ? l.innerText.trim() : '', salary_text: s ? s.innerText.trim() : ''});
                                          });
                                          return out;
                                        }""") or []
                                    except Exception:
                                        js_cards = []
                                    all_cards.extend(js_cards if js_cards else await self._extract_cards(page))
                                except Exception as e:
                                    print(f"Indeed: search error ({search_url}): {e}")
                                    if is_connection_error(e):
                                        conn_failures += 1
                                        if conn_failures >= 3:
                                            print("Indeed: DNS/connection failing repeatedly — aborting search phase cleanly")
                                            break
                                    continue
                                if challenged:
                                    break

                            if challenged:
                                print("Indeed: aborting run — challenge pages never become leads. "
                                      "From a flagged network, set indeed_proxy or indeed_persistent + "
                                      "indeed_headless=0 in Settings and re-run.")
                                return leads

                            seen_hrefs = set()
                            seen_title_company = set()
                            candidates = []
                            for card in all_cards:
                                href = card.get("href", "")
                                if not href:
                                    continue
                                job_url = _canonical_job_url(href, host)
                                if not job_url:
                                    continue
                                utm_url = _add_utm(job_url)
                                if job_url in existing_urls or utm_url in existing_urls:
                                    continue
                                if job_url in seen_cache:
                                    continue
                                if job_url in seen_hrefs:
                                    continue
                                seen_hrefs.add(job_url)

                                card_text = " ".join([
                                    card.get("title", ""), card.get("company", ""),
                                    card.get("location", ""), card.get("salary_text", ""),
                                ])
                                if any(_term_in(card_text, ex) for ex in exclude_terms):
                                    continue
                                if not passes_domain_gate(card["title"], card_text, gate_terms, is_custom):
                                    continue

                                dedupe_key = fold_text(card["title"])[:80] + "|" + fold_text(card["company"])
                                if dedupe_key in seen_title_company:
                                    continue
                                seen_title_company.add(dedupe_key)

                                _score, _ = domain_token_counts(card["title"], card_text, gate_terms)
                                if mode == "internship_scout" and title_looks_internship(card["title"]):
                                    _score += 5
                                card["score"] = _score
                                card["job_url"] = job_url
                                card["utm_url"] = utm_url
                                seen_new.append(job_url)
                                candidates.append(card)

                            candidates.sort(key=lambda c: c.get("score", 0), reverse=True)
                            print(f"Indeed: {len(candidates)} candidates after card gate "
                                  f"({len(all_cards)} cards seen)")

                            for card in candidates[:max_details]:
                                try:
                                    description = await self._fetch_description(page, card["job_url"])
                                    await _random_delay()
                                    if len(description) < 120:
                                        print(f"Indeed: rejected (short desc): {card['title']}")
                                        continue
                                    combined = f"{card['title']}\n{description}"
                                    if any(_term_in(combined, ex) for ex in exclude_terms):
                                        print(f"Indeed: rejected (exclude term): {card['title']}")
                                        continue
                                    if not passes_domain_gate(card["title"], description, gate_terms, is_custom):
                                        print(f"Indeed: rejected (domain gate): {card['title']}")
                                        continue

                                    is_intern = title_looks_internship(card["title"])
                                    if mode == "internship_scout" and not is_intern:
                                        print(f"Indeed: rejected (not intern-titled): {card['title']}")
                                        continue
                                    if mode == "job_hunter" and is_intern:
                                        print(f"Indeed: rejected (intern-titled in job mode): {card['title']}")
                                        continue

                                    salary_text = card["salary_text"]
                                    budget_min, budget_max = _parse_salary(salary_text)
                                    currency = _salary_currency(salary_text)
                                    full_description = (
                                        f"Location: {card['location']}\n\n{description}"
                                        if card["location"] else description
                                    )
                                    leads.append(ScrapedLead(
                                        title=card["title"][:300],
                                        platform="Indeed",
                                        url=card["utm_url"],
                                        timestamp=datetime.utcnow(),
                                        author=card["company"],
                                        description=full_description[:5000],
                                        budget_raw=salary_text or "",
                                        budget_min=budget_min,
                                        budget_max=budget_max,
                                        budget_currency=currency,
                                    ))
                                except Exception as e:
                                    print(f"Indeed: detail error ({card.get('job_url')}): {e}")
                                    continue
                        finally:
                            # Close BOTH: closing only the context leaked the
                            # Chromium process on every run.
                            if ctx is not None:
                                try:
                                    await ctx.close()
                                except Exception:
                                    pass
                            if browser is not None:
                                try:
                                    await browser.close()
                                except Exception:
                                    pass
                    return leads

                leads_result.extend(loop.run_until_complete(internal_scrape()))
                loop.close()
            except Exception as e:
                print(f"Indeed scrape error: {e}")
                error_result[0] = e

        thread = threading.Thread(target=run_in_thread)
        thread.start()
        deadline = time.time() + 600
        while thread.is_alive():
            if time.time() > deadline:
                print("Indeed: exceeded 600s budget, returning partial results")
                break
            await asyncio.sleep(0.5)

        if seen_new:
            now_ts = int(datetime.now().timestamp())
            for job_url in seen_new:
                seen_cache[job_url] = now_ts
            await self._store_seen_dict("indeed_seen_jobs", seen_cache, cap=12000)

        return leads_result
