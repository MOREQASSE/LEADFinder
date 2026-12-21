"""Identity-first company domain resolution + per-company cache.

Never returns a job-board domain. A domain is only "verified" when its
homepage actually loads and contains the company name, and (for email
use) it can receive mail. When nothing verifies, returns None and the
hunter must honestly report "unavailable" instead of guessing.
"""
import asyncio
import re
import unicodedata
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import httpx

from osint.board_domains import is_board_domain, host_of

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
FREE_MAIL = {
    "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com",
    "icloud.com", "protonmail.com", "yahoo.fr", "orange.ma", "gmail.fr",
}
GENERIC_TOKENS = {
    "maroc", "morocco", "ma", "services", "service", "group", "groupe",
    "solutions", "consulting", "technologies", "technology", "tech",
    "international", "global", "company", "sarl", "sa", "sarlau", "sas",
    "holding", "industries", "trading", "corp", "ltd", "llc", "inc",
    "the", "and", "des", "de", "du", "la", "le", "les", "au",
}
POSITIVE_TTL_DAYS = 90
NEGATIVE_TTL_DAYS = 7


@dataclass
class ResolvedCompany:
    domain: str | None = None
    website_url: str | None = None
    source: str = ""
    confidence: float = 0.0


def _fold(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    return text.lower()


def company_key(name: str) -> str:
    folded = _fold(name or "")
    folded = re.sub(r"[^a-z0-9]+", " ", folded)
    return " ".join(folded.split()).strip()[:200]


def _name_tokens(name: str) -> list[str]:
    tokens = [t for t in re.sub(r"[^a-z0-9]+", " ", _fold(name or "")).split() if len(t) >= 3]
    return tokens


def _strong_tokens(name: str) -> list[str]:
    return [t for t in _name_tokens(name) if t not in GENERIC_TOKENS] or _name_tokens(name)


def _slug_variants(name: str) -> list[str]:
    folded = re.sub(r"[^a-z0-9]+", "", _fold(name or ""))
    hyphen = re.sub(r"[^a-z0-9]+", "-", _fold(name or "")).strip("-")
    out = []
    for v in (folded, hyphen):
        if v and v not in out:
            out.append(v)
    return out


def _jd_email_domains(page_text: str) -> list[str]:
    domains = []
    for email in EMAIL_RE.findall(page_text or ""):
        domain = host_of(email)
        if domain and domain not in FREE_MAIL and not is_board_domain(domain) and domain not in domains:
            domains.append(domain)
    return domains


def _name_matches(text: str, name: str) -> bool:
    folded_text = _fold(text)
    slug = re.sub(r"[^a-z0-9]+", "", _fold(name or ""))
    if slug and len(slug) >= 4 and slug in re.sub(r"[^a-z0-9]+", "", folded_text):
        return True
    strong = _strong_tokens(name)
    if not strong:
        return False
    hits = sum(1 for t in strong if t in folded_text)
    return hits >= max(1, (len(strong) + 1) // 2)


_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8",
}


async def _verify_domain(domain: str, name: str) -> ResolvedCompany | None:
    """Fetch homepage; verified iff it loads and contains the company name."""
    from osint.domain_checker import domain_can_receive_email

    domain = host_of(domain)
    if not domain or "." not in domain or is_board_domain(domain):
        return None
    for scheme in ("https", "http"):
        url = f"{scheme}://{domain}"
        try:
            async with httpx.AsyncClient(timeout=8, follow_redirects=True, headers=_HEADERS) as client:
                resp = await client.get(url)
            if resp.status_code != 200 or not resp.text:
                continue
            final_host = host_of(str(resp.url))
            if is_board_domain(final_host):
                return None
            if not _name_matches(resp.text[:20000], name):
                continue
            can_mail = False
            try:
                can_mail = await asyncio.get_event_loop().run_in_executor(
                    None, domain_can_receive_email, domain
                )
            except Exception:
                can_mail = False
            return ResolvedCompany(
                domain=domain,
                website_url=str(resp.url),
                source="verified_homepage",
                confidence=0.9 if can_mail else 0.75,
            )
        except Exception:
            continue
    return None


async def _candidates_from_search(name: str) -> list[str]:
    """Candidate host roots from web search for the company name."""
    hosts: list[str] = []
    try:
        from osint.google_dork import _search_duckduckgo, _search_bing, USER_AGENTS
        import random

        queries = [f'"{name}" contact Maroc', f'"{name}" site officiel', f'"{name}"']
        async with httpx.AsyncClient(timeout=12, follow_redirects=True) as client:
            for q in queries[:2]:
                results = await _search_duckduckgo(q, client)
                if not results:
                    results = await _search_bing(q, client)
                for r in results:
                    url = (r.get("url") or "").strip()
                    if url.startswith("//"):
                        url = "https:" + url
                    if not url.startswith("http"):
                        # DDG url field is sometimes a display host
                        url = "https://" + url.split("/")[0] if "." in url else ""
                    host = host_of(url)
                    if host and host not in hosts and not is_board_domain(host):
                        hosts.append(host)
                if hosts:
                    break
    except Exception:
        pass
    return hosts[:6]


def _guessed_domains(name: str) -> list[str]:
    domains = []
    for slug in _slug_variants(name):
        for tld in ("ma", "com.ma", "com", "net"):
            d = f"{slug}.{tld}"
            if d not in domains and not is_board_domain(d):
                domains.append(d)
    return domains


async def resolve_company_domain(company_name: str, page_text: str = "") -> ResolvedCompany:
    """Resolve + verify the company's official domain. Never a board domain."""
    name = (company_name or "").strip()
    if not name or len(_strong_tokens(name)) == 0:
        return ResolvedCompany()

    candidates: list[tuple[str, str]] = []  # (domain, source)
    seen = set()

    def add(domain: str, source: str):
        domain = host_of(domain)
        if domain and "." in domain and domain not in seen and not is_board_domain(domain):
            seen.add(domain)
            candidates.append((domain, source))

    for d in _jd_email_domains(page_text):
        add(d, "jd_email_domain")
    for d in await _candidates_from_search(name):
        add(d, "search")

    # Verify JD/search candidates first.
    for domain, _src in candidates:
        verified = await _verify_domain(domain, name)
        if verified:
            verified.source = _src
            return verified

    # Fall back to guessed domains — only kept if the site itself verifies.
    for domain in _guessed_domains(name):
        if domain in seen:
            continue
        verified = await _verify_domain(domain, name)
        if verified:
            verified.source = "guessed_verified"
            return verified

    return ResolvedCompany()


# ── Per-company cache (CompanyProfile) ──────────────────────────────

def _as_naive(dt):
    if dt is None:
        return None
    if getattr(dt, "tzinfo", None) is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def cache_is_fresh(profile) -> bool:
    updated = _as_naive(getattr(profile, "updated_at", None))
    if updated is None:
        return False
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    ttl = POSITIVE_TTL_DAYS if (profile.domain or profile.contact_email) else NEGATIVE_TTL_DAYS
    return updated >= now - timedelta(days=ttl)


async def get_cached_company(db, name: str):
    """Return fresh CompanyProfile for this company, or None (stale/absent)."""
    if db is None or not name:
        return None
    key = company_key(name)
    if not key:
        return None
    try:
        from sqlalchemy import select
        from models import CompanyProfile

        result = await db.execute(select(CompanyProfile).where(CompanyProfile.company_key == key))
        profile = result.scalar_one_or_none()
        if profile and cache_is_fresh(profile):
            return profile
    except Exception:
        pass
    return None


async def upsert_company_cache(db, name: str, domain=None, website_url=None,
                             contact_email=None, contact_phone=None,
                             confidence: float = 0.0, source: str = ""):
    """Persist hunt outcome (positive or negative) without clobbering a
    known-good profile with an empty result."""
    if db is None or not name:
        return
    key = company_key(name)
    if not key:
        return
    try:
        from sqlalchemy import select
        from models import CompanyProfile

        result = await db.execute(select(CompanyProfile).where(CompanyProfile.company_key == key))
        profile = result.scalar_one_or_none()
        if profile is None:
            profile = CompanyProfile(company_key=key, company_name=name)
            db.add(profile)
        # Don't erase verified data with a failed re-hunt.
        if domain and not is_board_domain(domain):
            profile.domain = domain
        if website_url and not is_board_domain(website_url):
            profile.website_url = website_url
        if contact_email and not is_board_domain(contact_email):
            profile.contact_email = contact_email
        if contact_phone:
            profile.contact_phone = contact_phone
        if confidence and confidence >= (profile.confidence or 0):
            profile.confidence = confidence
        if source:
            profile.source = source
        if not profile.company_name:
            profile.company_name = name
        await db.commit()
    except Exception:
        try:
            await db.rollback()
        except Exception:
            pass
