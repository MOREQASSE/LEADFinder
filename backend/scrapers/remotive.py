"""Remotive scraper (public JSON API, remote jobs worldwide).

Transport: ``GET https://remotive.com/api/remote-jobs`` returns structured
postings (title, company, category, tags, job_type, candidate_required_location,
salary string, full HTML description). No key, no browser — verified live
Dec 2026.

Eligibility: only postings whose ``candidate_required_location`` includes
worldwide/EMEA/Europe/Africa pass (``remote_location_eligible``); USA-only
postings are rejected before the keyword gate. Server ``?search=`` is not
relied on — the client-side preset gate is authoritative.
"""
import asyncio
import re
from datetime import datetime

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, passes_domain_gate,
    remote_location_eligible, title_looks_internship,
)
from scrapers.jobposting import html_to_text

_API = "https://remotive.com/api/remote-jobs"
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


def _parse_salary(raw: str):
    """Remotive salary strings like '$75k - $95k' or '$80,000'."""
    if not raw:
        return None, None, ""
    nums = []
    for num, suffix in re.findall(r"(\d[\d,]*(?:\.\d+)?)\s*([kKmM])?", raw):
        try:
            v = float(num.replace(",", ""))
        except ValueError:
            continue
        if suffix in ("k", "K"):
            v *= 1000
        elif suffix in ("m", "M"):
            v *= 1_000_000
        if v >= 100:
            nums.append(v)
    if not nums:
        return None, None, raw.strip()
    lo, hi = min(nums), (max(nums) if len(nums) > 1 else None)
    return lo, hi, raw.strip()


class RemotiveScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Remotive"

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
        existing_urls = await self._existing_urls("Remotive")
        max_leads = await self._int_setting("remotive_max_leads", 20, 1, 100)

        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": _USER_AGENT}, timeout=30, follow_redirects=True
            ) as client:
                resp = await client.get(_API, params={"limit": 100})
                if resp.status_code != 200:
                    print(f"Remotive: API returned {resp.status_code}")
                    return leads
                data = resp.json()
        except Exception as e:
            print(f"Remotive: API fetch failed: {e}")
            return leads

        jobs = data.get("jobs") if isinstance(data, dict) else []
        if not jobs:
            print("Remotive: no jobs in payload")
            return leads

        examined = 0
        seen_urls = set()
        for job in jobs:
            if not isinstance(job, dict):
                continue
            url = str(job.get("url") or "").strip()
            if not url or url in seen_urls or url in existing_urls:
                continue
            seen_urls.add(url)
            examined += 1

            location = str(job.get("candidate_required_location") or "").strip()
            if not remote_location_eligible(location):
                continue

            title = str(job.get("title") or "").strip()
            company = str(job.get("company_name") or "").strip()
            tags = job.get("tags") or []
            tag_text = " ".join(str(t) for t in tags if isinstance(t, str))
            category = str(job.get("category") or "")
            desc_text = html_to_text(str(job.get("description") or ""))
            gate_text = f"{desc_text} {tag_text} {category}"

            if any(_term_in(f"{title} {gate_text}", ex) for ex in exclude_terms):
                continue
            if not passes_domain_gate(title, gate_text, gate_terms, is_custom):
                continue

            job_type = str(job.get("job_type") or "").strip().lower()
            is_intern = job_type == "internship" or title_looks_internship(title)
            if mode == "internship_scout" and not is_intern:
                continue
            if mode == "job_hunter" and is_intern:
                continue

            bmin, bmax, braw = _parse_salary(str(job.get("salary") or ""))
            currency = "USD" if ("$" in braw or "USD" in braw.upper()) else ""

            description = desc_text
            prefix = []
            if location:
                prefix.append(f"Location: {location}")
            if job_type:
                prefix.append(f"Type: {job_type}")
            if prefix:
                description = "\n".join(prefix) + "\n\n" + description

            leads.append(ScrapedLead(
                title=title[:300],
                platform="Remotive",
                url=url,
                timestamp=_parse_date(job.get("publication_date")),
                author=company,
                description=description[:5000],
                budget_raw=braw,
                budget_min=bmin,
                budget_max=bmax,
                budget_currency=currency or "USD",
            ))
            if len(leads) >= max_leads:
                break

        print(f"Remotive: kept {len(leads)} leads ({examined} examined, location+preset gates)")
        return leads
