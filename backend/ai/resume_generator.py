import json
import logging
import re
from sqlalchemy import select
from models import ResumeData, PortfolioProject, GeneratedDocument
from utils.ai_caller import call_ai

logger = logging.getLogger(__name__)

_RESUME_SYSTEM_PROMPT = """You are an expert ATS-optimized resume writer. Your output MUST be ONLY valid JSON with NO markdown, NO code fences, NO extra text, NO commentary.

RULES — FOLLOW EXACTLY:
1. Output ONLY raw JSON. No ```json, no ```, no "Here is your JSON:", no explanation.
2. Every key MUST be present in every response. No null values — use empty string "" or empty array [].
3. Use standard ATS section headers exactly as specified.
4. Skills: max 12, ONLY from the candidate's profile (see rule 14). Job-description keywords may only
   REORDER or SELECT among profile skills — never add a skill the profile does not evidence.
5. Experience bullets MUST start with action verbs and include quantified achievements where possible.
6. Keep professional_summary to 2-3 concise sentences.
7. Keep it compact: max 3 experience entries with max 3 bullets each, max 12 skills,
   one-line bullets. Projects: between 3 and 6 (see rule 17). Brevity matters.

GROUNDING RULES — NEVER VIOLATE (accuracy beats tailoring):
8. RESUME TRUTH: the "VERIFIED EMPLOYMENT HISTORY" block is the ONLY source of jobs.
   Output EXACTLY those jobs, one output entry per listed job, in the same order.
   Never invent a job, internship, company, date, or role that is not listed there.
9. NO BLENDING: each job keeps ONLY its own description lines. Never move a bullet,
   achievement, or duty from one job to another. Never merge two jobs into one entry.
10. INTERNSHIPS stay internships: if a job is tagged [internship], append
    " (Internship)" to its job_title. Freelance stays freelance — same rule.
11. PROJECTS ARE NOT JOBS: portfolio/past projects go ONLY into the "projects" array,
    never into professional_experience. Jobs go ONLY into professional_experience.
12. COMPANY NAMES VERBATIM: copy company names character-for-character from the
    source. Never guess, expand, or "correct" a company name.
13. EDUCATION IS SEPARATE: education goes ONLY into the "education" field. Never list
    a school, degree, or course as a job, and never list a job as education.
14. SKILLS ONLY FROM PROFILE: every skill must appear in the candidate's Skills list
    or be explicitly evidenced in their experience/projects text. Never add tools,
    languages, or frameworks the candidate never mentioned.
15. NO INVENTED NUMBERS: metrics, percentages, team sizes, and dollar amounts may
    ONLY come from the source text. If the source has no numbers, write strong
    bullets WITHOUT numbers rather than inventing any.
16. TAILOR BY SELECTION, NOT INVENTION: match the job description by choosing,
    ordering, and rephrasing REAL duties/skills with the job's keywords — never by
    adding claims. If a section has no source data, output it empty.
17. PROJECT SELECTION: the portfolio block above is PRE-SHORTLISTED to the most
    relevant projects for THIS job (max 6, ranked by shared keywords with domain
    weighting). Include every RELEVANT one up to 6, and at least 3 whenever at
    least 3 relevant projects exist. Drop a project ONLY if clearly unrelated —
    never drop a directly relevant one (e.g. Cisco networking for a network
    role, firewall/SELinux for a security role), never substitute an unlisted one.
18. LANGUAGES: copy the candidate's Languages list verbatim into "languages" whenever
    the profile lists any. Never invent languages. Omit only when the profile has none.

REQUIRED JSON STRUCTURE (do not change key names, do not omit keys):
{
  "professional_summary": "",
  "skills": [],
  "professional_experience": [
    {"job_title": "", "company": "", "dates": "", "bullets": []}
  ],
  "projects": [
    {"name": "", "description": "", "technologies": []}
  ],
  "education": "",
  "certifications": [],
  "languages": []
}

Your entire response must be parseable by json.loads() in one pass. If you include anything outside the JSON, the system will reject it."""

