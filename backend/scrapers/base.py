from abc import ABC, abstractmethod
from datetime import datetime
from typing import Optional

# Single-word terms precise enough to match alone (token-aware): internship
# vocabulary with (almost) no everyday false positives. Shared by the strict
# keyword builder and firehose sources (Mastodon) that need preset+precision.
PRECISE_SINGLES = {
    "intern", "internship", "internships", "stage", "stages",
    "stagiaire", "stagiaires", "fresher", "freshers",
    "apprentice", "apprentices", "alternance", "apprenti", "apprentis",
    "trainee", "trainees",
}


def fold_text(text: str) -> str:
    """Lowercase + strip accents/diacritics (FR listings write réseau/telecom/
    ingénieur inconsistently; preset terms may use any spelling)."""
    import unicodedata
    s = unicodedata.normalize("NFD", str(text or "").lower())
    return "".join(c for c in s if not unicodedata.combining(c))


def _term_in(text_lower: str, term: str) -> bool:
    """Match a keyword/exclude term: phrases as substrings, single words as
    whole tokens (with optional plural) so `intern` doesn't match `internal`
    and `stage` doesn't match `staging`. Accent-folded on both sides so
    `réseau` in a title matches keyword `reseau` and vice versa."""
    import re
    t = fold_text(term.strip())
    if not t:
        return False
    hay = fold_text(text_lower)
    if " " in t:
        return t in hay
    return re.search(r"(?<![a-z0-9])" + re.escape(t) + r"s?(?![a-z0-9])", hay) is not None


# Tokens that carry mode (not domain) signal. For job boards the board itself
# carries the mode, so the preset gate must require a *domain* token from the
# user's keywords — a bare "stage" must not pass a network/telecom preset.
GENERIC_GATE_TOKENS = {
    "stage", "stages", "stagiaire", "stagiaires", "intern", "interns",
    "internship", "internships", "pfe", "pfa", "offre", "offres", "emploi",
    "job", "jobs", "position", "trainee", "trainees", "alternance",
    "apprenti", "apprentis", "fresher", "graduate",
}


def _norm_token(tok: str) -> str:
    t = fold_text(tok)
    if len(t) > 3 and t.endswith("s"):
        t = t[:-1]
    return t


def _domain_tokens(terms) -> set:
    out = set()
    for term in terms or []:
        for tok in fold_text(term).replace("-", " ").split():
            n = _norm_token(tok)
            if len(n) >= 3 and n not in GENERIC_GATE_TOKENS and not n.isdigit():
                out.add(n)
    return out


def passes_preset_gate(title: str, text: str, preset_terms, is_custom: bool) -> bool:
    """Accuracy gate for board scrapers (Joblia/Stagiaires).

    Custom preset: accept only if a full preset term matches the TITLE, or a
    full term matches the body AND a domain token from the terms appears in
    the title. This rejects e.g. a marketing PFE for a network preset even
    though 'stagiaire'/'stage' appear everywhere on the board.
    No custom preset: accept on any term match in title+body (caller passes
    mode-merged terms).
    """
    if not preset_terms:
        return False
    if not is_custom:
        hay = f"{title or ''} {text or ''}"
        return any(_term_in(hay, t) for t in preset_terms)
    if any(_term_in(title or "", t) for t in preset_terms):
        return True
    if not any(_term_in(text or "", t) for t in preset_terms):
        return False
    domain = _domain_tokens(preset_terms)
    if not domain:
        return True
    title_tokens = _title_token_set(title or "")
    return any(_token_hit(d, title_tokens) for d in domain)


# Domain tokens too generic to prove relevance alone (an "engineer" or
# "cloud" in a title appears in quality/HSE/data postings everywhere).
WEAK_GATE_TOKENS = {
    "engineer", "engineering", "ingenieur", "administration", "cloud",
    "infrastructure", "gestion", "management", "developpeur", "developer",
    "data", "it", "informatique",
}


def _strong_domain_tokens(terms) -> set:
    return _domain_tokens(terms) - WEAK_GATE_TOKENS


def _title_token_set(title: str) -> set:
    import re
    folded = fold_text(title or "")
    # "reseaux sociaux" = social networks, not a network-engineering domain hit.
    folded = re.sub(r"\breseaux?\s+sociaux\b", "socialnet", folded)
    toks = {_norm_token(t) for t in folded.replace("-", " ").split()}
    return {t for t in toks if len(t) >= 3}


