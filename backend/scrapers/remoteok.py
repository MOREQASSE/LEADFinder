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
import re
from datetime import datetime

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, passes_domain_gate,
    remote_location_eligible, title_looks_internship, _rank_gate_terms,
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
        max_tags = await self._int_setting("remoteok_max_tags", 5, 0, 15)
        seen_cache = await self._load_seen_dict("remoteok_seen")

        # Partitioned discovery: the main feed is only the latest ~100 jobs.
        # Per-tag endpoints surface older postings beyond that window;
        # union them by job id/url before gating (gate unchanged).
        tag_slugs = []
        if max_tags:
            for term in _rank_gate_terms(gate_terms):
                if " " in term:
                    continue
                # RemoteOK tags are ASCII tech tokens (security, devops, siem…);
                # accented/Arabic preset terms would slugify to garbage tags.
                try:
                    term.encode("ascii")
                except UnicodeEncodeError:
                    continue
                slug = re.sub(r"[^a-z0-9\-]+", "-", term.lower()).strip("-")
                if len(slug) >= 3 and slug not in tag_slugs:
                    tag_slugs.append(slug)
                if len(tag_slugs) >= max_tags:
                    break
        feed_urls = [_API] + [f"{_API}?tag={t}" for t in tag_slugs]

        jobs_by_key = {}
        feeds_ok = 0
        try:
            async with httpx.AsyncClient(
                headers={"User-Agent": _USER_AGENT}, timeout=30, follow_redirects=True
            ) as client:
                for feed_url in feed_urls:
                    try:
                        resp = await client.get(feed_url)
                    except Exception as e:
                        print(f"RemoteOK: feed fetch failed {feed_url}: {e}")
                        continue
                    if resp.status_code != 200:
                        print(f"RemoteOK: feed {feed_url} returned {resp.status_code}")
                        continue
                    feeds_ok += 1
                    payload = resp.json()
                    if not isinstance(payload, list):
                        continue
                    for job in payload:
                        if not isinstance(job, dict) or not job.get("position"):
                            continue
                        key = str(job.get("id") or job.get("url") or "")
                        if key and key not in jobs_by_key:
                            jobs_by_key[key] = job
        except Exception as e:
            print(f"RemoteOK: API fetch failed: {e}")
            return leads

        if not jobs_by_key:
            return leads

        # Newest first so the max_leads cap keeps the freshest matches.
        data = sorted(
            jobs_by_key.values(),
            key=lambda j: (_parse_date(j.get("date")) or datetime.min),
            reverse=True,
        )
        print(f"RemoteOK: {feeds_ok}/{len(feed_urls)} feeds ok, {len(data)} unique jobs (tags={tag_slugs})")

        examined = 0
        skipped_seen = 0
        seen_urls = set()
        seen_new = {}
        now_ts = int(datetime.now().timestamp())
        for job in data:
            if not isinstance(job, dict) or not job.get("position"):
                continue  # meta block
            url = str(job.get("url") or "").strip()
            if not url or url in seen_urls or url in existing_urls:
                continue
            seen_urls.add(url)
            if url in seen_cache:
                skipped_seen += 1
                continue
            seen_new[url] = now_ts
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

        if seen_new:
            seen_cache.update(seen_new)
            await self._store_seen_dict("remoteok_seen", seen_cache, cap=12000)
        print(f"RemoteOK: kept {len(leads)} leads ({examined} examined, {skipped_seen} skipped via mirror cache, location+preset gates)")
        return leads