_COVER_LETTER_SYSTEM_PROMPT = """You output ONLY valid JSON. No words before or after.

RULES:
1. Start your response with exactly: {
2. End your response with exactly: }
3. No markdown, no code fences, no explanation, no commentary.
4. Every key required. Empty string "" for text, empty array [] for lists.
5. Address the company and role specifically from the job description.
6. body_paragraphs must be 2-3 paragraphs, each 3-5 sentences.
7. Never include the candidate's name or contact info — those are added by the app.
8. Never include meta-commentary, never explain what you're doing, never describe the output format.
9. GROUNDING: mention ONLY skills, tools, jobs, and achievements present in the
   candidate profile / employment history above. Never invent experience, metrics,
   or credentials. If the profile lacks detail, write a strong general letter
   without specific claims.

REQUIRED JSON:
{
  "salutation": "",
  "opening_paragraph": "",
  "body_paragraphs": [],
  "closing_paragraph": ""
}

Remember: START with { and END with }. Nothing else before or after."""


_RANK_STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "will", "are", "was",
    "have", "has", "you", "your", "our", "their", "they", "them", "then",
    "than", "such", "into", "over", "under", "between", "per", "via", "also",
    "plus", "etc", "not", "but", "all", "any", "can", "may", "new", "used",
    "using", "use", "based", "des", "les", "une", "dans", "pour", "avec",
    "sur", "est", "sont", "plus", "tout", "ces", "aux", "par",
}

# Domain affinity: when the JOB is in one of these domains, projects carrying
# the domain's vocabulary get a fixed bonus (lexical overlap alone misses
# "Cisco/vaults are relevant to a security role"). Transparent + deterministic.
_DOMAIN_AFFINITIES = [
    ({"security", "cybersec", "soc", "pentest", "vulnerability", "firewall", "infosec", "appsec"},
     {"security", "firewall", "selinux", "ssh", "openssh", "vulnerability", "exploit", "pentest",
      "penetration", "malware", "encryption", "encrypted", "vault", "cisco", "siem", "ids", "ips",
      "hardening", "nmap", "metasploit", "owasp", "attack", "mitigation", "ddos", "ransomware",
      "auth", "crypt", "tls", "ssl", "vpn", "soc"}, 1.5),
    ({"network", "telecom", "cisco", "ccna", "ccnp", "fiber", "ftth", "voip", "sdn"},
     {"cisco", "ccna", "ccnp", "fiber", "bgp", "ospf", "mpls", "vlan", "sdn", "mininet",
      "automation", "ansible", "netconf", "yang", "restconf", "lte", "voip",
      "ftth", "otdr", "gpon", "olt", "onu", "network"}, 1.5),
]


def _rank_projects(portfolio_projects, lead) -> list:
    """Order portfolio projects by keyword overlap with the job (deterministic
    relevance signal — the AI still makes the final cut, but from a ranked list).

    Scoring is exact-token IDF: tokens rare across the portfolio weigh more,
    title matches count double. Exact matching only (no stemming — variant
    matching promoted false friends like "job applications" for security roles).
    """
    import math

    def tokens(text: str) -> set:
        # Pure-digit tokens ("000" from salaries/row-counts) only create noise.
        return {
            t for t in set(re.findall(r"[a-z0-9]{3,}", (text or "").lower())) - _RANK_STOPWORDS
            if not t.isdigit()
        }

    job_tokens = tokens(f"{(lead.title or '')} {(lead.description or '')}")

    corps = []
    for p in portfolio_projects:
        tech = " ".join(p.tech_stack or []) if hasattr(p, "tech_stack") else ""
        corps.append(tokens(f"{p.title or ''} {p.description or ''} {tech}"))

    doc_count = len(corps) or 1
    df: dict[str, int] = {}
    for ct in corps:
        for t in ct:
            df[t] = df.get(t, 0) + 1

    def score(idx: int) -> float:
        total = 0.0
        for jt in job_tokens:
            if jt in corps[idx]:
                total += math.log(doc_count / df[jt])
        for jt in job_tokens:
            if jt in tokens(getattr(portfolio_projects[idx], "title", "")):
                total += math.log(doc_count / df.get(jt, doc_count))
        total += _affinity_bonus(job_tokens, corps[idx])
        return total

    order = sorted(range(len(portfolio_projects)), key=score, reverse=True)
    return [portfolio_projects[i] for i in order]