def _token_hit(token: str, token_set) -> bool:
    if token in token_set:
        return True
    if len(token) < 5:
        return False
    # Prefix containment only (reseau~reseaux, telecom~telecommunications).
    # Suffix containment false-friends: communication ~ telecommunication.
    return any(
        min(len(token), len(t)) >= 5 and (t.startswith(token) or token.startswith(t))
        for t in token_set
    )


def domain_token_counts(title: str, text: str, terms):
    """(strong-in-title, strong-in-body) distinct domain-token counts."""
    strong = _strong_domain_tokens(terms)
    if not strong:
        return 0, 0
    title_set = _title_token_set(title)
    body_set = _title_token_set(text or "")
    in_title = sum(1 for d in strong if _token_hit(d, title_set))
    in_body = sum(1 for d in strong if _token_hit(d, body_set))
    return in_title, in_body


def passes_domain_gate(title: str, text: str, preset_terms, is_custom: bool) -> bool:
    """Preset gate for board scrapers: phrase path (passes_preset_gate) OR
    domain-token path — >=1 strong preset-domain token in the TITLE and >=2
    in title+body. FR boards rarely use the preset's exact EN phrases, so
    phrase-only matching starves recall; token-only matching without the
    title requirement floods recall with junk. Both paths exclude generic
    mode vocabulary (stage/intern/PFE) as proof.
    """
    if not preset_terms:
        return False
    if not is_custom:
        hay = f"{title or ''} {text or ''}"
        return any(_term_in(hay, t) for t in preset_terms)
    if passes_preset_gate(title, text, preset_terms, True):
        return True
    in_title, in_body = domain_token_counts(title, f"{title or ''} {text or ''}", preset_terms)
    return in_title >= 1 and in_body >= 2


class ScrapedLead:
    def __init__(self, title: str, platform: str, url: str, timestamp: Optional[datetime] = None,
                 author: str = "", description: str = "", budget_raw: str = "",
                 budget_min: Optional[float] = None, budget_max: Optional[float] = None,
                 budget_currency: str = "USD"):
        self.title = title
        self.platform = platform
        self.url = url
        self.timestamp = timestamp or datetime.utcnow()
        self.author = author
        self.description = description
        self.budget_raw = budget_raw
        self.budget_min = budget_min
        self.budget_max = budget_max
        self.budget_currency = budget_currency

