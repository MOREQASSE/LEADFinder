"""ANAPEC scraper (Morocco public employment agency — anapec.ma).

Transport (verified live, Dec 2026): the offers listing at
``https://anapec.ma/chercheurs/offres`` is server-rendered and links to legacy
detail pages on the sigec application
(``https://www.anapec.org/sigec-app-rv/fr/entreprises/bloc_offre_home/{id}/display``).
The listing shows the latest ~15 offers (its ``?page=`` parameter is ignored),
each detail page is old-style HTML with labelled sections
(Description de l'entreprise / Description de Poste / Profil recherché),
contract type, workplace and date as labelled lines.

TLS note: this machine's Python trust store rejects ANAPEC's certificate
chain (browsers accept it), so this client explicitly uses ``verify=False``
for GETs to anapec.ma / anapec.org only.

Relevance is honest: ANAPEC volume is dominated by operator/public-sector
postings, so yield for a network/telecom PFE preset is expected to be low —
the preset gate decides, nothing is force-fitted.
"""
import asyncio
import random
import re
from datetime import datetime

import httpx

from scrapers.base import (
    BaseScraper, ScrapedLead, _term_in, fold_text, passes_domain_gate,
    title_looks_internship, is_connection_error,
)
from scrapers.jobposting import looks_like_challenge

_LISTING = "https://anapec.ma/chercheurs/offres"
_DETAIL_BASE = "https://www.anapec.org/sigec-app-rv/fr/entreprises/bloc_offre_home"
_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)
_ID_RE = re.compile(r"bloc_offre_home/(\d+)/display")


def _section_text(body: str, start_marker: str, end_markers) -> str:
    start = body.find(start_marker)
    if start < 0:
        return ""
    end = len(body)
    for marker in end_markers:
        idx = body.find(marker, start + len(start_marker))
        if 0 <= idx < end:
            end = idx
    return body[start:end].strip()


def _parse_detail(html: str):
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
        for tag in soup(["script", "style", "nav", "header", "footer"]):
            tag.decompose()
    except Exception:
        return None

    title = ""
    if soup.title:
        title = soup.title.get_text(" ", strip=True)
    title = re.sub(r"^\(\d+\)\s*", "", title).strip()

    body = soup.get_text("\n", strip=True)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in body.split("\n")]
    body = "\n".join(ln for ln in lines if ln)

    entreprise = _section_text(body, "Description de l'entreprise", ["Description de Poste"])
    poste = _section_text(body, "Description de Poste", ["Profil recherché", "Partager sur"])
    profil = _section_text(body, "Profil recherché", ["Partager sur", "Guide d'utilisation", "Conditions d'utilisation"])

    desc_parts = [p for p in (entreprise, poste, profil) if p]
    desc_text = "\n\n".join(desc_parts)
    if len(desc_text) < 120:
        return None
    if not title:
        m = re.search(r"\((?:\d+)\)\s*([^\n]+)", body)
        title = m.group(1).strip() if m else ""

    loc_m = re.search(r"Lieu de travail\s*:\s*([^\n]+)", body, re.IGNORECASE)
    location = loc_m.group(1).strip() if loc_m else ""
    type_m = re.search(r"Type de contrat\s*:\s*([^\n]+)", body, re.IGNORECASE)
    ctype = type_m.group(1).strip() if type_m else ""
    date_m = re.search(r"Date\s*:\s*(\d{2}/\d{2}/\d{4})", body)
    posted = None
    if date_m:
        try:
            posted = datetime.strptime(date_m.group(1), "%d/%m/%Y")
        except Exception:
            posted = None
    author_m = re.search(r"Entreprise\s*:\s*([^\n]+)", body, re.IGNORECASE)
    company = author_m.group(1).strip() if author_m else ""

    return {
        "title": title,
        "desc_text": desc_text,
        "location": location,
        "contract_type": ctype,
        "date": posted,
        "company": company,
    }


class AnapecScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "ANAPEC"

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
        existing_urls = await self._existing_urls("ANAPEC")
        max_details = await self._int_setting("anapec_max_details", 20, 1, 100)
        max_pages = await self._int_setting("anapec_max_pages", 3, 1, 10)
        seen_cache = await self._load_seen_dict("anapec_seen")
        processed_this_run = {}
        skipped_seen = 0

        # ANAPEC's cert chain is rejected by this machine's Python trust store
        # (browsers accept it) — verify=False scoped to this client only.
        async with httpx.AsyncClient(
            headers={"User-Agent": _USER_AGENT}, timeout=30,
            follow_redirects=True, verify=False,
        ) as client:
            # Discovery: first listing page, then follow any pagination
            # links it contains (best-effort; ?page= is documented ignored,
            # so absence of links simply means the single proven page).
            listing_pages = [_LISTING]
            page_htmls = []
            try:
                resp = await client.get(_LISTING)
                if resp.status_code != 200:
                    print(f"ANAPEC: listing returned {resp.status_code}")
                    return leads
                listing_html = resp.text
            except Exception as e:
                print(f"ANAPEC: listing fetch failed: {e}")
                return leads

            if looks_like_challenge(listing_html[:4000]):
                print("ANAPEC: listing looks like a challenge page")
                return leads
            page_htmls.append(listing_html)
            try:
                from urllib.parse import urljoin
                extra_pages = []
                for href in re.findall(r'href="([^"]*page[^"]*)"', listing_html):
                    full = urljoin(_LISTING, href.replace("&amp;", "&"))
                    if full.startswith("http") and full not in listing_pages and full not in extra_pages:
                        extra_pages.append(full)
                for extra in extra_pages[: max_pages - 1]:
                    try:
                        r2 = await client.get(extra)
                        if r2.status_code == 200 and not looks_like_challenge(r2.text[:4000]):
                            page_htmls.append(r2.text)
                            listing_pages.append(extra)
                    except Exception:
                        continue
            except Exception:
                pass

            offer_ids = []
            seen_ids = set()
            for html in page_htmls:
                for oid in _ID_RE.findall(html):
                    url = f"{_DETAIL_BASE}/{oid}/display"
                    if oid in seen_ids or url in existing_urls:
                        continue
                    seen_ids.add(oid)
                    if oid in seen_cache:
                        skipped_seen += 1
                        continue
                    offer_ids.append((int(oid), url))
            # Highest ids are the newest offers — spend the detail budget there.
            offer_ids.sort(key=lambda t: t[0], reverse=True)
            offer_urls = [u for _, u in offer_ids]
            print(f"ANAPEC: {len(page_htmls)} listing page(s), {len(offer_urls)} unseen offer(s) ({skipped_seen} skipped via mirror cache)")

            seen_title_company = set()
            conn_failures = 0
            for url in offer_urls[:max_details]:
                try:
                    resp = await client.get(url)
                    if resp.status_code != 200:
                        continue
                    html = resp.text
                    conn_failures = 0
                    _oid_m = _ID_RE.search(url)
                    if _oid_m:
                        processed_this_run[_oid_m.group(1)] = int(datetime.now().timestamp())
                    if looks_like_challenge(html[:4000]):
                        continue
                    parsed = _parse_detail(html)
                    if not parsed:
                        continue
                    title = parsed["title"]
                    desc_text = parsed["desc_text"]
                    full = f"{title}\n{desc_text}"
                    if any(_term_in(full, ex) for ex in exclude_terms):
                        continue
                    if not passes_domain_gate(title, desc_text, gate_terms, is_custom):
                        continue

                    ctype_fold = fold_text(parsed["contract_type"])
                    is_intern = (
                        ctype_fold in ("stage", "pfe", "stagiaire")
                        or "stage" in ctype_fold
                        or title_looks_internship(title)
                    )
                    if mode == "internship_scout" and not is_intern:
                        continue
                    if mode == "job_hunter" and is_intern:
                        continue

                    dedupe_key = fold_text(title)[:80] + "|" + fold_text(parsed["company"])
                    if dedupe_key in seen_title_company:
                        continue
                    seen_title_company.add(dedupe_key)

                    prefix = []
                    if parsed["location"]:
                        prefix.append(f"Location: {parsed['location']}")
                    if parsed["contract_type"]:
                        prefix.append(f"Type: {parsed['contract_type']}")
                    description = desc_text
                    if prefix:
                        description = "\n".join(prefix) + "\n\n" + description

                    leads.append(ScrapedLead(
                        title=title[:300],
                        platform="ANAPEC",
                        url=url,
                        timestamp=parsed["date"],
                        author=parsed["company"],
                        description=description[:5000],
                    ))
                except Exception as e:
                    conn_failures = conn_failures + 1 if is_connection_error(e) else 0
                    print(f"ANAPEC: detail error {url}: {e}")
                    if conn_failures >= 5:
                        print("ANAPEC: DNS/connection failing repeatedly — aborting run cleanly")
                        break
                    continue
                await asyncio.sleep(random.uniform(0.4, 0.9))

        if processed_this_run:
            seen_cache.update(processed_this_run)
            await self._store_seen_dict("anapec_seen", seen_cache, cap=8000)
        print(f"ANAPEC: kept {len(leads)} leads ({len(processed_this_run)} newly processed, {skipped_seen} skipped via mirror cache)")
        return leads
