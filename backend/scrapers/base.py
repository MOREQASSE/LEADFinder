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


_CONN_ERROR_MARKERS = (
    "getaddrinfo failed", "11001", "nameresolutionerror", "name or service not known",
    "err_name_not_resolved", "failed to resolve", "could not complete request",
    "connectionerror", "connecterror", "connection reset", "winerror 10061",
    "nodename nor servname", "temporary failure in name resolution",
)


def is_connection_error(exc) -> bool:
    """True for DNS/connect failures (local resolver/socket exhaustion shows
    up as these across every host at once). Used as a circuit breaker so a
    platform run aborts cleanly instead of hammering detail pages."""
    msg = f"{type(exc).__name__} {exc}".lower()
    return any(m in msg for m in _CONN_ERROR_MARKERS)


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
    # Function words — present in nearly every FR/EN posting, proof of nothing.
    "des", "de", "du", "la", "le", "les", "et", "en", "un", "une", "au",
    "aux", "pour", "avec", "sur", "dans", "sans", "chez",
    "the", "and", "for", "with", "from", "into",
    # Generic posting vocabulary the AI likes to use as filler variants.
    "recrutement", "recherche", "recherches", "formation", "formations",
    "poste", "postes", "travail", "mission", "missions", "profil",
    "profils", "candidat", "candidats", "domaine", "domaines",
    "avance", "avancee", "fil",
    # Place/language words are context, never domain proof. (Folded forms.)
    "maroc", "morocco", "france", "francais", "francaise", "anglais",
    "anglaise", "arabe", "arabic", "english", "french", "bilingue",
    "bilingual", "langue", "langues", "language", "languages", "multi",
    "international",
}


def _rank_gate_terms(terms) -> list:
    """Rank preset terms by specificity (strong domain tokens first, then
    multiword, then length) — used to partition search coverage across runs."""
    def specificity(term):
        strong = _strong_domain_tokens([term])
        return (len(strong), 1 if " " in term else 0, min(len(term), 40))
    seen = set()
    unique = []
    for t in terms or []:
        if t not in seen:
            seen.add(t)
            unique.append(t)
    return sorted(unique, key=specificity, reverse=True)


def _rotated_slice(ranked: list, cursor: int, count: int) -> list:
    if not ranked:
        return []
    start_at = (cursor or 0) % len(ranked)
    take = min(count, len(ranked))
    return [ranked[(start_at + i) % len(ranked)] for i in range(take)]


def _norm_token(tok: str) -> str:
    # No blind plural stripping: it mangles francais->francai, devops->devop,
    # sans->san. Prefix containment in _token_hit handles plural variants
    # (reseau~reseaux, telecom~telecommunications) without stemming damage.
    return fold_text(tok)


def _domain_tokens(terms) -> set:
    out = set()
    for term in terms or []:
        folded = fold_text(term).replace("-", " ").replace("'", " ").replace("’", " ")
        for tok in folded.split():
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
    # Strong tokens only: weak/generic heads (developpement, integration,
    # architecture...) appearing in a title must not corroborate a body phrase.
    domain = _strong_domain_tokens(preset_terms)
    if not domain:
        return True
    title_tokens = _title_token_set(title or "")
    return any(_token_hit(d, title_tokens) for d in domain)


# Domain tokens too generic to prove relevance alone (an "engineer" or
# "cloud" in a title appears in quality/HSE/data postings everywhere).
WEAK_GATE_TOKENS = {
    "engineer", "engineering", "engineers", "ingenieur", "ingenieurs",
    "administration", "cloud", "infrastructure", "gestion", "management",
    "developpeur", "developer", "data", "it", "informatique",
    # Generic tech-adjacent words: appear across all IT postings, so they
    # must not count as domain proof on their own.
    "admin", "administrateur", "systeme", "systemes", "test", "center",
    "centre", "design", "project", "projet", "program", "programme",
    "lab", "laboratoire", "advanced",
    # Generic engineering heads: every field has them (IA, automobile,
    # industriel...), so they never prove the preset's domain alone.
    "ingenierie", "automatisation", "automation", "devops", "informatiques",
    "mobile", "mobiles", "developpement", "integration", "architecture",
    "conception", "planification", "optimisation", "analyse", "audit",
    "capacite", "couverture", "deploiement", "implementation", "planning",
    "radio", "simulation",
}


def _strong_domain_tokens(terms) -> set:
    return _domain_tokens(terms) - WEAK_GATE_TOKENS


