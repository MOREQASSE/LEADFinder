import asyncio
import json
import logging
import re
import time
import urllib.parse
import os
import threading
from datetime import datetime
from typing import List
from playwright.async_api import async_playwright
from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate,
    title_looks_internship, domain_token_counts, _strong_domain_tokens,
    is_connection_error,
)
from sqlalchemy import select
from models import Lead, Setting

logger = logging.getLogger(__name__)

_JOB_ID_RE = re.compile(r"/jobs/view/(?:[^/?#]*?-)?(\d+)(?:[/?#]|$)")


def _job_key(url: str) -> str:
    """Stable identity for a LinkedIn job URL (numeric id when present)."""
    m = _JOB_ID_RE.search(url or "")
    if m:
        return f"li:{m.group(1)}"
    return (url or "").split("?")[0]


def _canonical_job_url(url: str) -> str:
    m = _JOB_ID_RE.search(url or "")
    if m:
        return f"https://www.linkedin.com/jobs/view/{m.group(1)}/"
    return (url or "").split("?")[0]


_EXTRACT_CARDS_JS = """() => {
  const out = [];
  const seen = new Set();
  document.querySelectorAll('.base-card, .job-search-card, .base-search-card, [data-entity-urn]').forEach(card => {
    const a = card.querySelector("a[href*='/jobs/view/']");
    if (!a || !a.href) return;
    const href = a.href.split('?')[0];
    if (seen.has(href)) return;
    seen.add(href);
    const t = card.querySelector('.base-search-card__title, .base-card__title, h3');
    const c = card.querySelector('.base-search-card__subtitle, .base-card__subtitle, h4');
    const l = card.querySelector('.job-search-card__location, .base-search-card__metadata');
    out.push({
      url: href,
      title: t ? t.innerText.trim() : 'Unknown Job',
      company: c ? c.innerText.trim() : 'Unknown',
      location: l ? l.innerText.trim() : 'Remote',
    });
  });
  return out;
}"""


class LinkedInScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "LinkedIn"
        self.base_url = "https://www.linkedin.com/jobs/search"

    async def _save_setting(self, key: str, value: str):
        if not self.db:
            return
        try:
            result = await self.db.execute(select(Setting).where(Setting.key == key))
            row = result.scalar_one_or_none()
            if row:
                row.value = value
            else:
                self.db.add(Setting(key=key, value=value))
            await self.db.commit()
        except Exception:
            try:
                await self.db.rollback()
            except Exception:
                pass

    async def scrape(self) -> List[ScrapedLead]:
        import sys
        log_path = "linkedin_debug.log"

        def log_debug(msg):
            line = f"[{datetime.now()}] {msg}"
            print(line, flush=True)
            try:
                with open(log_path, "a") as f:
                    f.write(line + "\n")
            except Exception:
                pass

        log_debug("--- LINKEDIN PARTITIONED SCRAPE START ---")

        # 1. Existing DB URLs + seen-cache (mirror) + rotation cursor.
        existing_urls = set()
        seen_cache: dict = {}
        cursor = 0
        max_queries = await self._int_setting("linkedin_max_queries", 8, 1, 40)
        pages_per_query = await self._int_setting("linkedin_pages_per_query", 2, 1, 5)
        max_details = await self._int_setting("linkedin_max_details", 12, 1, 40)
        max_shards = await self._int_setting("linkedin_max_shards", 16, 1, 40)
        locations_setting = ""
        if self.db:
            try:
                from utils.settings_loader import get_setting
                result = await self.db.execute(select(Lead.url).where(Lead.platform == self.platform_name))
                existing_urls = {row[0] for row in result.all()}
                raw_seen = await get_setting(self.db, "linkedin_seen_jobs", "")
                if raw_seen:
                    seen_cache = json.loads(raw_seen)
                    if not isinstance(seen_cache, dict):
                        seen_cache = {}
                cursor = int(await get_setting(self.db, "linkedin_query_cursor", "0") or 0)
                locations_setting = await get_setting(self.db, "linkedin_locations", "")
                log_debug(f"DB leads={len(existing_urls)} seen-cache={len(seen_cache)} cursor={cursor}")
            except Exception as db_e:
                log_debug(f"DB setup error: {db_e}")

        seen_keys = {_job_key(u) for u in existing_urls} | set(seen_cache.keys())
        seen_new_keys: list = []
        leads_result = []
        shard_params = {
            "max_queries": max_queries,
            "pages_per_query": pages_per_query,
            "max_details": max_details,
            "max_shards": max_shards,
            "cursor": cursor,
            "locations_setting": locations_setting,
        }

        def run_in_thread(urls_to_exclude, seen_keys_set, seen_new, params):
            try:
                if sys.platform == 'win32':
                    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

                loop = asyncio.new_event_loop()
                asyncio.set_event_loop(loop)

                async def internal_scrape():
                    base_keywords = await self._get_keywords("website,web,developer,designer")
                    mode = await self._get_mode()
                    merged_keywords = await self._get_mode_keywords(base_keywords)
                    is_custom = await self._has_custom_keywords()
                    gate_terms = [k.strip().lower() for k in base_keywords if k.strip()] if is_custom else merged_keywords
                    base_exclude = await self._get_exclude("free,cheap")
                    exclude_terms = await self._get_mode_exclude(base_exclude)
                    geo = await self._get_geo_context()
                    primary_location = geo.get("location") or "Morocco"

                    # --- Query partitioning: rank terms by specificity, then
                    # rotate a slice each run so ALL preset terms get searched
                    # over successive runs (previously only the first 3-4). ---
                    def specificity(term):
                        strong = _strong_domain_tokens([term])
                        return (len(strong), 1 if " " in term else 0, min(len(term), 40))

                    ranked_terms = sorted(gate_terms, key=specificity, reverse=True)
                    if ranked_terms:
                        start_at = params["cursor"] % len(ranked_terms)
                        take = min(params["max_queries"], len(ranked_terms))
                        target_keywords = [ranked_terms[(start_at + i) % len(ranked_terms)] for i in range(take)]
                    else:
                        target_keywords = []

                    # Locations: explicit setting wins; else geo primary.
                    locations = [s.strip() for s in (params.get("locations_setting") or "").split(",") if s.strip()]
                    if not locations:
                        locations = [primary_location]

                    # Shards: location-major so the primary location is fully
                    # covered before secondary ones; capped for time budget.
                    shards = [(loc, q) for loc in locations for q in target_keywords][: params["max_shards"]]
                    log_debug(f"mode={mode} terms={len(gate_terms)} queries={target_keywords} locations={locations} shards={len(shards)} pages/shard={params['pages_per_query']}")

                    results = []
                    candidates = []
                    seen_title_company = set()
                    seen_job_keys = set()
                    cards_seen_total = 0

                    try:
                        from playwright_stealth import stealth_async
                        use_stealth = True
                    except ImportError:
                        use_stealth = False

                    async with async_playwright() as p:
                        browser = await p.chromium.launch(
                            headless=True,
                            args=["--disable-blink-features=AutomationControlled", "--disable-dev-shm-usage"],
                        )
                        try:
                            context = await browser.new_context(
                                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
                                viewport={"width": 1280, "height": 800}
                            )

                            # Block heavy resources: faster loads, far less RAM.
                            async def _route_handler(route):
                                if route.request.resource_type in ("image", "media", "font"):
                                    await route.abort()
                                else:
                                    await route.continue_()
                            try:
                                await context.route("**/*", _route_handler)
                            except Exception:
                                pass

                            page = await context.new_page()
                            if use_stealth:
                                try:
                                    await stealth_async(page)
                                except Exception:
                                    pass

                            # Freshness is coverage, not relevance: 30d for internships,
                            # 7d for jobs (24h missed everything posted between runs;
                            # the seen-cache prevents re-processing older finds).
                            tpr = "r2592000" if mode == "internship_scout" else "r604800"
                            conn_failures = 0
                            abort_search = False

                            for loc_name, query in shards:
                                if abort_search:
                                    break
                                for page_idx in range(params["pages_per_query"]):
                                    start = page_idx * 25
                                    params_q = {
                                        "keywords": query,
                                        "location": loc_name,
                                        "f_TPR": tpr,
                                        "start": str(start),
                                    }
                                    if mode == "internship_scout":
                                        params_q["f_JT"] = "I"
                                    search_url = f"{self.base_url}?{urllib.parse.urlencode(params_q)}"
                                    log_debug(f"Shard loc={loc_name} q={query!r} start={start}")
                                    try:
                                        await page.goto(search_url, wait_until="domcontentloaded", timeout=45000)
                                        conn_failures = 0
                                    except Exception as q_e:
                                        if is_connection_error(q_e):
                                            conn_failures += 1
                                            log_debug(f"Shard connection error ({conn_failures}): {q_e}")
                                            if conn_failures >= 4:
                                                log_debug("DNS/connection failing repeatedly — aborting search phase cleanly")
                                                abort_search = True
                                            break
                                        log_debug(f"Shard load failed [{query}]: {q_e}")
                                        break
                                    try:
                                        await page.wait_for_selector(
                                            ".base-card, .job-search-card, .base-search-card",
                                            timeout=12000,
                                        )
                                    except Exception:
                                        log_debug(f"No cards loc={loc_name} q={query!r} start={start}")
                                        break
                                    await asyncio.sleep(1.5)

                                    # Fast path: one JS pass extracts all cards.
                                    raw_cards = []
                                    try:
                                        raw_cards = await page.evaluate(_EXTRACT_CARDS_JS) or []
                                    except Exception as eval_e:
                                        log_debug(f"JS card extract failed, DOM fallback: {eval_e}")
                                        raw_cards = []
                                    if not raw_cards:
                                        try:
                                            dom_cards = await page.query_selector_all(".base-card, .job-search-card, .base-search-card, [data-entity-urn]")
                                            for card in dom_cards:
                                                try:
                                                    link_el = await card.query_selector("a[href*='/jobs/view/'], a.base-card__full-link")
                                                    if not link_el:
                                                        continue
                                                    link = (await link_el.get_attribute("href")).split("?")[0]
                                                    title_el = await card.query_selector(".base-search-card__title, .base-card__title, h3")
                                                    company_el = await card.query_selector(".base-search-card__subtitle, .base-card__subtitle, h4")
                                                    loc_el = await card.query_selector(".job-search-card__location, .base-search-card__metadata")
                                                    raw_cards.append({
                                                        "url": link,
                                                        "title": (await title_el.inner_text()).strip() if title_el else "Unknown Job",
                                                        "company": (await company_el.inner_text()).strip() if company_el else "Unknown",
                                                        "location": (await loc_el.inner_text()).strip() if loc_el else "Remote",
                                                    })
                                                except Exception:
                                                    continue
                                        except Exception:
                                            pass

                                    cards_seen_total += len(raw_cards)
                                    new_on_page = 0
                                    for card in raw_cards:
                                        try:
                                            link = _canonical_job_url(card.get("url", ""))
                                            if not link:
                                                continue
                                            key = _job_key(link)
                                            if key in seen_keys_set or key in seen_job_keys:
                                                continue
                                            title = (card.get("title") or "Unknown Job").strip()
                                            company_text = (card.get("company") or "Unknown").strip()
                                            location_text = (card.get("location") or "Remote").strip()
                                            card_text = f"{title} {company_text} {location_text}"
                                            if any(_term_in(card_text, ex) for ex in exclude_terms):
                                                continue
                                            if not passes_domain_gate(title, card_text, gate_terms, is_custom):
                                                continue
                                            dedupe_key = fold_text(title)[:80] + "|" + fold_text(company_text)
                                            if dedupe_key in seen_title_company:
                                                continue
                                            seen_title_company.add(dedupe_key)
                                            seen_job_keys.add(key)
                                            seen_new.append(key)
                                            new_on_page += 1
                                            strong_in_title, _ = domain_token_counts(title, card_text, gate_terms)
                                            # Guest search often ignores f_JT=I, so in scout
                                            # mode rank intern-titled cards first for the
                                            # detail budget (final title check still applies).
                                            if mode == "internship_scout" and title_looks_internship(title):
                                                strong_in_title += 5
                                            candidates.append({
                                                'title': title,
                                                'company': company_text,
                                                'location': location_text,
                                                'url': link,
                                                'key': key,
                                                'score': strong_in_title,
                                            })
                                        except Exception:
                                            continue
                                    if new_on_page == 0 and page_idx > 0:
                                        break

                            log_debug(f"cards_seen={cards_seen_total} candidates={len(candidates)}")

                            # Rank by domain proof in title, deep-scan the best.
                            candidates.sort(key=lambda c: c.get("score", 0), reverse=True)
                            to_deep_scan = candidates[: params["max_details"]]
                            log_debug(f"Deep scanning top {len(to_deep_scan)} of {len(candidates)} candidates")

                            for item in to_deep_scan:
                                try:
                                    log_debug(f"Deep scanning: {item['title']}")
                                    await page.goto(item['url'], wait_until="domcontentloaded", timeout=30000)
                                    await asyncio.sleep(2)

                                    full_desc = ""
                                    company_name = item['company']
                                    budget_raw, bmin, bmax, bcurr = "", None, None, "USD"
                                    try:
                                        from scrapers.jobposting import parse_jobposting, html_to_text, ld_company, ld_salary
                                        html = await page.content()
                                        ld = parse_jobposting(html)
                                        if ld:
                                            full_desc = html_to_text(str(ld.get("description") or ""))
                                            company_name = ld_company(ld) or company_name
                                            bmin, bmax, budget_raw, bcurr = ld_salary(ld)
                                    except Exception:
                                        pass
                                    if len(full_desc) < 120:
                                        desc_el = await page.query_selector(".description__text, .show-more-less-html__markup, .job-description")
                                        full_desc = (await desc_el.inner_text()).strip() if desc_el else ""
                                    if len(full_desc) < 120:
                                        log_debug(f"Rejected (short desc {len(full_desc)}): {item['title']}")
                                        continue
                                    combined = f"{item['title']}\n{full_desc}"
                                    if any(_term_in(combined, ex) for ex in exclude_terms):
                                        log_debug(f"Rejected (exclude term): {item['title']}")
                                        continue
                                    if not passes_domain_gate(item['title'], full_desc, gate_terms, is_custom):
                                        log_debug(f"Rejected (domain gate): {item['title']}")
                                        continue
                                    is_intern_title = title_looks_internship(item['title'])
                                    if mode == "internship_scout" and not is_intern_title:
                                        log_debug(f"Rejected (not intern-titled, scout mode): {item['title']}")
                                        continue
                                    if mode == "job_hunter" and is_intern_title:
                                        log_debug(f"Rejected (intern-titled, job mode): {item['title']}")
                                        continue
                                    log_debug(f"KEPT: {item['title']}")

                                    results.append(ScrapedLead(
                                        title=item['title'], platform=self.platform_name, url=item['url'],
                                        author=company_name, description=f"Location: {item['location']}\n\n{full_desc}",
                                        budget_raw=budget_raw or "", budget_min=bmin, budget_max=bmax,
                                        budget_currency=bcurr or "USD",
                                    ))
                                    await asyncio.sleep(1.5)
                                except Exception:
                                    continue

                            try:
                                await page.close()
                            except Exception:
                                pass
                        finally:
                            try:
                                await browser.close()
                            except Exception:
                                pass
                    return results

                leads_result.extend(loop.run_until_complete(internal_scrape()))
                loop.close()
            except Exception as e:
                log_debug(f"Thread Error: {e}")

        thread = threading.Thread(target=run_in_thread, args=(existing_urls, seen_keys, seen_new_keys, shard_params))
        thread.start()
        deadline = time.time() + 600
        while thread.is_alive():
            if time.time() > deadline:
                log_debug("Scrape exceeded 600s budget, returning partial results")
                break
            await asyncio.sleep(0.5)

        # Persist mirror (seen jobs) + rotation cursor for the next run.
        if self.db:
            try:
                now_ts = int(datetime.now().timestamp())
                for key in seen_new_keys:
                    seen_cache[key] = now_ts
                for key in seen_keys:
                    seen_cache.setdefault(key, now_ts)
                if len(seen_cache) > 8000:
                    seen_cache = dict(sorted(seen_cache.items(), key=lambda kv: kv[1])[-8000:])
                await self._save_setting("linkedin_seen_jobs", json.dumps(seen_cache, ensure_ascii=False))
                await self._save_setting("linkedin_query_cursor", str(cursor + max_queries))
                log_debug(f"Persisted seen-cache={len(seen_cache)} new={len(seen_new_keys)} cursor->{cursor + max_queries}")
            except Exception as persist_e:
                log_debug(f"Persist error: {persist_e}")

        return leads_result
