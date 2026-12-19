"""RemoteOK scraper (public JSON API, remote jobs worldwide).

Transport: ``GET https://remoteok.com/api`` returns the latest ~100 postings
as JSON (first element is a meta block without ``position``). No key, no
browser — verified live Dec 2026.

Eligibility: the user is Morocco-based and open to worldwide remote, so only
postings whose stated location is worldwide/EMEA/Europe/Africa pass
(``remote_location_eligible``); the majority of the feed is US-only and is
rejected before the keyword gate. Internship detection is title-based (the
API has no job-type field).
"""
import asyncio
from datetime import datetime

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, passes_domain_gate,
    remote_location_eligible, title_looks_internship,
)
from scrapers.jobposting import html_to_text

_API = "https://remoteok.com/api"
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


class RemoteOKScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "RemoteOK"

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
        existing_urls = await self._existing_urls("RemoteOK")
        max_leads = await self._int_setting("remoteok_max_leads", 20, 1, 100)

        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": _USER_AGENT}, timeout=30, follow_redirects=True
            ) as client:
                resp = await client.get(_API)
                if resp.status_code != 200:
                    print(f"RemoteOK: API returned {resp.status_code}")
                    return leads
                data = resp.json()
        except Exception as e:
            print(f"RemoteOK: API fetch failed: {e}")
            return leads

        if not isinstance(data, list):
            return leads

        examined = 0
        seen_urls = set()
        for job in data:
            if not isinstance(job, dict) or not job.get("position"):
                continue  # meta block
            url = str(job.get("url") or "").strip()
            if not url or url in seen_urls or url in existing_urls:
                continue
            seen_urls.add(url)
            examined += 1

            location = str(job.get("location") or "").strip()
            if not remote_location_eligible(location):
                continue

            title = str(job.get("position") or "").strip()
            company = str(job.get("company") or "").strip()
            tags = job.get("tags") or []
            tag_text = " ".join(str(t) for t in tags if isinstance(t, str))
            desc_text = html_to_text(str(job.get("description") or ""))
            gate_text = f"{desc_text} {tag_text}"

            if any(_term_in(f"{title} {gate_text}", ex) for ex in exclude_terms):
                continue
            if not passes_domain_gate(title, gate_text, gate_terms, is_custom):
                continue

            is_intern = title_looks_internship(title)
            if mode == "internship_scout" and not is_intern:
                continue
            if mode == "job_hunter" and is_intern:
                continue

            bmin = job.get("salary_min") or None
            bmax = job.get("salary_max") or None
            try:
                bmin = float(bmin) if bmin else None
                bmax = float(bmax) if bmax else None
            except (TypeError, ValueError):
                bmin = bmax = None
            if bmin == 0:
                bmin = None
            if bmax == 0:
                bmax = None
            if bmin and bmax and bmin != bmax:
                braw = f"${bmin:,.0f}\u2013${bmax:,.0f} USD"
            elif bmax:
                braw = f"${bmax:,.0f} USD"
            elif bmin:
                braw = f"${bmin:,.0f} USD"
            else:
                braw = ""

            description = desc_text
            if location:
                description = f"Location: {location}\n\n{description}"

            leads.append(ScrapedLead(
                title=title[:300],
                platform="RemoteOK",
                url=url,
                timestamp=_parse_date(job.get("date")),
                author=company,
                description=description[:5000],
                budget_raw=braw,
                budget_min=bmin,
                budget_max=bmax,
                budget_currency="USD" if braw else "USD",
            ))
            if len(leads) >= max_leads:
                break

        print(f"RemoteOK: kept {len(leads)} leads ({examined} examined, location+preset gates)")
        return leads
