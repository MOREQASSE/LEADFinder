from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from database import get_db
from models import Experience, ResumeData, User
from schemas import ExperienceOut, ExperienceCreate, ExperienceUpdate
from auth import get_current_user
from utils.ai_caller import call_ai
from ai.resume_parser import extract_experiences
import json
import logging
import re

logger = logging.getLogger("routers.experience")

router = APIRouter(prefix="/api/experience", tags=["experience"])

EMPLOYMENT_TYPES = ("job", "internship", "freelance")


def _parse_ai_experiences(response: str):
    text = re.sub(r"```(?:json)?", "", response)
    json_match = re.search(r"\[.*\]", text, re.DOTALL)
    if not json_match:
        json_match = re.search(r"\{.*\}", text, re.DOTALL)
    if not json_match:
        return None
    try:
        parsed = json.loads(json_match.group(0))
    except json.JSONDecodeError:
        return None
    if isinstance(parsed, list):
        items = parsed
    elif isinstance(parsed, dict):
        items = None
        for key in ("experiences", "jobs", "items", "entries", "data"):
            val = parsed.get(key)
            if isinstance(val, list):
                items = val
                break
        if items is None:
            return None
    else:
        return None
    return [p for p in items if isinstance(p, dict) and (p.get("company") or p.get("role"))]


@router.get("/", response_model=list[ExperienceOut])
async def list_experiences(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(Experience).where(Experience.user_id == current_user.id).order_by(Experience.created_at.desc())
    )
    return result.scalars().all()


@router.post("/", response_model=ExperienceOut)
async def create_experience(data: ExperienceCreate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    exp = Experience(user_id=current_user.id, **data.model_dump())
    if exp.employment_type not in EMPLOYMENT_TYPES:
        exp.employment_type = "job"
    db.add(exp)
    await db.commit()
    await db.refresh(exp)
    return exp


@router.put("/{experience_id}", response_model=ExperienceOut)
async def update_experience(experience_id: int, data: ExperienceUpdate, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Experience).where(Experience.id == experience_id, Experience.user_id == current_user.id))
    exp = result.scalar_one_or_none()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(exp, key, value)
    if exp.employment_type not in EMPLOYMENT_TYPES:
        exp.employment_type = "job"
    await db.commit()
    await db.refresh(exp)
    return exp


@router.delete("/{experience_id}")
async def delete_experience(experience_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(Experience).where(Experience.id == experience_id, Experience.user_id == current_user.id))
    exp = result.scalar_one_or_none()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience not found")
    await db.delete(exp)
    await db.commit()
    return {"status": "deleted"}


@router.post("/extract", response_model=list[ExperienceOut])
async def extract_experiences_from_resume(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id).limit(1))
    resume = result.scalars().first()
    if not resume:
        raise HTTPException(status_code=400, detail="No resume data found. Upload your resume first.")

    source_text = ""
    if resume.raw_text:
        source_text = resume.raw_text[:5000]
    if not source_text.strip():
        raise HTTPException(status_code=400, detail="No resume text found.")

    prompt = f"""Extract professional experience entries (jobs, internships, freelance work) from the following resume text. Return a JSON array of objects with these exact keys:
- company (string, required if known)
- role (string, job title, required if known)
- location (string)
- start_date (string, e.g. "Jan 2020")
- end_date (string, e.g. "Dec 2022", empty if current)
- is_current (boolean)
- employment_type (one of: job, internship, freelance)
- description (string, duties and achievements)

Text:
{source_text}

Return ONLY the JSON array, no other text."""

    entries = None
    try:
        response = await call_ai(prompt, db, max_tokens=1500)
        entries = _parse_ai_experiences(response)
        logger.info("experience/extract: AI returned %d entr(ies)", len(entries) if entries else 0)
    except Exception as e:
        logger.warning("experience/extract: AI path failed: %s", str(e)[:200])

    if not entries:
        logger.warning("experience/extract: falling back to local regex extraction")
        entries = extract_experiences(resume.raw_text or "")

    if not entries:
        raise HTTPException(status_code=404, detail="No work experience could be extracted from your resume.")

    existing_result = await db.execute(
        select(Experience.company, Experience.role, Experience.start_date).where(Experience.user_id == current_user.id)
    )
    existing_keys = {
        ((c or "").lower(), (r or "").lower(), (s or "").lower())
        for c, r, s in existing_result.all()
    }

    created = []
    for p in entries:
        company = str(p.get("company") or "").strip()[:120]
        role = str(p.get("role") or "").strip()[:120]
        start_date = str(p.get("start_date") or "").strip()[:30]
        if not company and not role:
            continue
        key = (company.lower(), role.lower(), start_date.lower())
        if key in existing_keys:
            continue
        emp_type = str(p.get("employment_type") or "job").strip().lower()
        if emp_type not in EMPLOYMENT_TYPES:
            emp_type = "job"
        is_current = p.get("is_current")
        is_current = bool(is_current) if isinstance(is_current, bool) else str(is_current).lower() in ("true", "1", "yes")
        exp = Experience(
            user_id=current_user.id,
            company=company,
            role=role,
            location=(str(p.get("location") or "").strip()[:120] or None),
            start_date=(start_date or None),
            end_date=(str(p.get("end_date") or "").strip()[:30] or None),
            is_current=is_current,
            employment_type=emp_type,
            description=(str(p.get("description") or "").strip()[:2000] or None),
        )
        db.add(exp)
        existing_keys.add(key)
        created.append(exp)

    await db.commit()
    for c in created:
        await db.refresh(c)
    return created