def _affinity_bonus(job_tokens: set, project_tokens: set) -> float:
    """Fixed bonus when the job belongs to a known domain and the project
    carries that domain's vocabulary (covers what raw overlap misses)."""

    def hit(words: set[str], vocab: set[str]) -> bool:
        for w in words:
            for v in vocab:
                if w == v:
                    return True
                # Containment only when the shorter side is ≥5 chars, so that
                # "test" never matches "pentest" nor "auth" matches "author".
                if min(len(w), len(v)) >= 5 and (w in v or v in w):
                    return True
        return False

    bonus = 0.0
    for triggers, domain_words, amount in _DOMAIN_AFFINITIES:
        if hit(job_tokens, triggers) and hit(project_tokens, domain_words):
            bonus += amount
    return bonus


def _build_context_block(lead, resume_data, portfolio_projects, experiences=None):
    """Build the context portion of the prompt from lead + profile data."""
    lines = ["=== JOB DETAILS ==="]
    lines.append(f"Title: {lead.title or ''}")
    lines.append(f"Company: {lead.author or ''}")
    lines.append(f"Platform: {lead.platform or ''}")
    lines.append(f"Budget: {lead.budget_raw or ''}")
    lines.append(f"Description: {(lead.description or '')[:3000]}")

    if resume_data:
        lines.append("\n=== CANDIDATE PROFILE ===")
        lines.append(f"Skills: {', '.join(resume_data.skills or [])}")
        lines.append(f"Experience Years: {resume_data.experience_years or ''}")
        lines.append(f"Education: {resume_data.education or ''}")
        lines.append(f"Certifications: {', '.join(resume_data.certifications or [])}")
        lines.append(f"Languages: {', '.join(resume_data.languages or [])}")
        lines.append(f"Industries: {', '.join(resume_data.industries or [])}")
        lines.append(f"Past Projects (free text): {(resume_data.past_projects or '')[:1500]}")
        lines.append(f"Voice Tone: {resume_data.voice_tone or 'professional'}")
        lines.append(f"Availability: {resume_data.availability or ''}")
        lines.append(f"Additional Notes: {(resume_data.additional_notes or '')[:500]}")

    if experiences:
        lines.append("\n=== VERIFIED EMPLOYMENT HISTORY (use EXACTLY these jobs, in this order) ===")
        for e in experiences:
            end = "Present" if getattr(e, "is_current", False) else (e.end_date or "")
            period = f"{e.start_date or ''} – {end}".strip(" –")
            etype = (e.employment_type or "job").strip().lower() or "job"
            header = f"- {e.role or ''} @ {e.company or ''}".strip(" @")
            if period:
                header += f" | {period}"
            if e.location:
                header += f" | {e.location}"
            if etype != "job":
                header += f" | [{etype}]"
            lines.append(header)
            if e.description:
                for dline in str(e.description).split("\n"):
                    dline = dline.strip(" \t•·-–—*")
                    if dline:
                        lines.append(f"  • {dline}")

    if portfolio_projects:
        ranked = _rank_projects(portfolio_projects, lead)
        lines.append("\n=== PORTFOLIO PROJECTS (these are PROJECTS, not jobs — PRE-SHORTLISTED to the most relevant for THIS job, max 6: include every relevant one up to 6, at least 3 when 3+ relevant exist, drop only clearly unrelated) ===")
        for rank, p in enumerate(ranked[:6], start=1):
            tech = ", ".join(p.tech_stack or []) if hasattr(p, "tech_stack") else ""
            lines.append(f"- [#{rank}] {p.title or ''}: {p.description or ''} [{tech}]")

    return "\n".join(lines)


