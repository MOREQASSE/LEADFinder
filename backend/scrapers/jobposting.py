"""Shared JobPosting JSON-LD extraction for job-board scrapers.

Joblia.ma and Stagiaires.ma both embed a schema.org JobPosting object in
<script type="application/ld+json"> with title, description, hiringOrganization,
jobLocation, employmentType and (Stagiaires) baseSalary. Parsing that typed
structure is far more reliable than scraping presentational DOM classes.
"""
import json
import re

_CHALLENGE_MARKERS = (
    "additional verification required",
    "verify you are human",
    "checking your browser",
    "ray id",
    "attention required",
    "captcha",
    "just a moment",
)


def looks_like_challenge(text: str) -> bool:
    low = (text or "")[:4000].lower()
    return any(m in low for m in _CHALLENGE_MARKERS)


def _iter_ld_objects(parsed):
    """Yield every dict in a parsed JSON-LD block (handles @graph and lists)."""
    if isinstance(parsed, list):
        for item in parsed:
            yield from _iter_ld_objects(item)
    elif isinstance(parsed, dict):
        yield parsed
        graph = parsed.get("@graph")
        if isinstance(graph, list):
            for item in graph:
                yield from _iter_ld_objects(item)


def parse_jobposting(html: str):
    """Return the first JobPosting dict from JSON-LD blocks, or None."""
    if not html:
        return None
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return None
    for sc in soup.find_all("script", type="application/ld+json"):
        raw = sc.get_text() or ""
        if "JobPosting" not in raw:
            continue
        try:
            parsed = json.loads(raw)
        except Exception:
            try:
                # Some boards (Rekrute) emit raw control characters inside
                # JSON strings — lenient parsing recovers the JobPosting.
                parsed = json.loads(raw, strict=False)
            except Exception:
                continue
        for obj in _iter_ld_objects(parsed):
            if obj.get("@type") == "JobPosting":
                return obj
    return None


def html_to_text(html: str) -> str:
    """Strip HTML to clean single-spaced text (paragraph-aware via <br>/<p>)."""
    if not html:
        return ""
    try:
        from bs4 import BeautifulSoup
        text = BeautifulSoup(html, "html.parser").get_text("\n")
    except Exception:
        text = re.sub(r"<[^>]+>", "\n", html)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in text.split("\n")]
    return "\n".join(ln for ln in lines if ln)


def ld_company(ld: dict) -> str:
    org = ld.get("hiringOrganization") or {}
    if isinstance(org, dict):
        return str(org.get("name") or "").strip()
    return str(org or "").strip()


def ld_location(ld: dict) -> str:
    loc = ld.get("jobLocation") or {}
    if isinstance(loc, dict):
        addr = loc.get("address") or {}
        if isinstance(addr, dict):
            return str(addr.get("addressLocality") or addr.get("addressRegion") or "").strip()
        return str(addr or "").strip()
    if isinstance(loc, list) and loc:
        return ld_location({"jobLocation": loc[0]})
    return str(loc or "").strip()


def ld_employment_type(ld: dict) -> str:
    et = ld.get("employmentType") or ""
    if isinstance(et, list):
        return ",".join(str(x) for x in et if x).upper()
    return str(et).upper()


def ld_salary(ld: dict):
    """Return (budget_min, budget_max, budget_raw, currency) from baseSalary."""
    bs = ld.get("baseSalary")
    items = bs if isinstance(bs, list) else [bs] if bs else []
    for item in items:
        if not isinstance(item, dict):
            continue
        cur = str(item.get("currency") or item.get("priceCurrency") or "MAD").upper()
        try:
            lo = float(item["minPrice"]) if item.get("minPrice") not in (None, "") else None
            hi = float(item["maxPrice"]) if item.get("maxPrice") not in (None, "") else None
        except (TypeError, ValueError):
            continue
        if lo is None and hi is None:
            continue
        unit = str(item.get("unitText") or "").upper()
        suffix = f"/{unit}" if unit else ""
        if lo is not None and hi is not None and lo != hi:
            raw = f"{lo:g}\u2013{hi:g} {cur}{suffix}"
        elif hi is not None:
            raw = f"{hi:g} {cur}{suffix}"
        else:
            raw = f"{lo:g} {cur}{suffix}"
        return lo, hi, raw, cur
    return None, None, "", "MAD"


_MAD_RANGE_RE = re.compile(
    r"(\d{2,3}(?:[\s.,]\d{3})+|\d{3,7})\s*(?:\u00e0|-|to)\s*(\d{2,3}(?:[\s.,]\d{3})+|\d{3,7})\s*(?:MAD|DH|dirhams?)",
    re.IGNORECASE,
)
_MAD_SINGLE_RE = re.compile(
    r"(\d{2,3}(?:[\s.,]\d{3})+|\d{3,7})\s*(?:MAD|DH|dirhams?)",
    re.IGNORECASE,
)


def _mad_number(s: str):
    try:
        v = float(re.sub(r"[^\d]", "", s))
        return v if 100 <= v <= 10_000_000 else None
    except Exception:
        return None


def parse_mad_salary(text: str):
    """Conservative MAD salary extraction; returns (min, max, raw) or Nones."""
    if not text:
        return None, None, ""
    m = _MAD_RANGE_RE.search(text)
    if m:
        lo, hi = _mad_number(m.group(1)), _mad_number(m.group(2))
        if lo and hi:
            if lo > hi:
                lo, hi = hi, lo
            return lo, hi, f"{lo:g}\u2013{hi:g} MAD"
    m = _MAD_SINGLE_RE.search(text)
    if m:
        v = _mad_number(m.group(1))
        if v:
            return v, None, f"{v:g} MAD"
    return None, None, ""
