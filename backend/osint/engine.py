import asyncio
import re
import time
from dataclasses import dataclass, field

from osint.board_domains import is_board_domain, host_of
from osint.email_generator import generate_email_patterns, extract_domain
from osint.email_verifier import verify_emails_batch, EmailVerification
from osint.google_dork import google_dork, GoogleFinding
from osint.social_crossref import cross_reference, SocialResult
from osint.website_scraper import scrape_website, scrape_with_playwright, scrape_urls_with_playwright, ScrapedContact, _is_valid_email, _phone_acceptable
from osint.llm_extract import extract_with_llm, LLMContact
from osint.domain_checker import domain_can_receive_email

EMAIL_RE = re.compile(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}")
PHONE_RE = re.compile(r"\+?\d[\d\s().\-]{6,}\d")

ROLE_MAILBOXES = ("recrutement", "rh", "hr", "jobs", "carrieres", "talents", "contact", "recrutementrh")


def extract_jd_findings(page_text: str) -> list[dict]:
    """Contacts printed INSIDE the job-description body (the clean stored
    description, no board header/footer). Recruiter instructions here are
    valid even when the address is a board-relay address — those are kept
    with capped confidence and flagged as relays."""
    findings = []
    text = page_text or ""
    if not text:
        return findings
    for email in EMAIL_RE.findall(text):
        email = email.lower()
        if is_board_domain(email):
            findings.append({
                "type": "email", "value": email, "source": "jd_body",
                "source_url": "", "confidence": 0.55, "relay": True,
            })
        elif _is_valid_email(email):
            findings.append({
                "type": "email", "value": email, "source": "jd_body",
                "source_url": "", "confidence": 0.95,
            })
    for m in PHONE_RE.finditer(text):
        phone = m.group(0).strip()
        context = text[max(0, m.start() - 40):m.start()]
        if _phone_acceptable(phone, context):
            findings.append({
                "type": "phone", "value": phone, "source": "jd_body",
                "source_url": "", "confidence": 0.85,
            })
    return findings


def _filter_invalid_domains(findings: list[dict]) -> list[dict]:
    """Drop board-domain contacts (the platform's own reception info) and
    emails whose domain can't receive mail. JD-body relays are the sole
    exception: kept, confidence capped at 0.55."""
    filtered = []
    for f in findings:
        is_jd = f.get("source") == "jd_body"
        if f.get("type") == "email" and f.get("value"):
            value = f["value"]
            if is_board_domain(value):
                if not is_jd:
                    continue
                f = {**f, "confidence": min(float(f.get("confidence", 0.55)), 0.55), "relay": True}
            elif f.get("source_url") and is_board_domain(f["source_url"]) and not is_jd:
                continue
            domain = value.split("@")[1].lower() if "@" in value else ""
            if domain and not is_board_domain(domain) and not domain_can_receive_email(domain):
                continue
        if f.get("type") == "phone" and f.get("source_url") and is_board_domain(f["source_url"]) and not is_jd:
            continue
        filtered.append(f)
    return filtered


@dataclass
class OSINTResult:
    email: str | None = None
    phone: str | None = None
    confidence: float = 0.0
    source: str = ""
    verified: bool = False
    all_findings: list = field(default_factory=list)
    method_breakdown: dict = field(default_factory=dict)
    elapsed_seconds: float = 0.0


async def _run_google_dork(author, company):
    """Google dorking with timeout. Returns (findings, count, result_urls)."""
    try:
        findings, result_urls = await asyncio.wait_for(google_dork(author, company), timeout=12)
        results = []
        for f in findings:
            results.append({
                "type": "email" if f.email else "phone",
                "value": f.email or f.phone,
                "source": "google",
                "source_url": f.source_url,
                "confidence": f.confidence,
            })
        return results, len(findings), result_urls
    except Exception:
        return [], 0, []


