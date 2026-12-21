import asyncio
import json
import os
import re
import shutil
import urllib.parse
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from database import get_db
from models import AIConfig, ResumeData, User
from schemas import AIConfigOut, AIConfigCreate, ResumeDataOut, ResumeUpload, ResumeUpdate
from auth import get_current_user

UPLOADS_DIR = Path(__file__).resolve().parent.parent.parent / "uploads" / "resumes"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

router = APIRouter(prefix="/api/ai", tags=["ai"])

@router.get("/config", response_model=list[AIConfigOut])
async def list_ai_configs(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(AIConfig))
    return result.scalars().all()

@router.post("/config", response_model=AIConfigOut)
async def create_ai_config(data: AIConfigCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    config = AIConfig(**data.model_dump())
    db.add(config)
    await db.commit()
    await db.refresh(config)
    return config

@router.delete("/config/{config_id}")
async def delete_ai_config(config_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(AIConfig).where(AIConfig.id == config_id))
    config = result.scalar_one_or_none()
    if not config:
        raise HTTPException(status_code=404, detail="Config not found")
    await db.delete(config)
    await db.commit()
    return {"status": "deleted"}

@router.post("/config/{config_id}/test")
async def test_ai_config(config_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Probe a single configured model with a tiny prompt (no fallback chain)."""
    import time
    from ai.fallback import query_llm_api
    result = await db.execute(select(AIConfig).where(AIConfig.id == config_id))
    config = result.scalar_one_or_none()
    if not config:
        raise HTTPException(status_code=404, detail="Config not found")
    t0 = time.time()
    try:
        reply = await query_llm_api(
            config.provider, config.model, config.api_key,
            "Reply with exactly: OK", max_tokens=20,
        )
        return {
            "ok": True,
            "model": f"{config.provider}/{config.model}",
            "latency_ms": int((time.time() - t0) * 1000),
            "reply": (reply or "")[:200],
        }
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"{config.provider}/{config.model} failed: {str(e)[:300]}",
        )


class BeautifyRequest(BaseModel):
    description: str


@router.post("/beautify")
async def beautify_lead_text(data: BeautifyRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Structure a raw lead description into pipe-separated key=value pairs.

    Runs server-side through the configured provider chain, so every provider
    in Settings works here (no per-provider frontend matrix, no CORS issues,
    keys never leave the server).
    """
    from utils.ai_caller import call_ai
    if not (data.description or "").strip():
        raise HTTPException(status_code=400, detail="Empty description")
    prompt = (
        "Output ONLY a pipe-separated list of key=value pairs using these exact keys:\n"
        "- Title\n- Company\n- Skills\n- Contact\n- Budget\n- Requirements\n- Benefits\n- Location\n\n"
        "Rules:\n"
        "- Start directly with the first key=value, no sentences before\n"
        "- Use | to separate pairs, e.g. Title=Senior Dev | Skills=Python,React\n"
        "- Never include any text before or after the list\n"
        '- If information is missing, use "Not specified"\n\n'
        "Description:\n"
        f'"{data.description[:4000]}"'
    )
    try:
        text = await call_ai(prompt, db, max_tokens=800)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI Beautification failed: {str(e)[:300]}")
    if not text or text.strip().startswith("I would be happy"):
        raise HTTPException(status_code=502, detail="AI Beautification failed: all configured models are unreachable. Check Settings > AI Model.")
    return {"text": text}

class KeywordGenerateRequest(BaseModel):
    goal: str = ""      # clients | job | internship | other
    field: str = ""     # what field / role / service, free text
    form: str = ""      # level or type, depends on goal
    place: str = ""     # country + languages
    extra: str = ""     # optional specifics in the user's words


_KEYWORD_GOALS = {
    "clients": "clients_excavator",
    "job": "job_hunter",
    "internship": "internship_scout",
}
_KEYWORD_PLATFORMS = {
    "clients": ["Reddit", "Craigslist", "Mastodon", "HackerNews"],
    "job": ["Joblia", "Stagiaires", "LinkedIn", "Indeed"],
    "internship": ["Joblia", "Stagiaires", "LinkedIn", "Indeed"],
    "other": ["Joblia", "Stagiaires", "LinkedIn", "Indeed", "Reddit", "HackerNews"],
}
_KNOWN_PLATFORMS = {
    "Reddit", "Craigslist", "Mastodon", "Indeed", "HackerNews",
    "Google Alerts", "LinkedIn", "Lionbridge", "Joblia", "Stagiaires",
}
_KEYWORD_GENERIC_BAD = {
    "job", "jobs", "hire", "hiring", "work", "career", "employment",
    "opportunity", "opportunities", "emploi", "travail", "poste",
    "position", "any", "all", "the",
    # Ambiguous singles: valid inside phrases ("réseaux mobiles"), useless and
    # harmful alone (mobile = app dev, développement = every engineering field).
    "mobile", "mobiles", "developpement", "integration", "architecture",
    "conception", "planification", "optimisation", "analyse", "audit",
    "simulation", "radio", "routers", "switches", "routeurs",
    "reseau", "reseaux", "telecom", "telecoms", "telecommunications",
    "network", "security", "securite",
}
_KEYWORD_MIN_INCLUDE = 50
_KEYWORD_MIN_EXCLUDE = 8
_POLL_MODEL = "gpt-oss"  # Pollinations keyless alias whose POST route validates (Dec 2026)


def _kw_fold(s: str) -> str:
    import unicodedata
    t = unicodedata.normalize("NFD", str(s or "").lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def _kw_clean_terms(raw, limit=140):
    """Clean an AI term list: no commas (storage separator), no dupes
    (accent-folded), no flood-generic singles, sane lengths."""
    out, seen = [], set()
    for item in raw or []:
        if not isinstance(item, str):
            continue
        t = re.sub(r"\s+", " ", item.replace(",", " ")).strip(" \t\"'`•-–—:;.")
        if not (2 <= len(t) <= 60):
            continue
        key = _kw_fold(t)
        if key in seen or key in _KEYWORD_GENERIC_BAD:
            continue
        seen.add(key)
        out.append(t)
        if len(out) >= limit:
            break
    return out


def _kw_extract_json(text: str):
    if not text:
        return None
    t = re.sub(r"^```(?:json)?\s*", "", text.strip())
    t = re.sub(r"\s*```$", "", t)
    candidates = []
    m = re.search(r"\{.*\}", t, re.DOTALL)
    if m:
        candidates.append(m.group(0))
    candidates.append(t)
    for cand in candidates:
        try:
            parsed = json.loads(cand)
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    try:
        from ai.resume_generator import _repair_truncated_json
        repaired = _repair_truncated_json(t)
        if repaired:
            parsed = json.loads(repaired)
            if isinstance(parsed, dict):
                return parsed
    except Exception:
        pass
    return None


def _kw_retry_after_seconds(exc: Exception) -> int:
    try:
        body = exc.response.text or ""
    except Exception:
        return 0
    # POST: "Retry after 13s" · GET: "Please wait 29 seconds"
    m = re.search(r"(?:[Rr]etry after|[Pp]lease wait|[Ww]ait) (\d+)\s*(?:s|seconds)", body)
    return int(m.group(1)) if m else 0


def _kw_error_detail(e: Exception) -> str:
    body = ""
    try:
        body = e.response.text or ""
    except Exception:
        pass
    if "Invalid model or alias" in body:
        return (
            "All AI providers failed, and the keyless Pollinations fallback is currently "
            "unavailable (upstream error). Add or check a provider in Settings > AI Model "
            "(free options are listed there), then try again."
        )
    return f"AI call failed: {str(e)[:200]}"


def _kw_wait_from_text(text: str) -> int:
    m = re.search(r"(?:[Rr]etry after|[Pp]lease wait|[Ww]ait) (\d+)\s*(?:s|seconds)", text or "")
    return int(m.group(1)) if m else 0


def _kw_build_prompt_compact(goal: str, data: KeywordGenerateRequest, need: int, has_existing: bool = False) -> str:
    """Short prompt variant for Pollinations' GET endpoint, which 404s on
    quoted URLs over ~2048 chars. Same rules, compressed."""
    extra = " Prefer less obvious variants." if has_existing else ""
    return (
        f"JSON only. Goal:{goal} Field:{data.field.strip()} Form:{data.form.strip() or 'any'} "
        f"Place:{data.place.strip() or 'Morocco FR+EN'} Extra:{data.extra.strip() or 'none'}. "
        f"Output: {{\"name\":\"short no emoji\",\"include\":[...],\"exclude\":[...]}}. "
        f"include: {need}+ phrases, 1-4 words, same intent. FR+EN, synonyms, abbreviations+expanded, "
        f"word-order variants, singular/plural, recruiter phrasing. Variants must change a DOMAIN word, "
        f"never only country/language/filler words. No accent dupes. No commas in terms. "
        f"No generic/ambiguous singles (job,hire,work,mobile,developpement,integration,reseau,telecom...).{extra} exclude: 12+ SHORT generic blockers (senior, CDI, marketing...), no overlap, no long phrases."
    )


async def _kw_pollinations(prompt: str, compact_prompt: str = "") -> str:
    """Pollinations keyless, hardened against its Dec 2026 behaviors:
    POST /openai currently 400s for every model alias (broken server-side
    route to gpt-6-luna:classic — verified live); when it recovers, POST is
    tried first. Anonymous free tier rate-limits (402, 1 reply/45s per
    network) on both transports — parse 'Retry after Ns', wait, retry once.
    GET text endpoint works but 404s past ~2048 quoted chars, hence the
    compact prompt for that leg."""
    from ai.fallback import query_llm_api
    last_exc = None
    for attempt in range(2):
        try:
            return await query_llm_api("pollinations", _POLL_MODEL, "", prompt, max_tokens=2500)
        except Exception as e:
            last_exc = e
            if attempt == 0:
                wait = _kw_retry_after_seconds(e)
                if wait:
                    await asyncio.sleep(min(wait + 2, 65))
                    continue
                # 400 (broken model route) is deterministic for the same
                # payload — retrying POST unchanged cannot help; go to GET.
                break
            break

    get_prompt = compact_prompt or prompt
    quoted = urllib.parse.quote(get_prompt, safe="")
    if len(quoted) <= 2000:
        import httpx
        url = f"https://text.pollinations.ai/{quoted}?model={_POLL_MODEL}"
        for attempt in range(3):
            try:
                async with httpx.AsyncClient(timeout=120, follow_redirects=True) as client:
                    resp = await client.get(url)
            except Exception as e:
                last_exc = e
                if attempt < 2:
                    await asyncio.sleep(2)
                    continue
                break
            if resp.status_code == 200 and resp.text.strip():
                return resp.text
            if attempt < 2 and resp.status_code == 402:
                wait = _kw_wait_from_text(resp.text or "")
                await asyncio.sleep(min(wait + 2, 65) if wait else 10)
                continue
            if attempt < 2 and resp.status_code == 400:
                await asyncio.sleep(2)
                continue
            break
    if last_exc is not None:
        raise last_exc
    raise RuntimeError("Pollinations keyless call failed")


async def _kw_call_model(prompt: str, db: AsyncSession, compact_prompt: str = "") -> str:
    """User's configured provider chain first (primary model wins via
    query_with_fallback). No config yet, or every config failed (canned
    fallback text), -> Pollinations keyless, no API key needed."""
    from ai.fallback import query_with_fallback
    result = await db.execute(select(AIConfig))
    has_config = bool(result.scalars().all())
    text = ""
    if has_config:
        text = await query_with_fallback(prompt, db, max_tokens=2500)
    if not text or text.strip().startswith("I would be happy"):
        text = await _kw_pollinations(prompt, compact_prompt)
    return text or ""


def _kw_build_prompt(goal: str, data: KeywordGenerateRequest, existing_include, existing_exclude, need: int) -> str:
    mode_hint = _KEYWORD_GOALS.get(goal, "")
    answers = (
        f"Goal: {goal}\nField / role / service they want: {data.field.strip()}\n"
        f"Form / level / type: {data.form.strip() or 'any'}\n"
        f"Place and languages: {data.place.strip() or 'Morocco, French and English'}\n"
        f"Extra specifics from the user: {data.extra.strip() or 'none'}"
    )
    if existing_include:
        return (
            "You generate ADDITIONAL search keywords. Below are terms already collected; "
            "do NOT repeat any of them (accent-only changes count as repeats).\n\n"
            f"ALREADY HAVE ({len(existing_include)}): {', '.join(existing_include[:80])}\n\n"
            f"THE USER WANTS:\n{answers}\n\n"
            f"Return ONLY a JSON object with keys \"include\" and \"exclude\". "
            f"\"include\" must contain at least {need} NEW terms, same intent only. "
            "\"exclude\" must contain at least 5 NEW opposite-intent terms not already listed. "
            "No text before or after the JSON."
        )
    return (
        "You write search keywords for a job/client scraping tool. The user answered 4 questions:\n\n"
        f"{answers}\n\n"
        "Output ONLY a JSON object with keys \"name\", \"include\", \"exclude\" "
        + (", \"mode\", \"platforms\"." if goal == "other" else ".")
        + "\nRules:\n"
        "1. \"include\": 60 to 80 SHORT search phrases (1-4 words each), ALL with the SAME intent as the goal. "
        "Cover every realistic way this is written in real postings:\n"
        "   - languages from the place answer (e.g. French AND English for Morocco; Arabic-script words only where Moroccans actually post them)\n"
        "   - synonyms (telecom / telecommunications / reseaux / network)\n"
        "   - abbreviations AND expanded forms (PFE, PFA, CCNA, FTTH, NOC, SOC...)\n"
        "   - word-order variants (stage reseau, reseau stagiaire, network intern, intern network...)\n"
        "   - singular/plural and recruiter title phrasing (offre de stage..., recrute un stagiaire..., looking for a...)\n"
        "   - skill/tool combinations natural to the field\n"
        "   Every variant MUST change a domain word (synonym, abbreviation or tool). NEVER create variants that "
        "only swap country/language/filler words (Maroc, français, anglais, arabe, bilingue, recrutement, recherche, formation...). "
        "Those filler swaps waste slots and make unrelated offers match.\n"
        "2. Do NOT waste slots on accent-only duplicates (the matcher folds accents). Every term must be a real variant.\n"
        "3. No generic or ambiguous single words alone (job, hire, work, emploi, mobile, développement, intégration, architecture, "
        "réseau, télécom, network, security...). Every term must be domain-qualified: a field word combined with a level/type/tool/context. "
        "No term may contain a comma.\n"
        "4. \"exclude\": at least 12 SHORT generic blocker terms (1-3 words): wrong seniority (senior, confirmé, CDI, temps plein, manager), "
        "wrong domains (marketing, ressources humaines, commercial, comptabilité...), wrong types. Short generic blockers ONLY — "
        "never long descriptive phrases, they never match anything. Exclude terms must NOT overlap include terms.\n"
        "5. \"name\": a short preset name in the user's likely language style, no emoji.\n"
        + ("6. \"mode\": one of job_hunter, internship_scout, clients_excavator. \"platforms\": subset of "
           "Reddit, Craigslist, Mastodon, Indeed, HackerNews, Google Alerts, LinkedIn, Lionbridge, Joblia, Stagiaires.\n"
           if goal == "other" else f"6. The search mode is fixed: {mode_hint}. Do not output mode/platforms.\n")
        + "Start with { and end with }. Nothing else."
    )


@router.post("/generate-keywords")
async def generate_keywords(data: KeywordGenerateRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """AI keyword builder: 4 wizard answers -> >=50 same-intent include terms
    plus opposite-intent excludes. Uses the user's configured provider/model
    (primary first); falls back to keyless Pollinations when no provider is
    configured yet or all configured ones fail. Server-side validation is
    mandatory — the AI output is never trusted as-is."""
    field = (data.field or "").strip()
    if len(field) < 2:
        raise HTTPException(status_code=422, detail="Tell us the field, role or service first (question 2).")
    goal = (data.goal or "other").strip().lower()
    if goal not in ("clients", "job", "internship", "other"):
        goal = "other"

    include: list = []
    exclude: list = []
    name = ""
    ai_mode = ""
    ai_platforms: list = []

    for attempt in range(3):
        need = max(60 - len(include), 20) if include else 60
        prompt = _kw_build_prompt(goal, data, include, exclude, need)
        compact_prompt = _kw_build_prompt_compact(goal, data, need, has_existing=bool(include))
        try:
            text = await _kw_call_model(prompt, db, compact_prompt)
        except Exception as e:
            raise HTTPException(status_code=502, detail=_kw_error_detail(e))
        obj = _kw_extract_json(text)
        if obj is None:
            if attempt == 0 and not include:
                continue  # one plain retry for a malformed first response
            break
        if attempt == 0 and not include:
            raw_name = obj.get("name")
            if isinstance(raw_name, str):
                name = re.sub(r"\s+", " ", raw_name).strip()[:60]
            raw_mode = obj.get("mode")
            if isinstance(raw_mode, str) and raw_mode.strip() in _KEYWORD_GOALS.values():
                ai_mode = raw_mode.strip()
            raw_platforms = obj.get("platforms")
            if isinstance(raw_platforms, list):
                ai_platforms = [p for p in raw_platforms if isinstance(p, str) and p in _KNOWN_PLATFORMS]
        new_include = _kw_clean_terms(obj.get("include"))
        new_exclude = _kw_clean_terms(obj.get("exclude"))
        seen_i = {_kw_fold(t) for t in include}
        include.extend(t for t in new_include if _kw_fold(t) not in seen_i)
        seen_e = {_kw_fold(t) for t in exclude}
        exclude.extend(t for t in new_exclude if _kw_fold(t) not in seen_e)
        if len(include) >= _KEYWORD_MIN_INCLUDE and len(exclude) >= _KEYWORD_MIN_EXCLUDE:
            break

    # Cap at 80: beyond that, extra AI variants are filler that loosens the
    # scrapers' domain-token gate instead of adding real coverage.
    include = _kw_clean_terms(include)[:80]
    include_keys = {_kw_fold(t) for t in include}
    exclude = [t for t in _kw_clean_terms(exclude) if _kw_fold(t) not in include_keys]

    if len(include) < _KEYWORD_MIN_INCLUDE:
        raise HTTPException(
            status_code=502,
            detail=(
                f"The AI only returned {len(include)} usable keywords (minimum {_KEYWORD_MIN_INCLUDE}). "
                "Try again, or add more detail in question 2."
            ),
        )
    if len(exclude) < _KEYWORD_MIN_EXCLUDE:
        # Opposite-intent guards are deterministic per goal; never ship a preset without them.
        defaults = {
            "internship": ["senior", "confirme", "manager", "principal", "5+ ans d experience", "10 years experience", "CDI", "lead engineer", "architecte senior"],
            "job": ["stagiaire", "stage pfe", "internship", "intern", "student", "entry level", "junior"],
            "clients": ["looking for work", "available for hire", "seeking employment", "resume attached", "open to work", "freelancer looking"],
            "other": ["senior", "looking for work", "available for hire"],
        }
        for term in defaults.get(goal, defaults["other"]):
            if _kw_fold(term) not in include_keys and _kw_fold(term) not in {_kw_fold(t) for t in exclude}:
                exclude.append(term)

    mode = _KEYWORD_GOALS.get(goal) or ai_mode
    platforms = list(_KEYWORD_PLATFORMS[goal]) if goal != "other" else (ai_platforms or list(_KEYWORD_PLATFORMS["other"]))
    if not name:
        label = {"clients": "Clients", "job": "Jobs", "internship": "Internships", "other": "Search"}.get(goal, "Search")
        form_part = f" {data.form.strip()}" if data.form.strip() else ""
        name = f"{label}{form_part} — {field}"[:60]

    return {
        "name": name,
        "mode": mode,
        "platforms": platforms,
        "include": include,
        "exclude": exclude,
    }


@router.post("/config/{config_id}/primary")
async def set_primary_ai_config(config_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(AIConfig).where(AIConfig.id == config_id))
    config = result.scalar_one_or_none()
    if not config:
        raise HTTPException(status_code=404, detail="Config not found")
    
    # Set all configs is_primary = False
    await db.execute(update(AIConfig).values(is_primary=False))
    
    # Set this one to True
    config.is_primary = True
    await db.commit()
    await db.refresh(config)
    return {"status": "ok", "primary_id": config.id}

@router.get("/resume", response_model=ResumeDataOut)
async def get_resume(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id).limit(1))
    resume = result.scalars().first()
    if not resume:
        raise HTTPException(status_code=404, detail="No resume data found")
    return resume

@router.post("/resume/upload-file", response_model=ResumeDataOut)
async def upload_resume_file(file: UploadFile = File(...), db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    from ai.resume_parser import parse_resume
    from utils.file_parser import extract_text_from_file
    content = await file.read()
    raw_text = await extract_text_from_file(content, file.filename)

    file_path = None
    if file.filename:
        safe_name = f"resume_{current_user.id}_{file.filename}"
        dest = UPLOADS_DIR / safe_name
        with open(dest, "wb") as f:
            f.write(content)
        file_path = str(dest)

    parsed = await parse_resume(raw_text, db)
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id))
    existing = result.scalar_one_or_none()
    if existing:
        for key, value in parsed.items():
            setattr(existing, key, value)
        existing.raw_text = raw_text
        existing.resume_file_path = file_path
        resume = existing
    else:
        resume_data = {**parsed, "resume_file_path": file_path}
        resume = ResumeData(user_id=current_user.id, raw_text=raw_text, **resume_data)
        db.add(resume)
    await db.commit()
    await db.refresh(resume)
    return resume

@router.post("/resume", response_model=ResumeDataOut)
async def upload_resume(data: ResumeUpload, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    from ai.resume_parser import parse_resume
    parsed = await parse_resume(data.raw_text, db)
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id))
    existing = result.scalar_one_or_none()
    if existing:
        for key, value in parsed.items():
            setattr(existing, key, value)
        existing.raw_text = data.raw_text
        resume = existing
    else:
        resume = ResumeData(user_id=current_user.id, raw_text=data.raw_text, **parsed)
        db.add(resume)
    await db.commit()
    await db.refresh(resume)
    return resume

class ResumeExtractRequest(BaseModel):
    field: str = ""        # skills | certifications
    raw_text: str = ""     # optional: current editor text if not saved yet


@router.post("/resume/extract-more")
async def extract_more_resume_fields(data: ResumeExtractRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Auto-extract skills/certifications from the uploaded resume text and
    APPEND them to the stored list. Existing entries are never removed or
    reordered; extracted duplicates (case/accent-insensitive) are skipped.
    Primary path is the AI parser (same provider chain as everywhere);
    regex extractors are the fallback."""
    import unicodedata

    field = (data.field or "").strip().lower()
    if field not in ("skills", "certifications"):
        raise HTTPException(status_code=422, detail="field must be 'skills' or 'certifications'")

    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id))
    resume = result.scalars().first()
    if not resume:
        raise HTTPException(status_code=400, detail="Upload a resume first, then extract from it.")
    raw = (data.raw_text or "").strip() or (resume.raw_text or "")
    if not raw.strip():
        raise HTTPException(status_code=400, detail="No resume text found. Upload or paste your resume first.")

    extracted = []
    try:
        from ai.ai_resume_parser import ai_parse_resume
        parsed = await ai_parse_resume(raw, db)
        extracted = parsed.get(field) or []
    except Exception:
        extracted = []
    if not extracted:
        from ai.resume_parser import _extract_skills, _extract_certifications
        extracted = _extract_skills(raw.lower()) if field == "skills" else _extract_certifications(raw)

    def _fold(s: str) -> str:
        t = unicodedata.normalize("NFD", str(s or "").lower())
        return "".join(c for c in t if not unicodedata.combining(c)).strip()

    def _clean(item):
        t = re.sub(r"\s+", " ", str(item or "")).strip(" \t\"'`•-–—:;.")
        if not t or len(t) > 80:
            return ""
        if re.fullmatch(r"[\d./-]+", t):  # numbers / fractions like "1/2" are parser junk
            return ""
        return t

    existing = getattr(resume, field) or []
    if isinstance(existing, str):
        try:
            existing = json.loads(existing)
        except Exception:
            existing = [s.strip() for s in existing.split(",") if s.strip()]
    existing = [str(x) for x in existing]

    seen = {_fold(x) for x in existing}
    added = []
    cleaned_count = 0
    for item in extracted or []:
        c = _clean(item)
        if not c:
            continue
        cleaned_count += 1
        key = _fold(c)
        if key in seen:
            continue
        seen.add(key)
        added.append(c)
    skipped = cleaned_count - len(added)

    merged = existing + added
    setattr(resume, field, merged)
    await db.commit()
    await db.refresh(resume)
    return {"field": field, "added": added, "skipped": skipped, "total": merged}


@router.put("/resume", response_model=ResumeDataOut)
async def update_resume(data: ResumeUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id).limit(1))
    resume = result.scalars().first()
    if not resume:
        raise HTTPException(status_code=404, detail="No resume data found")
    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(resume, key, value)
    await db.commit()
    await db.refresh(resume)
    return resume
