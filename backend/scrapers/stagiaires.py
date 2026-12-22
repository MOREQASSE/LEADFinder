"""Stagiaires.ma scraper (internships & first jobs, Morocco).

Transport (verified live, Dec 2026): plain httpx works from a residential
connection — the site is Next.js SSR behind Cloudflare, but bot-filtered
clients (curl/schannel, generic fetchers) get empty/reset responses while a
browser-like TLS+UA gets full 200 HTML. No Playwright needed.

Discovery: the public sitemaps ``offre-sitemap.xml`` / ``offre-sitemap2.xml``
(each ``<loc>`` + ``<lastmod>``). URLs already in the DB are skipped, the rest
are newest-first, pre-filtered on slug words, and detail-fetched one by one
(robots.txt asks for Crawl-delay: 1). Detail data comes from the schema.org
JobPosting JSON-LD — title, description, hiringOrganization, jobLocation,
employmentType and baseSalary in MAD.

Preset binding: same doctrine as Joblia — with custom keywords the gate
requires a preset term (or preset term + domain token in the title) on the
full final text, never a metadata-only hit. ``internship_scout`` additionally
requires employmentType INTERN when the board declares one, so CDI
"premier emploi" offers don't leak into an internship preset.
"""
import asyncio
import random
import re
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import urlparse

import httpx

from scrapers.base import BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate, domain_token_counts, core_domain_tokens, _title_token_set, _token_hit, _norm_token, PRECISE_SINGLES, is_connection_error, title_looks_internship
from scrapers.jobposting import (
    parse_jobposting, html_to_text, ld_company, ld_location,
    ld_employment_type, ld_salary, parse_mad_salary, looks_like_challenge,
)

_BASE = "https://www.stagiaires.ma"
_SITEMAPS = [f"{_BASE}/offre-sitemap.xml", f"{_BASE}/offre-sitemap2.xml"]
_LISTING_PREFIX = "/stage-emploi-maroc/"
_APPLY_PREFIX = "https://app.stagiaires.ma/offres-de-stages-et-premier-emploi-maroc/"
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
def _slug_words(url: str) -> str:
    path = urlparse(url).path.rstrip("/")
    slug = path.rsplit("/", 1)[-1]
    slug = re.sub(r"^\d+-", "", slug)
    return slug.replace("-", " ")


def _slug_prefilter(slug_text: str, gate_terms, is_custom: bool) -> bool:
    """Cheap pre-filter before spending a detail request.

    Custom preset: any full term in the slug words, or >=1 domain token of any
    term present (detail text is authoritative; slug is only a shortcut).
    No custom preset: any full term match, like the other scrapers.
    """
    if not gate_terms:
        return False
    if not is_custom:
        return any(_term_in(slug_text, t) for t in gate_terms)
    if any(_term_in(slug_text, t) for t in gate_terms):
        return True
    from scrapers.base import _domain_tokens
    domain = _domain_tokens(gate_terms)
    slug_tokens = {_norm_token(t) for t in fold_text(slug_text).split() if len(t) >= 2}
    for d in domain:
        for st in slug_tokens:
            if d == st or (min(len(d), len(st)) >= 5 and (d in st or st in d)):
                return True
    return False


def _parse_sitemap(xml_text: str):
    entries = []
    try:
        root = ET.fromstring(xml_text)
    except Exception:
        return entries
    def _local(tag: str) -> str:
        return tag.rsplit("}", 1)[-1] if "}" in tag else tag

    for url_el in root.iter():
        if _local(url_el.tag) != "url":
            continue
        loc = ""
        lastmod = ""
        for child in url_el:
            name = _local(child.tag)
            if name == "loc":
                loc = (child.text or "").strip()
            elif name == "lastmod":
                lastmod = (child.text or "").strip()
        if not loc or _LISTING_PREFIX not in loc:
            continue
        entries.append((loc, lastmod))
    return entries


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


class StagiairesScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Stagiaires"

    async def scrape(self) -> list[ScrapedLead]:
        leads: list[ScrapedLead] = []

        base_keywords = await self._get_keywords(
            "stage pfe,stagiaire,stage de fin d'études,internship,network engineer intern"
        )
        is_custom = await self._has_custom_keywords()
        if is_custom:
            gate_terms = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            gate_terms = await self._get_mode_keywords(base_keywords)
        exclude_terms = await self._get_mode_exclude(
            await self._get_exclude("free,cheap")
        )
        mode = await self._get_mode()
        existing_urls = await self._existing_urls("Stagiaires")
        max_details = await self._int_setting("stagiaires_max_details", 25, 1, 100)
        max_attempts = max_details * 3 + 15
        # Mirror-diff cache: {loc: lastmod} for offers already deep-processed
        # in earlier runs — unchanged offers are never re-fetched.
        seen_cache = await self._load_seen_dict("stagiaires_seen")
        processed_this_run = {}
        skipped_unchanged = 0

        headers = {
            "User-Agent": _USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
        }

        async with httpx.AsyncClient(headers=headers, timeout=30, follow_redirects=True) as client:
            print("Stagiaires: reading sitemaps (full offer inventory)")
            # --- Discovery: sitemaps, newest first, unseen only ---
            entries = []
            seen = set()
            for sm_url in _SITEMAPS:
                try:
                    resp = await client.get(sm_url)
                except Exception as e:
                    print(f"Stagiaires: sitemap fetch failed {sm_url}: {e}")
                    continue
                if resp.status_code != 200:
                    print(f"Stagiaires: sitemap {sm_url} returned {resp.status_code}")
                    continue
                for loc, lastmod in _parse_sitemap(resp.text):
                    if loc in seen or loc in existing_urls:
                        continue
                    if loc in seen_cache and seen_cache.get(loc) == lastmod:
                        skipped_unchanged += 1
                        continue
                    seen.add(loc)
                    slug_text = _slug_words(loc)
                    if any(_term_in(slug_text, ex) for ex in exclude_terms):
                        continue
                    if not _slug_prefilter(slug_text, gate_terms, is_custom):
                        continue
                    entries.append((loc, lastmod))
            # Core-domain slugs first (reseau/telecom/...), then strongest
            # domain-token count, then newest: relevant offers are sparse in a
            # 9k board, and peripheral tokens alone (ingenierie, automatisation)
            # waste the detail budget on unrelated engineering postings.
            _core = core_domain_tokens(gate_terms) if is_custom else set()

            def _sort_key(e):
                slug_words = _slug_words(e[0])
                slug_tokens = _title_token_set(slug_words)
                core_hit = 1 if (_core and any(_token_hit(t, slug_tokens) for t in _core)) else 0
                intern_bonus = 1 if (mode == "internship_scout" and title_looks_internship(slug_words)) else 0
                return (core_hit, intern_bonus, domain_token_counts(slug_words, "", gate_terms)[0], e[1])

            entries.sort(key=_sort_key, reverse=True)
            print(f"Stagiaires: {len(entries)} sitemap candidates after slug gate")

            # --- Details: JSON-LD, authoritative re-verify ---
            attempts = 0
            conn_failures = 0
            seen_title_company = set()
            for loc, _lastmod in entries:
                if len(leads) >= max_details or attempts >= max_attempts:
                    break
                attempts += 1
                if attempts % 15 == 0:
                    print(f"Stagiaires: checking details {attempts}/{max_attempts} (kept {len(leads)} so far)")
                timestamp = None
                try:
                    resp = await client.get(loc)
                    if resp.status_code != 200:
                        continue
                    html = resp.text
                    conn_failures = 0
                    if looks_like_challenge(html[:4000]):
                        print("Stagiaires: detail looks like a challenge page, skipping")
                        continue
                    ld = parse_jobposting(html)
                    if not ld:
                        print(f"Stagiaires: no JobPosting JSON-LD at {loc}")
                        continue
                    # Authoritatively processed — mirror it so unchanged
                    # offers skip the detail fetch on future runs.
                    processed_this_run[loc] = _lastmod
                    title = str(ld.get("title") or "").strip() or _slug_words(loc).title()
                    desc_text = html_to_text(str(ld.get("description") or ""))
                    if len(desc_text) < 120:
                        continue
                    full = f"{title}\n{desc_text}"
                    if any(_term_in(full, ex) for ex in exclude_terms):
                        continue
                    if not passes_domain_gate(title, desc_text, gate_terms, is_custom):
                        continue
                    etype = ld_employment_type(ld)
                    if mode == "internship_scout" and etype and "INTERN" not in etype:
                        continue
                    if mode == "internship_scout" and not etype and not any(
                        _term_in(title, t) for t in PRECISE_SINGLES | {"pfe", "pfa"}
                    ):
                        continue
                    if mode == "job_hunter" and "INTERN" in etype:
                        continue

                    location = ld_location(ld)
                    company = ld_company(ld)
                    dedupe_key = fold_text(title)[:80] + "|" + fold_text(company)
                    if dedupe_key in seen_title_company:
                        continue
                    seen_title_company.add(dedupe_key)
                    prefix_parts = []
                    if location:
                        prefix_parts.append(f"Location: {location}")
                    if etype:
                        prefix_parts.append(f"Type: {etype}")
                    description = desc_text
                    if prefix_parts:
                        description = "\n".join(prefix_parts) + "\n\n" + description
                    slug_id = urlparse(loc).path.rstrip("/").rsplit("/", 1)[-1]
                    description += f"\n\nApply: {_APPLY_PREFIX}{slug_id}"

                    bmin, bmax, braw, bcurr = ld_salary(ld)
                    # Stagiaires stamps a template-default 8000-25000 MAD/MONTH
                    # on every offer (verified: identical on paid/unpaid alike).
                    # Treat that exact pair as no salary data, not a real range.
                    if (bmin, bmax) == (8000.0, 25000.0):
                        bmin, bmax, braw, bcurr = None, None, "", "USD"
                    if bmin is None and bmax is None:
                        bmin, bmax, braw = parse_mad_salary(desc_text)
                        bcurr = "MAD" if braw else "USD"

                    leads.append(ScrapedLead(
                        title=title[:300],
                        platform="Stagiaires",
                        url=loc,
                        timestamp=_parse_date(ld.get("datePosted")) or _parse_date(_lastmod),
                        author=company,
                        description=description[:5000],
                        budget_raw=braw or "",
                        budget_min=bmin,
                        budget_max=bmax,
                        budget_currency=bcurr,
                    ))
                except Exception as e:
                    conn_failures = conn_failures + 1 if is_connection_error(e) else 0
                    print(f"Stagiaires: detail error {loc}: {e}")
                    if conn_failures >= 5:
                        print("Stagiaires: DNS/connection failing repeatedly — aborting run cleanly")
                        break
                    continue
                await asyncio.sleep(random.uniform(0.3, 0.8))

        if processed_this_run:
            seen_cache.update(processed_this_run)
            await self._store_seen_dict("stagiaires_seen", seen_cache, cap=12000)
        print(f"Stagiaires: kept {len(leads)} leads ({attempts} detail attempts, {skipped_unchanged} unchanged skipped via mirror cache, {len(processed_this_run)} newly processed)")
        return leads
