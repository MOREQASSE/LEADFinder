"""Rekrute.com scraper (Morocco jobs board — largest local board).

Transport (verified live, Dec 2026): plain httpx gets full SSR listings and
detail pages from a residential connection — no browser needed. Discovery via
keyword search (``/fr/offres.html?keyword=...``, server-side filtering) plus
the Informatique/Electronique function page; detail data from the JobPosting
JSON-LD (parsed leniently — Rekrute emits raw control characters in strings).

Contract type comes from the LD ``employmentType`` (CDI/CDD/Stage...) with a
title-token fallback. Stable canonical URLs end in ``-{numeric_id}.html``.
"""
import asyncio
import random
import re
from datetime import datetime
from urllib.parse import quote

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate,
    title_looks_internship,
)
from scrapers.jobposting import (
    parse_jobposting, html_to_text, ld_company, ld_location,
    ld_employment_type, ld_salary, parse_mad_salary, looks_like_challenge,
)

_BASE = "https://www.rekrute.com"
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
_DETAIL_RE = re.compile(r"^/fr/offre-emploi-.+-\d+\.html$")
_CONTRACT_RE = re.compile(r"\b(CDI|CDD|Stage|PFE|Intérim|Freelance)\b", re.IGNORECASE)


def _parse_date(value):
    if not value:
        return None
    s = str(value).strip()
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt)
        except Exception:
            pass
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


def _fallback_detail(html: str, fallback_title: str):
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return None
    for tag in soup(["script", "style", "nav", "header", "footer", "form"]):
        tag.decompose()
    title = ""
    if soup.title:
        title = soup.title.get_text(" ", strip=True)
    title = re.sub(r"^Offre\s+d'emploi\s*", "", title, flags=re.I).strip() or fallback_title
    desc = html_to_text(soup.get_text("\n"))
    if len(desc) < 200:
        return None
    return {"title": title, "desc_text": desc}


class RekruteScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Rekrute"

    def _search_queries(self, gate_terms, is_custom):
        queries = []
        seen = set()
        source = gate_terms if is_custom else gate_terms[:4]
        for t in source:
            q = " ".join(str(t).split()[:2]).strip()
            key = fold_text(q)
            if len(q) >= 3 and key not in seen:
                seen.add(key)
                queries.append(q)
            if len(queries) >= 4:
                break
        return queries

    async def scrape(self) -> list[ScrapedLead]:
        leads: list[ScrapedLead] = []

        base_keywords = await self._get_keywords(
            "stage pfe,stagiaire,ingénieur réseau,technicien réseau,network engineer,cybersecurity"
        )
        is_custom = await self._has_custom_keywords()
        if is_custom:
            gate_terms = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            gate_terms = await self._get_mode_keywords(base_keywords)
        exclude_terms = await self._get_mode_exclude(await self._get_exclude("free,cheap"))
        mode = await self._get_mode()
        existing_urls = await self._existing_urls("Rekrute")
        max_details = await self._int_setting("rekrute_max_details", 20, 1, 100)

        queries = self._search_queries(gate_terms, is_custom)
        search_urls = []
        for q in queries:
            for page in (1, 2):
                search_urls.append(f"{_BASE}/fr/offres.html?keyword={quote(q)}&page={page}")
        # Breadth: Informatique/Electronique function page (positionId=13)
        search_urls += [
            f"{_BASE}/fr/offres.html?positionId%5B0%5D=13&page=1",
            f"{_BASE}/fr/offres.html?positionId%5B0%5D=13&page=2",
        ]

        headers = {"User-Agent": _USER_AGENT, "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8"}
        candidates = []
        seen_urls = set()

        async with httpx.AsyncClient(headers=headers, timeout=30, follow_redirects=True) as client:
            # --- Discovery: listing cards ---
            for url in search_urls:
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200:
                        continue
                    html = resp.text
                except Exception as e:
                    print(f"Rekrute: listing fetch failed {url}: {e}")
                    continue
                if looks_like_challenge(html[:4000]):
                    print("Rekrute: listing looks like a challenge page, stopping discovery")
                    break
                try:
                    from bs4 import BeautifulSoup
                    soup = BeautifulSoup(html, "html.parser")
                except Exception:
                    continue
                for a in soup.find_all("a", href=True):
                    href = str(a.get("href") or "").split("#")[0].strip()
                    if not _DETAIL_RE.match(href):
                        continue
                    full_url = href if href.startswith("http") else f"{_BASE}{href}"
                    if full_url in seen_urls or full_url in existing_urls:
                        continue
                    seen_urls.add(full_url)
                    anchor_text = re.sub(r"\s+", " ", a.get_text(" ", strip=True))
                    title = anchor_text.split("|")[0].strip() if anchor_text else ""
                    slug_text = href.rsplit("/fr/offre-emploi-", 1)[-1].replace("-", " ")
                    slug_text = re.sub(r"\d+\.html$", "", slug_text).strip()
                    if not title:
                        title = re.sub(r"\s+recrutement\s+.+$", "", slug_text, flags=re.I).strip().title()
                    if any(_term_in(f"{title} {slug_text}", ex) for ex in exclude_terms):
                        continue
                    if not passes_domain_gate(title, slug_text, gate_terms, is_custom):
                        continue
                    candidates.append({"title": title, "url": full_url})
                await asyncio.sleep(random.uniform(0.3, 0.7))

            print(f"Rekrute: {len(candidates)} candidates after listing gate")

            # --- Details: JobPosting LD (authoritative re-verify) ---
            seen_title_company = set()
            for cand in candidates[:max_details]:
                try:
                    resp = await client.get(cand["url"])
                    if resp.status_code != 200:
                        continue
                    html = resp.text
                    if looks_like_challenge(html[:4000]):
                        print("Rekrute: detail looks like a challenge page, skipping")
                        continue
                    ld = parse_jobposting(html)
                    if ld:
                        title = str(ld.get("title") or cand["title"]).strip()
                        desc_text = html_to_text(str(ld.get("description") or ""))
                        etype = ld_employment_type(ld)
                        location = ld_location(ld)
                        company = ld_company(ld)
                    else:
                        fb = _fallback_detail(html, cand["title"])
                        if not fb:
                            continue
                        title, desc_text = fb["title"], fb["desc_text"]
                        m = _CONTRACT_RE.search(desc_text)
                        etype = m.group(1).upper() if m else ""
                        location = ""
                        company = ""
                    if len(desc_text) < 120:
                        continue
                    full = f"{title}\n{desc_text}"
                    if any(_term_in(full, ex) for ex in exclude_terms):
                        continue
                    if not passes_domain_gate(title, desc_text, gate_terms, is_custom):
                        continue

                    is_intern = ("STAGE" in etype or "PFE" in etype or "INTERN" in etype
                                 or title_looks_internship(title))
                    if mode == "internship_scout" and not is_intern:
                        continue
                    if mode == "job_hunter" and is_intern:
                        continue

                    dedupe_key = fold_text(title)[:80] + "|" + fold_text(company)
                    if dedupe_key in seen_title_company:
                        continue
                    seen_title_company.add(dedupe_key)

                    bmin, bmax, braw, bcurr = ld_salary(ld) if ld else (None, None, "", "MAD")
                    if bmin is None and bmax is None:
                        bmin, bmax, braw = parse_mad_salary(desc_text)
                        bcurr = "MAD" if braw else "MAD"

                    prefix = []
                    if location:
                        prefix.append(f"Location: {location}")
                    if etype:
                        prefix.append(f"Type: {etype}")
                    description = desc_text
                    if prefix:
                        description = "\n".join(prefix) + "\n\n" + description

                    leads.append(ScrapedLead(
                        title=title[:300],
                        platform="Rekrute",
                        url=cand["url"],
                        timestamp=_parse_date(ld.get("datePosted")) if ld else None,
                        author=company,
                        description=description[:5000],
                        budget_raw=braw or "",
                        budget_min=bmin,
                        budget_max=bmax,
                        budget_currency=bcurr or "MAD",
                    ))
                except Exception as e:
                    print(f"Rekrute: detail error {cand.get('url')}: {e}")
                    continue
                await asyncio.sleep(random.uniform(0.4, 0.9))

        print(f"Rekrute: kept {len(leads)} leads")
        return leads