async def _run_email_patterns(author, company_url=None, company=None, company_domain=None):
    """Email patterns ONLY on a verified company domain — never a board
    domain, never a guessed unchecked domain. Role mailboxes plus person
    patterns (when the author looks like a person's name) are SMTP-probed;
    catch-all acceptance means 'plausible', never 'verified'."""
    domain = host_of(company_domain) if company_domain else None
    if not domain and company_url and not is_board_domain(company_url):
        domain = extract_domain(company_url)
    if not domain or "." not in domain or is_board_domain(domain):
        return [], 0, 0

    patterns: list[str] = []
    # Person patterns learned-applied only for plausible person names.
    author_clean = (author or "").strip()
    if author_clean and len(author_clean.split()) >= 2 and len(author_clean) <= 40:
        patterns.extend(generate_email_patterns(author_clean, domain)[:6])
    for role in ROLE_MAILBOXES:
        candidate = f"{role}@{domain}"
        if candidate not in patterns:
            patterns.append(candidate)
    patterns = patterns[:12]
    if not patterns:
        return [], 0, 0

    try:
        verifications = await asyncio.wait_for(verify_emails_batch(patterns), timeout=25)
        results = []
        valid_count = 0
        for v in verifications:
            if not v.email or is_board_domain(v.email):
                continue
            is_role = v.email.split("@")[0] in ROLE_MAILBOXES
            if v.valid and not v.catch_all:
                valid_count += 1
                conf = 0.7 if is_role else 0.8
            elif v.catch_all:
                conf = 0.25
            else:
                conf = 0.1
            results.append({
                "type": "email",
                "value": v.email,
                "source": "email_pattern",
                "confidence": conf,
                "verified": bool(v.valid and not v.catch_all),
                "catch_all": v.catch_all,
            })
        return results, len(patterns), valid_count
    except Exception:
        return [], 0, 0


async def _run_social_crossref(author):
    """Social cross-reference with timeout."""
    try:
        social_results = await asyncio.wait_for(cross_reference(author), timeout=10)
        results = []
        for r in social_results:
            if r.email:
                results.append({
                    "type": "email",
                    "value": r.email,
                    "source": r.platform,
                    "source_url": r.url,
                    "confidence": 0.75,
                })
        return results, len(social_results)
    except Exception:
        return [], 0


async def _run_website_scraper(company_url):
    """Website scraping with timeout. Board URLs are never scraped —
    their chrome belongs to the platform, not the company."""
    if not company_url or is_board_domain(company_url):
        return [], 0

    try:
        scraped = await asyncio.wait_for(scrape_website(company_url), timeout=10)
        results = []
        for s in scraped:
            if s.email:
                results.append({
                    "type": "email",
                    "value": s.email,
                    "source": "website",
                    "source_url": s.source_url,
                    "confidence": s.confidence,
                })
            elif s.phone:
                results.append({
                    "type": "phone",
                    "value": s.phone,
                    "source": "website",
                    "source_url": s.source_url,
                    "confidence": s.confidence,
                })
        return results, len(scraped)
    except Exception:
        return [], 0


async def _run_deep_scrape(google_urls: list[str], company_url: str | None) -> list[dict]:
    """Deep-scrape Google result URLs with Playwright JS rendering.
    Catches contacts from JS-heavy pages that static HTML misses."""
    findings = []

    urls = [u for u in google_urls if not is_board_domain(u)]
    if company_url and not is_board_domain(company_url) and company_url not in urls:
        urls.insert(0, company_url)

    if not urls:
        return []

    try:
        scraped = await asyncio.wait_for(
            scrape_urls_with_playwright(urls, max_urls=5), timeout=30
        )
        for s in scraped:
            if s.email:
                findings.append({
                    "type": "email",
                    "value": s.email,
                    "source": "deep_scrape",
                    "source_url": s.source_url,
                    "confidence": min(s.confidence + 0.1, 1.0),
                })
            elif s.phone:
                findings.append({
                    "type": "phone",
                    "value": s.phone,
                    "source": "deep_scrape",
                    "source_url": s.source_url,
                    "confidence": min(s.confidence + 0.1, 1.0),
                })
    except Exception:
        pass

    return findings


