"""We Work Remotely scraper (RSS feed, remote jobs worldwide).

Transport: ``GET https://weworkremotely.com/remote-jobs.rss`` (all-jobs feed)
returns full posting HTML in each item plus a custom ``<region>`` element.
Category-feed slugs guessed during development returned 403 bot-wall, so the
single proven all-jobs feed is used and filtering is client-side — verified
live Dec 2026.

Eligibility: only region values including worldwide/EMEA/Europe/Africa pass
(``remote_location_eligible``); ``USA Only`` etc. are rejected before the
keyword gate. Canonical URL is the item guid (link carries utm tracking).
"""
import asyncio
import re
from datetime import datetime, timezone

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, passes_domain_gate,
    remote_location_eligible, title_looks_internship,
)
from scrapers.jobposting import html_to_text

_FEED = "https://weworkremotely.com/remote-jobs.rss"
# Best-effort category partitions: the main feed only carries the latest
# window, category feeds surface older postings per specialty. Any feed
# that fails (403 bot-wall etc.) is skipped — the main feed always runs.
_CATEGORY_FEEDS = [
    "https://weworkremotely.com/categories/remote-programming-jobs.rss",
    "https://weworkremotely.com/categories/remote-design-jobs.rss",
    "https://weworkremotely.com/categories/remote-marketing-jobs.rss",
    "https://weworkremotely.com/categories/remote-copywriting-jobs.rss",
    "https://weworkremotely.com/categories/remote-business-jobs.rss",
    "https://weworkremotely.com/categories/remote-sales-jobs.rss",
    "https://weworkremotely.com/categories/remote-support-jobs.rss",
    "https://weworkremotely.com/categories/remote-customer-support-jobs.rss",
]
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)

_SALARY_RANGE_RE = re.compile(r"\$\s*([\d,]{3,})\s*(?:-|to|\u2013)\s*\$?\s*([\d,]{3,})")
_SALARY_SINGLE_RE = re.compile(r"\$\s*([\d,]{3,})")


def _parse_date(entry):
    parsed = entry.get("published_parsed") or entry.get("updated_parsed")
    if parsed:
        try:
            return datetime(*parsed[:6], tzinfo=timezone.utc).replace(tzinfo=None)
        except Exception:
            return None
    return None


def _parse_salary(text: str):
    m = _SALARY_RANGE_RE.search(text or "")
    if m:
        try:
            lo = float(m.group(1).replace(",", ""))
            hi = float(m.group(2).replace(",", ""))
            return lo, hi, f"${lo:,.0f}\u2013${hi:,.0f} USD"
        except ValueError:
            pass
    m = _SALARY_SINGLE_RE.search(text or "")
    if m:
        try:
            v = float(m.group(1).replace(",", ""))
            return v, None, f"${v:,.0f} USD"
        except ValueError:
            pass
    return None, None, ""


class WeWorkRemotelyScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "WeWorkRemotely"

    async def scrape(self) -> list[ScrapedLead]:
        leads: list[ScrapedLead] = []

        base_keywords = await self._get_keywords(
            "network engineer,devops engineer,security engineer,backend developer,frontend developer"
        )
        is_custom = await self._has_custom_keywords()
        if is_custom:
            gate_terms = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            gate_terms = await self._get_mode_keywords(base_keywords)
        exclude_terms = await self._get_mode_exclude(await self._get_exclude("free,cheap"))
        mode = await self._get_mode()
        existing_urls = await self._existing_urls("WeWorkRemotely")
        max_leads = await self._int_setting("weworkremotely_max_leads", 20, 1, 100)
        seen_cache = await self._load_seen_dict("weworkremotely_seen")

        entries = []
        feeds_ok = 0
        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": _USER_AGENT}, timeout=60, follow_redirects=True
            ) as client:
                for feed_url in [_FEED] + _CATEGORY_FEEDS:
                    try:
                        resp = await client.get(feed_url)
                    except Exception as e:
                        print(f"WeWorkRemotely: feed fetch failed {feed_url}: {e}")
                        continue
                    if resp.status_code != 200:
                        print(f"WeWorkRemotely: feed {feed_url} returned {resp.status_code}")
                        continue
                    feeds_ok += 1

                    def _parse(text=resp.text):
                        import feedparser
                        return feedparser.parse(text)

                    parsed = await asyncio.to_thread(_parse)
                    entries.extend(getattr(parsed, "entries", []) or [])
        except Exception as e:
            print(f"WeWorkRemotely: feed fetch failed: {e}")
            return leads

        if not entries:
            print("WeWorkRemotely: feeds parsed 0 entries")
            return leads

        # Newest first so the max_leads cap keeps the freshest matches.
        entries.sort(key=lambda e: (_parse_date(e) or datetime.min), reverse=True)
        print(f"WeWorkRemotely: {feeds_ok} feed(s) ok, {len(entries)} entries before dedupe")

        examined = 0
        skipped_seen = 0
        seen_new = {}
        now_ts = int(datetime.now().timestamp())
        seen_urls = set()
        for entry in entries:
            raw_url = (entry.get("id") or entry.get("link") or "").strip()
            url = raw_url.split("?")[0].strip()
            if not url or url in seen_urls or url in existing_urls:
                continue
            seen_urls.add(url)
            if url in seen_cache:
                skipped_seen += 1
                continue
            seen_new[url] = now_ts
            examined += 1

            region = str(entry.get("region") or entry.get("location") or "").strip()
            if not remote_location_eligible(region):
                continue

            raw_title = str(entry.get("title") or "").strip()
            company = ""
            title = raw_title
            if ": " in raw_title:
                maybe_company, _, rest = raw_title.partition(": ")
                if maybe_company and rest and len(maybe_company) <= 60:
                    company = maybe_company.strip()
                    title = rest.strip()

            category = str(entry.get("category") or "")
            desc_text = html_to_text(str(entry.get("description") or entry.get("summary") or ""))
            gate_text = f"{desc_text} {category}"

            if any(_term_in(f"{title} {gate_text}", ex) for ex in exclude_terms):
                continue
            if not passes_domain_gate(title, gate_text, gate_terms, is_custom):
                continue

            is_intern = title_looks_internship(title)
            if mode == "internship_scout" and not is_intern:
                continue
            if mode == "job_hunter" and is_intern:
                continue

            bmin, bmax, braw = _parse_salary(desc_text)
            description = desc_text
            prefix = []
            if region:
                prefix.append(f"Location: {region}")
            if category:
                prefix.append(f"Category: {category}")
            if prefix:
                description = "\n".join(prefix) + "\n\n" + description

            leads.append(ScrapedLead(
                title=title[:300],
                platform="WeWorkRemotely",
                url=url,
                timestamp=_parse_date(entry),
                author=company,
                description=description[:5000],
                budget_raw=braw,
                budget_min=bmin,
                budget_max=bmax,
                budget_currency="USD" if braw else "USD",
            ))
            if len(leads) >= max_leads:
                break

        if seen_new:
            seen_cache.update(seen_new)
            await self._store_seen_dict("weworkremotely_seen", seen_cache, cap=12000)
        print(f"WeWorkRemotely: kept {len(leads)} leads ({examined} examined, {skipped_seen} skipped via mirror cache, region+preset gates)")
        return leads