class BaseScraper(ABC):
    def __init__(self, db=None):
        self.platform_name = ""
        self.db = db

    @abstractmethod
    async def scrape(self) -> list[ScrapedLead]:
        pass

    async def _get_keywords(self, default="web development,website design"):
        if not self.db:
            return [k.strip() for k in default.split(",")]
        from utils.settings_loader import get_setting
        kw_str = await get_setting(self.db, "search_keywords", default)
        return [k.strip().lower() for k in kw_str.split(",") if k.strip()]

    async def _get_exclude(self, default="free,cheap"):
        if not self.db:
            return [e.strip() for e in default.split(",")]
        from utils.settings_loader import get_setting
        ex_str = await get_setting(self.db, "search_exclude", default)
        return [e.strip().lower() for e in ex_str.split(",") if e.strip()]

    # ── Search Mode Awareness ─────────────────────────────────────

    async def _get_mode(self) -> str:
        """Return the active search mode. Falls back to clients_excavator."""
        if not self.db:
            return "clients_excavator"
        from utils.settings_loader import get_setting
        return await get_setting(self.db, "search_mode", "clients_excavator")

    async def _get_mode_keywords(self, base_keywords: list[str]) -> list[str]:
        """Merge preset keywords with mode-specific modifiers."""
        mode = await self._get_mode()
        from scrapers.modes import SEARCH_MODES
        modifiers = SEARCH_MODES.get(mode, {}).get("keywords_modifiers", [])
        merged = base_keywords + modifiers
        seen = set()
        result = []
        for kw in merged:
            kw_norm = kw.strip().lower()
            if kw_norm and kw_norm not in seen:
                seen.add(kw_norm)
                result.append(kw_norm)
        return result

    async def _get_mode_exclude(self, base_exclude: list[str]) -> list[str]:
        """Merge preset exclude terms with mode-specific exclude terms."""
        mode = await self._get_mode()
        from scrapers.modes import SEARCH_MODES
        modifiers = SEARCH_MODES.get(mode, {}).get("exclude_modifiers", [])
        merged = base_exclude + modifiers
        seen = set()
        result = []
        for ex in merged:
            ex_norm = ex.strip().lower()
            if ex_norm and ex_norm not in seen:
                seen.add(ex_norm)
                result.append(ex_norm)
        return result

    async def _has_custom_keywords(self) -> bool:
        """True when the user/preset has real search keywords configured."""
        if not self.db:
            return False
        from utils.settings_loader import get_setting
        return bool((await get_setting(self.db, "search_keywords", "")).strip())

    async def _get_strict_keywords(self, base_keywords: list[str]) -> list[str]:
        """Preset-respecting keywords: preset terms plus ONLY high-precision
        mode modifiers. Dropped: generic single words ("hiring", "remote",
        "salary", "career") and bare generics ("looking for", "need help"),
        which match nearly everything (measured 1-4% preset relevance).
        Kept: multi-word intent phrases, hyphenated terms, ALL-CAPS acronyms
        (PFE/PFA), and precise singles (intern/stage/stagiaire/…) that stay
        unambiguous under token-aware matching."""
        mode = await self._get_mode()
        from scrapers.modes import SEARCH_MODES
        mods = SEARCH_MODES.get(mode, {}).get("keywords_modifiers", [])
        precise_singles = PRECISE_SINGLES
        drop_phrases = {"looking for", "need help"}
        tight = []
        for m in mods:
            s = m.strip()
            if not s:
                continue
            low = s.lower()
            if low in drop_phrases:
                continue
            # Multi-word / hyphenated intent phrases always qualify.
            if " " in s or "-" in s:
                tight.append(low)
            # ALL-CAPS acronyms (PFE, PFA…) are precise tokens — keep them.
            elif s.isupper() and 2 <= len(s) <= 5:
                tight.append(low)
            # Precise singles that token-aware matching keeps unambiguous.
            elif low in precise_singles:
                tight.append(low)
        merged = (base_keywords or []) + tight
        seen = set()
        result = []
        for kw in merged:
            kw_norm = kw.strip().lower()
            if kw_norm and kw_norm not in seen:
                seen.add(kw_norm)
                result.append(kw_norm)
        return result

    async def _get_geo_context(self) -> dict:
        """Return {location, timezone, radius} from ResumeData or settings."""
        location = ""
        timezone = ""
        radius = "national"
        if self.db:
            from utils.settings_loader import get_setting
            from sqlalchemy import select
            from models import ResumeData
            # 1. Use the explicit country setting if available (set via Settings page)
            country = await get_setting(self.db, "country", "")
            if country:
                location = country
            else:
                # 2. Fall back to ResumeData location
                try:
                    result = await self.db.execute(select(ResumeData).limit(1))
                    resume = result.scalars().first()
                    if resume:
                        raw_location = resume.location or ""
                        if raw_location and raw_location[0].isdigit():
                            parts = [p.strip() for p in raw_location.split(",")]
                            location = parts[-1] if len(parts) > 1 else raw_location
                        else:
                            location = raw_location
                        timezone = resume.timezone or ""
                except Exception:
                    pass
            # 3. Fall back to user_location setting
            if not location:
                location = await get_setting(self.db, "user_location", "")
            radius = await get_setting(self.db, "geo_radius", "national")
        return {"location": location, "timezone": timezone, "radius": radius}

    async def _existing_urls(self, platform: str) -> set[str]:
        """URLs already stored for this platform (pre-filter before detail fetches)."""
        if not self.db:
            return set()
        try:
            from sqlalchemy import select
            from models import Lead
            result = await self.db.execute(
                select(Lead.url).where(Lead.platform == platform)
            )
            return {row[0] for row in result.fetchall()}
        except Exception:
            return set()

    async def _int_setting(self, key: str, default: int, lo: int = 1, hi: int = 100) -> int:
        raw = ""
        if self.db:
            from utils.settings_loader import get_setting
            raw = await get_setting(self.db, key, "")
        try:
            v = int(str(raw).strip())
        except (ValueError, TypeError):
            v = default
        return max(lo, min(hi, v))