async def run_osint_cascade(
    author: str,
    company: str = None,
    company_url: str = None,
    page_text: str = None,
    skip_llm: bool = False,
    db=None,
    company_domain: str = None,
    company_website: str = None,
) -> OSINTResult:
    """
    Run the full OSINT cascade in parallel:
    0. Job-description body (clean text, no board chrome) — highest tier
    1. Google dorking (DuckDuckGo/Bing fallback)
    2. Email patterns on the VERIFIED company domain only + SMTP probing
    3. Social cross-reference (GitHub, Keybase, Twitter)
    4. Verified-company website scraping (never board URLs)
    5. LLM fallback (only if no high-confidence email found)
    Board-domain contacts are discarded, except JD-body relays (capped).
    """
    start = time.time()
    all_findings = []
    breakdown = {}
    google_urls = []

    # Board posting URLs are never the company's website.
    effective_url = company_website or (company_url if company_url and not is_board_domain(company_url) else None)
    effective_domain = host_of(company_domain) if company_domain else (extract_domain(effective_url) if effective_url else None)
    if effective_domain and is_board_domain(effective_domain):
        effective_domain = None

    jd_findings = extract_jd_findings(page_text or "")
    if jd_findings:
        all_findings.extend(jd_findings)
        breakdown["jd_body"] = len(jd_findings)

    # Run methods 1-4 in parallel
    tasks = [
        _run_google_dork(author, company),
        _run_email_patterns(author, effective_url, company, company_domain=effective_domain),
        _run_social_crossref(author),
        _run_website_scraper(effective_url),
    ]

    results = await asyncio.gather(*tasks, return_exceptions=True)

    for i, result in enumerate(results):
        if isinstance(result, Exception):
            continue
        findings, *stats = result
        all_findings.extend(findings)
        if i == 0:
            breakdown["google"] = stats[0] if stats else 0
            google_urls = stats[1] if len(stats) > 1 else []
        elif i == 1:
            breakdown["email_pattern"] = stats[0] if stats else 0
            breakdown["email_verified"] = stats[1] if len(stats) > 1 else 0
        elif i == 2:
            breakdown["social"] = stats[0] if stats else 0
        elif i == 3:
            breakdown["website"] = stats[0] if stats else 0

    # Deep scrape phase: visit Google result URLs with JS rendering
    # Triggers when we found URLs but have few contacts (JS-heavy pages may need rendering)
    email_findings_count = sum(1 for f in all_findings if f["type"] == "email")
    if google_urls and email_findings_count < 3:
        deep_findings = await _run_deep_scrape(google_urls, effective_url)
        if deep_findings:
            all_findings.extend(deep_findings)
            breakdown["deep_scrape"] = len(deep_findings)

    # Method 5: LLM fallback (only if no high-confidence email found)
    has_high_conf_email = any(
        f["confidence"] >= 0.7 for f in all_findings if f["type"] == "email"
    )
    if not skip_llm and not has_high_conf_email and page_text:
        try:
            llm_results = await asyncio.wait_for(
                extract_with_llm(page_text, author, company or "", db=db), timeout=10
            )
            for r in llm_results:
                if r.email:
                    all_findings.append({
                        "type": "email",
                        "value": r.email,
                        "source": "llm",
                        "confidence": r.confidence,
                    })
                elif r.phone:
                    all_findings.append({
                        "type": "phone",
                        "value": r.phone,
                        "source": "llm",
                        "confidence": r.confidence,
                    })
            breakdown["llm"] = len(llm_results)
        except Exception:
            breakdown["llm"] = 0

    # Filter out emails from domains that can't receive email
    all_findings = _filter_invalid_domains(all_findings)

    # Pick the best result
    best_email = None
    best_phone = None
    best_email_conf = 0
    best_phone_conf = 0

    # Reliability floors: catch-all pattern guesses (0.25) and bare-blob
    # phones must never become the stored contact.
    for f in all_findings:
        conf = f.get("confidence", 0)
        if f["type"] == "email" and conf >= 0.4 and conf > best_email_conf:
            best_email = f["value"]
            best_email_conf = conf
        elif f["type"] == "phone" and conf >= 0.5 and conf > best_phone_conf:
            best_phone = f["value"]
            best_phone_conf = conf

    # Deduplicate findings
    seen = set()
    deduped = []
    for f in all_findings:
        key = (f["type"], f["value"])
        if key not in seen:
            seen.add(key)
            deduped.append(f)

    elapsed = round(time.time() - start, 2)

    return OSINTResult(
        email=best_email,
        phone=best_phone,
        confidence=max(best_email_conf, best_phone_conf),
        source=next((f["source"] for f in deduped if f["value"] == best_email or f["value"] == best_phone), ""),
        verified=any(f.get("verified") for f in deduped if f["value"] == best_email),
        all_findings=deduped,
        method_breakdown=breakdown,
        elapsed_seconds=elapsed,
    )
