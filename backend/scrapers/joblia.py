"""Joblia.ma scraper (WordPress job board, Morocco).

Transport (verified live, Dec 2026): plain httpx is stopped by Hostinger's
browser-check interstitial (403, "Checking your browser before..."). A real
Chromium context passes it; afterwards ``context.request`` can call the public
WordPress REST API and fetch detail pages with the session cookie.

Discovery: ``GET /wp-json/wp/v2/offre`` paginated (100/page, ``_embed`` for
taxonomy names: ville/secteur/contrat/metier). The REST ``search`` param is
unreliable for this CPT, so filtering is done client-side with the same
token-aware matcher as the other scrapers.

Detail: schema.org JobPosting JSON-LD (title, description, hiringOrganization,
jobLocation, employmentType). The final gate re-verifies the FULL text against
the active preset — a metadata-only hit is never emitted.

Preset binding: when the user has custom keywords, the gate uses the preset
terms only (``passes_preset_gate``) so generic board vocabulary ("stage",
"stagiaire", "recrute") cannot leak unrelated offers. Without custom keywords
the mode-merged terms are used, like the other scrapers.
"""
import asyncio
import random
import re
import sys
import threading
import time
from datetime import datetime

from scrapers.base import BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate, PRECISE_SINGLES, domain_token_counts, title_looks_internship
from scrapers.jobposting import (
    parse_jobposting, html_to_text, ld_company, ld_location,
    ld_employment_type, ld_salary, parse_mad_salary, looks_like_challenge,
)

_BASE = "https://joblia.ma"
_REST = f"{_BASE}/wp-json/wp/v2/offre"
_LISTING = f"{_BASE}/offres-emploi/"
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
_FIELDS = "id,date,link,title,excerpt,offre_ville,offre_secteur,offre_contrat,offre_metier"

_COMPANY_SPLIT_RE = re.compile(
    r"\s+(?:recrute|recrute des|ouvre|ouvre des|lance|recherche|organise|publie)\b",
    re.IGNORECASE,
)


def _company_from_title(title: str) -> str:
    m = _COMPANY_SPLIT_RE.search(title or "")
    if m and m.start() >= 2:
        return title[: m.start()].strip(" :,-")
    return ""


def _embedded_term_names(item: dict) -> list:
    names = []
    try:
        for group in (item.get("_embedded") or {}).get("wp:term") or []:
            if isinstance(group, list):
                for term in group:
                    if isinstance(term, dict) and term.get("name"):
                        names.append(str(term["name"]))
            elif isinstance(group, dict) and group.get("name"):
                names.append(str(group["name"]))
    except Exception:
        pass
    return names


def _fallback_detail(html: str, fallback_title: str):
    """HTML extraction for Joblia pages without JobPosting JSON-LD (bulk /
    candidature-spontanee posts). Returns {title, desc_text} or None."""
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return None
    for tag in soup(["script", "style", "nav", "header", "footer", "form", "aside"]):
        tag.decompose()
    h1 = soup.find("h1")
    title = h1.get_text(" ", strip=True) if h1 else (fallback_title or "")
    root = soup.find("article") or soup.find("main") or soup.body or soup
    text = root.get_text("\n")
    lines = []
    for ln in text.split("\n"):
        ln = re.sub(r"\s+", " ", ln).strip()
        if len(ln) >= 3:
            lines.append(ln)
    desc = "\n".join(lines)
    # Drop the duplicated h1/page chrome at the top when present.
    if title and desc.startswith(title):
        desc = desc[len(title):].lstrip("\n ")
    if len(desc) < 200:
        return None
    return {"title": title, "desc_text": desc}


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


class JobliaScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Joblia"

    async def scrape(self) -> list[ScrapedLead]:
        leads_result: list[ScrapedLead] = []
        error_result: list[Exception | None] = [None]

        base_keywords = await self._get_keywords(
            "stage pfe,stagiaire,ingénieur réseau,technicien réseau,"
            "network engineer,cybersecurity,développeur"
        )
        is_custom = await self._has_custom_keywords()
        if is_custom:
            # Board carries the mode; preset terms carry the domain.
            gate_terms = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            gate_terms = await self._get_mode_keywords(base_keywords)
        exclude_terms = await self._get_mode_exclude(
            await self._get_exclude("free,cheap")
        )
        mode = await self._get_mode()
        existing_urls = await self._existing_urls("Joblia")
        max_details = await self._int_setting("joblia_max_details", 30, 1, 100)
        max_pages = await self._int_setting("joblia_max_pages", 8, 1, 20)
        # Mirror-diff cache: links already deep-processed (kept or rejected)
        # in earlier runs are not detail-fetched again.
        seen_cache = await self._load_seen_dict("joblia_seen")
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

                    async with async_playwright() as p:
                        browser = await p.chromium.launch(headless=True)
                        try:
                            ctx = await browser.new_context(
                                user_agent=_USER_AGENT,
                                viewport={"width": 1280, "height": 800},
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

                            page = await ctx.new_page()
                            # Pass Hostinger browser-check once; cookies then
                            # unlock REST + detail requests on this context.
                            await page.goto(_LISTING, wait_until="domcontentloaded", timeout=45_000)
                            await asyncio.sleep(3)
                            try:
                                title = await page.title()
                            except Exception:
                                title = ""
                            if "browser" in (title or "").lower():
                                await asyncio.sleep(5)
                            print("Joblia: browser check passed — scanning REST API")

                            # --- Discovery: paginated REST metadata ---
                            candidates = []
                            seen_links = set()
                            for page_no in range(1, max_pages + 1):
                                url = (
                                    f"{_REST}?per_page=100&page={page_no}"
                                    f"&orderby=date&order=desc&_fields={_FIELDS}&_embed=1"
                                )
                                try:
                                    resp = await ctx.request.get(url, timeout=30_000)
                                except Exception as e:
                                    print(f"Joblia: REST page {page_no} failed: {e}")
                                    break
                                if resp.status != 200:
                                    break  # 400 = past last page
                                try:
                                    _j = resp.json()
                                    items = await _j if asyncio.iscoroutine(_j) else _j
                                except Exception:
                                    break
                                if not items:
                                    break
                                for item in items:
                                    link = (item.get("link") or "").strip()
                                    if not link or link in seen_links or link in existing_urls:
                                        continue
                                    seen_links.add(link)
                                    title = html_to_text(
                                        ((item.get("title") or {}).get("rendered") or "")
                                    )
                                    excerpt = html_to_text(
                                        ((item.get("excerpt") or {}).get("rendered") or "")
                                    )
                                    terms = _embedded_term_names(item)
                                    hay = f"{title} {excerpt} {' '.join(terms)}"
                                    if any(_term_in(hay, ex) for ex in exclude_terms):
                                        continue
                                    if link in seen_cache:
                                        continue
                                    if not passes_domain_gate(title, f"{excerpt} {' '.join(terms)}", gate_terms, is_custom):
                                        continue
                                    _score, _ = domain_token_counts(title, f"{excerpt} {' '.join(terms)}", gate_terms)
                                    if mode == "internship_scout" and title_looks_internship(title):
                                        _score += 5
                                    candidates.append({
                                        "title": title,
                                        "link": link,
                                        "date": item.get("date") or "",
                                        "terms": terms,
                                        "score": _score,
                                    })
                                print(f"Joblia: scanning REST page {page_no} (candidates {len(candidates)})")
                                if len(items) < 100:
                                    break

                            # Rank by domain proof in title, then newest —
                            # detail budget goes to the strongest candidates.
                            candidates.sort(key=lambda c: (c.get("score", 0), c.get("date", "")), reverse=True)
                            print(f"Joblia: {len(candidates)} metadata candidates after preset gate")
                            seen_title_company = set()

                            # --- Details: JSON-LD, authoritative re-verify ---
                            for _di, cand in enumerate(candidates[:max_details], 1):
                                if _di % 5 == 0 or _di == 1:
                                    print(f"Joblia: checking details {_di}/{min(len(candidates), max_details)} (kept {len(leads)} so far)")
                                try:
                                    resp = await ctx.request.get(cand["link"], timeout=30_000)
                                    if resp.status != 200:
                                        continue
                                    html = await resp.text()
                                    if looks_like_challenge(html[:4000]):
                                        print("Joblia: detail hit browser-check, skipping")
                                        continue
                                    seen_new.append(cand["link"])
                                    ld = parse_jobposting(html)
                                    fb = None
                                    if ld:
                                        title = str(ld.get("title") or cand["title"]).strip()
                                        desc_text = html_to_text(str(ld.get("description") or ""))
                                    else:
                                        fb = _fallback_detail(html, cand["title"])
                                        if not fb:
                                            print(f"Joblia: no JobPosting JSON-LD and no usable article text at {cand['link']}")
                                            continue
                                        title, desc_text = fb["title"], fb["desc_text"]
                                    if len(desc_text) < 120:
                                        print(f"Joblia: rejected (short desc): {title}")
                                        continue
                                    full = f"{title}\n{desc_text}"
                                    if any(_term_in(full, ex) for ex in exclude_terms):
                                        print(f"Joblia: rejected (exclude term): {title}")
                                        continue
                                    if not passes_domain_gate(title, desc_text, gate_terms, is_custom):
                                        print(f"Joblia: rejected (domain gate): {title}")
                                        continue
                                    etype = ld_employment_type(ld) if ld else ""
                                    if mode == "internship_scout" and etype and "INTERN" not in etype:
                                        print(f"Joblia: rejected (not INTERN type): {title}")
                                        continue
                                    if mode == "internship_scout" and not etype and not any(
                                        _term_in(title, t) for t in PRECISE_SINGLES | {"pfe", "pfa"}
                                    ):
                                        print(f"Joblia: rejected (not intern-titled): {title}")
                                        continue
                                    if mode == "job_hunter" and "INTERN" in etype:
                                        print(f"Joblia: rejected (INTERN type in job mode): {title}")
                                        continue

                                    location = ld_location(ld) if ld else ""
                                    company = (ld_company(ld) if ld else "") or _company_from_title(title)
                                    dedupe_key = fold_text(title)[:80] + "|" + fold_text(company)
                                    if dedupe_key in seen_title_company:
                                        continue
                                    seen_title_company.add(dedupe_key)
                                    meta_line = " | ".join(cand["terms"])
                                    prefix_parts = []
                                    if location:
                                        prefix_parts.append(f"Location: {location}")
                                    if meta_line:
                                        prefix_parts.append(meta_line)
                                    if etype:
                                        prefix_parts.append(f"Type: {etype}")
                                    description = desc_text
                                    if prefix_parts:
                                        description = "\n".join(prefix_parts) + "\n\n" + description

                                    bmin, bmax, braw, bcurr = ld_salary(ld) if ld else (None, None, "", "USD")
                                    if bmin is None and bmax is None:
                                        bmin, bmax, braw = parse_mad_salary(desc_text)
                                        bcurr = "MAD" if braw else "USD"

                                    leads.append(ScrapedLead(
                                        title=title[:300],
                                        platform="Joblia",
                                        url=cand["link"],
                                        timestamp=(_parse_date(ld.get("datePosted")) if ld else None) or _parse_date(cand["date"]),
                                        author=company,
                                        description=description[:5000],
                                        budget_raw=braw or "",
                                        budget_min=bmin,
                                        budget_max=bmax,
                                        budget_currency=bcurr,
                                    ))
                                    await asyncio.sleep(random.uniform(0.3, 0.8))
                                except Exception as e:
                                    print(f"Joblia: detail error {cand.get('link')}: {e}")
                                    continue
                        finally:
                            await browser.close()
                    return leads

                leads_result.extend(loop.run_until_complete(internal_scrape()))
                loop.close()
            except Exception as e:
                print(f"Joblia scrape error: {e}")
                error_result[0] = e

        thread = threading.Thread(target=run_in_thread)
        thread.start()
        deadline = time.time() + 600
        while thread.is_alive():
            if time.time() > deadline:
                print("Joblia: exceeded 600s budget, returning partial results")
                break
            await asyncio.sleep(0.5)

        if seen_new:
            now_ts = int(datetime.now().timestamp())
            for link in seen_new:
                seen_cache[link] = now_ts
            await self._store_seen_dict("joblia_seen", seen_cache, cap=12000)

        return leads_result