def _title_token_set(title: str) -> set:
    import re
    folded = fold_text(title or "")
    # "reseaux sociaux" = social networks, not a network-engineering domain hit.
    folded = re.sub(r"\breseaux?\s+sociaux\b", "socialnet", folded)
    folded = folded.replace("-", " ").replace("'", " ").replace("’", " ")
    toks = {_norm_token(t) for t in folded.split()}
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


def core_domain_tokens(terms, ratio: float = 0.05) -> set:
    """Token GROUPS (prefix-5 families: reseau+reseaux, telecom+telecoms+
    telecommunications) repeated across many preset terms = the actual
    domain core. Grouping matters: synonym variants split the vote per
    exact token. Peripheral tokens from a few compound terms must not
    alone prove relevance — any engineering posting contains them.
    Empty when no group repeats enough (small presets)."""
    from collections import Counter
    terms = terms or []
    if not terms:
        return set()
    group_counts = Counter()
    token_group = {}
    for term in terms:
        seen_groups = set()
        for tok in _strong_domain_tokens([term]):
            g = tok[:5]
            token_group[tok] = g
            if g not in seen_groups:
                group_counts[g] += 1
                seen_groups.add(g)
    import math
    threshold = max(3, math.ceil(len(terms) * ratio))
    core_groups = {g for g, c in group_counts.items() if c >= threshold}
    return {t for t, g in token_group.items() if g in core_groups}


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
    # Large AI-generated term lists inevitably carry more near-generic tokens;
    # demand one more independent body hit when the title has only a single
    # strong token, so a stray token in a long description cannot pass alone.
    required_body = 3 if (len(_strong_domain_tokens(preset_terms)) > 50 and in_title < 2) else 2
    if in_title < 1 or in_body < required_body:
        return False
    core = core_domain_tokens(preset_terms)
    if core and not any(_token_hit(t, _title_token_set(title or "")) for t in core):
        # No core-domain word in the title: accept only on >=2 distinct
        # strong title tokens (secondary domains in the preset, e.g.
        # SOC + cybersecurite alongside a reseau core).
        return in_title >= 2
    return True


# Remote boards (RemoteOK/Remotive/WeWorkRemotely): the user is Morocco-based
# and open to worldwide remote. A posting is eligible only when its stated
# region explicitly includes worldwide/EMEA/Europe/Africa/Morocco. Everything
# else (US/UK/Canada/Americas/Asia/Oceania-only, city/state, empty) is rejected
# before the keyword gate — location-ineligible leads are junk for this user.
_REMOTE_ELIGIBLE_TOKENS = (
    "worldwide", "global", "anywhere", "emea", "europe", "africa",
    "morocco", "maroc", "middle east",
)


def remote_location_eligible(location: str) -> bool:
    loc = fold_text(location or "")
    if not loc:
        return False
    return any(tok in loc for tok in _REMOTE_ELIGIBLE_TOKENS)


_INTERNSHIP_TITLE_TOKENS = (
    "intern", "internship", "trainee", "stagiaire", "stage pfe", "stage pfa",
    "working student", "co-op",
)


def title_looks_internship(title: str) -> bool:
    """Title-level internship inference for boards without a job-type field."""
    low = fold_text(title or "")
    if any(tok in low for tok in _INTERNSHIP_TITLE_TOKENS):
        return True
    return _term_in(low, "stage") and ("pfe" in low or "pfa" in low)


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

    async def _save_setting(self, key: str, value: str):
        if not self.db:
            return
        try:
            from sqlalchemy import select
            from models import Setting
            result = await self.db.execute(select(Setting).where(Setting.key == key))
            row = result.scalar_one_or_none()
            if row:
                row.value = value
            else:
                self.db.add(Setting(key=key, value=value))
            await self.db.commit()
        except Exception:
            try:
                await self.db.rollback()
            except Exception:
                pass

    async def _load_seen_dict(self, setting_key: str) -> dict:
        """Mirror-diff cache: {item_key: marker} persisted in settings."""
        if not self.db:
            return {}
        try:
            import json
            from utils.settings_loader import get_setting
            raw = await get_setting(self.db, setting_key, "")
            if raw:
                data = json.loads(raw)
                if isinstance(data, dict):
                    return data
        except Exception:
            pass
        return {}

    async def _store_seen_dict(self, setting_key: str, data: dict, cap: int = 12000):
        if not self.db or not data:
            return
        if len(data) > cap:
            data = dict(list(data.items())[-cap:])
        try:
            import json
            await self._save_setting(setting_key, json.dumps(data, ensure_ascii=False))
        except Exception:
            pass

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
