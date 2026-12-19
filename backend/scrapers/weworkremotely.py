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

        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": _USER_AGENT}, timeout=60, follow_redirects=True
            ) as client:
                resp = await client.get(_FEED)
                if resp.status_code != 200:
                    print(f"WeWorkRemotely: feed returned {resp.status_code}")
                    return leads
                feed_text = resp.text
        except Exception as e:
            print(f"WeWorkRemotely: feed fetch failed: {e}")
            return leads

        def _parse():
            import feedparser
            return feedparser.parse(feed_text)

        feed = await asyncio.to_thread(_parse)
        entries = getattr(feed, "entries", []) or []
        if not entries:
            print("WeWorkRemotely: feed parsed 0 entries")
            return leads

        examined = 0
        seen_urls = set()
        for entry in entries:
            raw_url = (entry.get("id") or entry.get("link") or "").strip()
            url = raw_url.split("?")[0].strip()
            if not url or url in seen_urls or url in existing_urls:
                continue
            seen_urls.add(url)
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

        print(f"WeWorkRemotely: kept {len(leads)} leads ({examined} examined, region+preset gates)")
        return leads