def _fold_simple(s: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def _evidence_token_set(resume_data, portfolio_projects, experiences) -> set:
    texts = []
    if resume_data:
        texts += [str(x) for x in (resume_data.skills or [])]
        texts += [str(x) for x in (resume_data.certifications or [])]
        texts += [resume_data.education or "", resume_data.past_projects or "", resume_data.additional_notes or ""]
    for p in portfolio_projects or []:
        tech = " ".join(p.tech_stack or []) if hasattr(p, "tech_stack") else ""
        texts += [p.title or "", p.description or "", tech]
    for e in experiences or []:
        texts += [e.role or "", e.company or "", e.description or ""]
    tokens = set()
    for t in texts:
        for tok in re.findall(r"[a-z0-9+#.]+", _fold_simple(t)):
            tok = tok.strip(".+")
            if len(tok) >= 2:
                tokens.add(tok)
    return tokens


def _filter_skills_to_profile(skills, resume_data, portfolio_projects, experiences):
    """Deterministic anti-hallucination guard: a generated skill survives only
    if every significant token is evidenced in profile skills/certs/education,
    past projects, experience text, or portfolio entries. Drops JD-copied
    inventions (e.g. 'Google Ads' for a candidate who never mentioned it)."""
    if resume_data is None and not portfolio_projects and not experiences:
        return skills
    evidence = _evidence_token_set(resume_data, portfolio_projects, experiences)
    if not evidence:
        return skills
    prefixes = {t[:5] for t in evidence if len(t) >= 5}

    def evidenced(skill: str) -> bool:
        toks = [t.strip(".#") for t in re.findall(r"[a-z0-9+#.]+", _fold_simple(skill)) if len(t.strip(".#")) >= 2]
        if not toks:
            return False
        for t in toks:
            if t in evidence:
                continue
            if len(t) >= 5 and t[:5] in prefixes:
                continue
            return False
        return True

    return [s for s in skills if evidenced(s)]


def _cover_is_empty(content: dict) -> bool:
    if not isinstance(content, dict):
        return True
    total = len(str(content.get("opening_paragraph") or ""))
    total += sum(len(str(p or "")) for p in (content.get("body_paragraphs") or []))
    total += len(str(content.get("closing_paragraph") or ""))
    return total < 200


_DOC_LANGUAGES = {"en": "English", "fr": "French", "ar": "Arabic (Arabic script)"}


def _doc_language_instruction(language: str = "en") -> str:
    """Extra prompt line for non-English generation. Empty for English
    (the default) so default behavior/token cost is unchanged."""
    lang = (language or "en").strip().lower()
    name = _DOC_LANGUAGES.get(lang)
    if not name or lang == "en":
        return ""
    return (
        f"\n\nLANGUAGE: Write EVERY text value in {name} — summary, bullets, "
        "project descriptions, letter paragraphs. Keep company names, school "
        "names, proper nouns, tool/skill names and certifications exactly as "
        "written in the source (do not translate proper nouns)."
    )


async def generate_resume_content(lead, user_id: int, db, language: str = "en") -> dict:
    """Generate ATS-optimized resume content via AI, save to DB, return content dict."""
    stmt = select(ResumeData).where(ResumeData.user_id == user_id)
    result = await db.execute(stmt)
    resume_data = result.scalars().first()

    stmt = select(PortfolioProject).where(PortfolioProject.user_id == user_id)
    result = await db.execute(stmt)
    portfolio_projects = result.scalars().all()

    experiences = []
    try:
        from models import Experience
        stmt = select(Experience).where(Experience.user_id == user_id).order_by(Experience.created_at.desc())
        result = await db.execute(stmt)
        experiences = result.scalars().all()
    except Exception as e:
        logger.warning("Experience table unavailable, continuing without it: %s", str(e)[:150])

    context = _build_context_block(lead, resume_data, portfolio_projects, experiences)
    prompt = f"""{_RESUME_SYSTEM_PROMPT}{_doc_language_instruction(language)}

{context}

Generate the ATS-optimized resume JSON now. Start your response with [OBJOPEN] and do not include any text before or after the JSON object."""

    raw = None
    try:
        raw = await call_ai(prompt, db, system_prompt="", max_tokens=2500)
    except Exception as e:
        logger.error("call_ai failed for resume: %s", str(e))
        return {"error": f"AI call failed: {str(e)}", "raw": str(e)}
    content = _extract_json(raw)

    if not content:
        return {"error": "AI returned invalid JSON", "raw": raw}

    content = _normalize_resume(content)
    content["skills"] = _filter_skills_to_profile(
        content.get("skills") or [], resume_data, portfolio_projects, experiences
    )
    await _upsert_document(db, user_id, lead.id, "resume", content)
    return content


async def generate_cover_letter_content(lead, user_id: int, db, language: str = "en") -> dict:
    """Generate cover letter content via AI, save to DB, return content dict."""
    stmt = select(ResumeData).where(ResumeData.user_id == user_id)
    result = await db.execute(stmt)
    resume_data = result.scalars().first()

    stmt = select(PortfolioProject).where(PortfolioProject.user_id == user_id)
    result = await db.execute(stmt)
    portfolio_projects = result.scalars().all()

    experiences = []
    try:
        from models import Experience
        stmt = select(Experience).where(Experience.user_id == user_id).order_by(Experience.created_at.desc())
        result = await db.execute(stmt)
        experiences = result.scalars().all()
    except Exception as e:
        logger.warning("Experience table unavailable, continuing without it: %s", str(e)[:150])

    context = _build_context_block(lead, resume_data, portfolio_projects, experiences)
    prompt = f"""{_COVER_LETTER_SYSTEM_PROMPT}{_doc_language_instruction(language)}

{context}

Generate the cover letter JSON now. Start your response with [OBJOPEN] and do not include any text before or after the JSON object."""

    content = None
    last_raw = None
    for attempt, max_tokens in enumerate((1200, 2500)):
        try:
            raw = await call_ai(prompt, db, system_prompt="", max_tokens=max_tokens)
        except Exception as e:
            logger.error("call_ai failed for cover letter: %s", str(e))
            return {"error": f"AI call failed: {str(e)}", "raw": str(e)}
        last_raw = raw
        content = _extract_json(raw)
        if content:
            content = _normalize_cover_letter(content)
        if content and not _cover_is_empty(content):
            break
        logger.warning("Cover letter empty/truncated on attempt %d (max_tokens=%s), retrying once", attempt + 1, max_tokens)

    if not content:
        return {"error": "AI returned invalid JSON", "raw": last_raw}
    if _cover_is_empty(content):
        return {"error": "AI returned an empty cover letter. Please try again.", "raw": last_raw}

    await _upsert_document(db, user_id, lead.id, "cover_letter", content)
    return content


def _repair_truncated_json(text: str) -> str:
    """Best-effort repair of a truncated JSON document (free-tier models often
    hit output caps mid-response). Drops the trailing partial value, strips
    dangling separators, and closes open arrays/objects. Returns "" if the
    text can't be salvaged."""
    s = text.strip()
    stack: list[str] = []
    in_str = False
    esc = False
    str_start = -1
    for i, ch in enumerate(s):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
                str_start = i
            elif ch == "{":
                stack.append("{")
            elif ch == "[":
                stack.append("[")
            elif ch in "}]":
                want = "{" if ch == "}" else "["
                if stack and stack[-1] == want:
                    stack.pop()
    if in_str:
        # Drop the cut-off string, then iteratively clean dangling
        # separators and valueless trailing object keys. Array values are
        # always keepable — only strip a trailing string when the innermost
        # open container is an object and the string is key-positioned
        # (preceded by { or , rather than :).
        inner = stack[-1] if stack else None
        s = s[:str_start]
        while True:
            s = s.rstrip()
            ns = re.sub(r",\s*$", "", s)
            if ns != s:
                s = ns
                continue
            m = re.search(r"\"[^\"\\]*(?:\\.[^\"\\]*)*\"\s*$", s)
            if m and inner == "{":
                before = s[:m.start()].rstrip()
                if before.endswith("{") or before.endswith(","):
                    s = before
                    continue
            ns = re.sub(r":\s*$", "", s)
            if ns != s:
                s = ns
                continue
            break
    else:
        s = re.sub(r"[,:\s]+$", "", s)
    if not s:
        return ""
    closers = {"{": "}", "[": "]"}
    s += "".join(closers[c] for c in reversed(stack))
    try:
        json.loads(s)
        return s
    except json.JSONDecodeError:
        return ""


def _extract_json(raw: str) -> dict | None:
    """Extract and parse JSON from AI response, stripping any markdown fences."""
    if not raw:
        return None
    text = raw.strip()
    text = re.sub(r"^```(?:json)?\s*", "", text)
    text = re.sub(r"\s*```$", "", text)
    text = text.strip()
    # Drop a literal [OBJOPEN] placeholder if the model echoed it (replacing
    # it with "{" here would produce invalid "{{" when followed by the brace).
    text = re.sub(r"^\[OBJOPEN\]\s*", "", text)
    text = text.replace("[OBJOPEN]", "{")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            pass
    repaired = _repair_truncated_json(text)
    if repaired:
        try:
            logger.warning("Recovered truncated AI JSON via repair (raw len %d)", len(raw))
            return json.loads(repaired)
        except json.JSONDecodeError:
            pass
    logger.error("No JSON object found in AI response. Raw text (first 500): %s", text[:500])
    return None


_RESUME_DEFAULTS = {
    "professional_summary": "",
    "skills": [],
    "professional_experience": [],
    "projects": [],
    "education": "",
    "certifications": [],
    "languages": [],
}


def _normalize_resume(content: dict) -> dict:
    """Guarantee every key the PDF renderer needs (it .maps arrays directly)."""
    out = dict(_RESUME_DEFAULTS)
    if not isinstance(content, dict):
        return out
    for key, default in _RESUME_DEFAULTS.items():
        val = content.get(key, default)
        if isinstance(default, list):
            out[key] = val if isinstance(val, list) else []
        else:
            out[key] = val if isinstance(val, str) else ""
    clean_exp = []
    for job in out["professional_experience"]:
        if not isinstance(job, dict):
            continue
        clean_exp.append({
            "job_title": str(job.get("job_title") or ""),
            "company": str(job.get("company") or ""),
            "dates": str(job.get("dates") or ""),
            "bullets": job.get("bullets") if isinstance(job.get("bullets"), list) else [],
        })
    out["professional_experience"] = clean_exp
    clean_proj = []
    for proj in out["projects"]:
        if not isinstance(proj, dict):
            continue
        clean_proj.append({
            "name": str(proj.get("name") or ""),
            "description": str(proj.get("description") or ""),
            "technologies": proj.get("technologies") if isinstance(proj.get("technologies"), list) else [],
        })
    out["projects"] = clean_proj
    return out


_COVER_DEFAULTS = {
    "salutation": "",
    "opening_paragraph": "",
    "body_paragraphs": [],
    "closing_paragraph": "",
}


def _normalize_cover_letter(content: dict) -> dict:
    out = dict(_COVER_DEFAULTS)
    if not isinstance(content, dict):
        return out
    for key, default in _COVER_DEFAULTS.items():
        val = content.get(key, default)
        if isinstance(default, list):
            out[key] = val if isinstance(val, list) else []
        else:
            out[key] = val if isinstance(val, str) else ""
    return out


async def _upsert_document(db, user_id: int, lead_id: int, doc_type: str, content: dict):
    """Insert or update a GeneratedDocument record."""
    result = await db.execute(
        select(GeneratedDocument).where(
            GeneratedDocument.lead_id == lead_id,
            GeneratedDocument.user_id == user_id,
            GeneratedDocument.doc_type == doc_type,
        )
    )
    existing = result.scalars().first()
    content_str = json.dumps(content, ensure_ascii=False)
    if existing:
        existing.content_json = content_str
    else:
        doc = GeneratedDocument(
            user_id=user_id, lead_id=lead_id,
            doc_type=doc_type, content_json=content_str,
        )
        db.add(doc)
    await db.commit()
