"""Bulk email sender endpoints.

Flow: readiness -> recipients (built in the frontend from CSV/paste/leads)
-> templates with {{variables}} -> test send -> campaign send loop.
Sending reuses utils.email_sender (Gmail SMTP + app password from Settings,
hourly/daily rate limits) via send_bulk_email (multipart alternative).
"""
import asyncio
import base64
import binascii
import html as html_lib
import json
import mimetypes
import re
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_user
from database import async_session, get_db
from models import BulkCampaign, BulkRecipient, ResumeData, User
from utils.email_sender import (
    get_gmail_credentials, check_rate_limits, send_bulk_email,
    RATE_LIMIT_KEY, RATE_LIMIT_DAILY_KEY, SEND_LOG_KEY, DEFAULT_HOURLY, DEFAULT_DAILY,
)
from utils.settings_loader import get_setting

router = APIRouter(prefix="/api/bulk-email", tags=["bulk-email"])

_TOKEN_RE = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_MODES = ("plain", "designed", "html")

UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "uploads" / "bulk_attachments"
MAX_ATTACHMENTS = 10
MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
MAX_ATTACHMENTS_TOTAL_BYTES = 20 * 1024 * 1024


def _sanitize_filename(name: str) -> str:
    base = Path(str(name or "")).name
    base = re.sub(r"[\x00-\x1f\x7f/\\]", "_", base).strip(" .")
    return base[:120] or "attachment"


def _decode_attachments(raw_list):
    """Validate + decode frontend attachment payloads.
    Returns [(filename, bytes, content_type)]. Raises 422 on any problem."""
    items = raw_list or []
    if len(items) > MAX_ATTACHMENTS:
        raise HTTPException(status_code=422, detail=f"Maximum {MAX_ATTACHMENTS} attachments per email.")
    decoded = []
    total = 0
    for item in items:
        if not isinstance(item, dict):
            continue
        filename = _sanitize_filename(str(item.get("filename") or "attachment"))
        b64 = str(item.get("content_base64") or "")
        if "," in b64 and b64.startswith("data:"):
            b64 = b64.split(",", 1)[1]
        try:
            data = base64.b64decode(b64, validate=True)
        except (binascii.Error, ValueError):
            raise HTTPException(status_code=422, detail=f"Attachment '{filename}' is not valid base64 data.")
        if not data:
            continue
        if len(data) > MAX_ATTACHMENT_BYTES:
            raise HTTPException(status_code=422, detail=f"Attachment '{filename}' exceeds 8 MB.")
        total += len(data)
        if total > MAX_ATTACHMENTS_TOTAL_BYTES:
            raise HTTPException(status_code=422, detail="Total attachments exceed 20 MB.")
        ctype = str(item.get("content_type") or "") or mimetypes.guess_type(filename)[0] or "application/octet-stream"
        decoded.append((filename, data, ctype))
    return decoded


_NULL_LIKE = {"", "null", "none", "n/a", "na", "-", "_", "\u2014", "\u2013", "nil", "undefined"}


def is_missing_value(v) -> bool:
    return str(v or "").strip().lower() in _NULL_LIKE


def strip_null_like(values: dict) -> dict:
    """Safety net at send time: null-like strings ('-', 'Null', 'n/a'...)
    count as missing, never as literal email text."""
    return {k: v for k, v in (values or {}).items() if not is_missing_value(v)}


def render_template(template: str, values: dict, escape_html: bool = False) -> str:
    values = strip_null_like(values)
    def repl(m):
        v = str(values.get(m.group(1).strip(), "") or "")
        return html_lib.escape(v, quote=True) if escape_html else v
    rendered = _TOKEN_RE.sub(repl, template or "")
    # Cleanup after substitution: no space before punctuation
    # ("Bonjour {{person_name}}," + empty name -> "Bonjour," not "Bonjour ,").
    rendered = re.sub(r"\s+([,.!?;:])", r"\1", rendered)
    return rendered


async def _sender_values(db: AsyncSession, user_id: int) -> dict:
    resume = None
    try:
        result = await db.execute(select(ResumeData).where(ResumeData.user_id == user_id))
        resume = result.scalars().first()
    except Exception:
        resume = None
    creds = await get_gmail_credentials(db)
    gmail_addr = creds[0] if creds else ""
    now = datetime.now(timezone.utc)
    return {
        "sender_name": (resume.name if resume else "") or "",
        "sender_email": gmail_addr or (resume.email if resume else "") or "",
        "sender_phone": (resume.phone if resume else "") or "",
        "portfolio_url": (resume.portfolio_url if resume else "") or "",
        "year": str(now.year),
        "date": now.strftime("%d/%m/%Y"),
    }


def _recipient_values(row_vars: dict, email_addr: str, sender_values: dict) -> dict:
    values = dict(row_vars or {})
    values.setdefault("email", email_addr)
    values.update(sender_values)  # sender/year/date builtins always win
    return values


async def _rate_usage(db: AsyncSession) -> dict:
    hourly_max_s = await get_setting(db, RATE_LIMIT_KEY, str(DEFAULT_HOURLY))
    daily_max_s = await get_setting(db, RATE_LIMIT_DAILY_KEY, str(DEFAULT_DAILY))
    hourly_max = int(hourly_max_s) if hourly_max_s.isdigit() else DEFAULT_HOURLY
    daily_max = int(daily_max_s) if daily_max_s.isdigit() else DEFAULT_DAILY
    log_str = await get_setting(db, SEND_LOG_KEY, "[]")
    try:
        log = json.loads(log_str)
    except (json.JSONDecodeError, TypeError):
        log = []
    now = time.time()
    return {
        "hourly_used": len([t for t in log if t > now - 3600]),
        "hourly_limit": hourly_max,
        "daily_used": len([t for t in log if t > now - 86400]),
        "daily_limit": daily_max,
    }


@router.get("/readiness")
async def readiness(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    creds = await get_gmail_credentials(db)
    usage = await _rate_usage(db)
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id))
    resume = result.scalars().first()
    return {
        "gmail_configured": bool(creds),
        "gmail_email": creds[0] if creds else "",
        "sender_name": (resume.name if resume else "") or "",
        **usage,
    }


class GenerateRequest(BaseModel):
    mode: str = "plain"       # plain | designed | html
    purpose: str = ""         # internship application | job application | service introduction | follow-up | other
    tone: str = "professional"
    language: str = "en"
    preset_id: str = ""
    variable_keys: list = []
    extra: str = ""


@router.post("/generate")
async def generate_email_content(data: GenerateRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """AI-writes subject + body for the chosen mode. Variable tokens from
    variable_keys are preserved verbatim — the AI never invents values."""
    from ai.resume_generator import _doc_language_instruction, _extract_json
    from utils.ai_caller import call_ai

    mode = (data.mode or "plain").strip().lower()
    if mode not in _MODES:
        mode = "plain"
    result = await db.execute(select(ResumeData).where(ResumeData.user_id == current_user.id))
    resume = result.scalars().first()
    profile_lines = []
    if resume:
        if resume.name:
            profile_lines.append(f"Sender name: {resume.name}")
        if resume.skills:
            profile_lines.append(f"Sender skills: {', '.join(resume.skills)}")
        if resume.education:
            profile_lines.append(f"Sender education: {resume.education}")
        if resume.experience_years:
            profile_lines.append(f"Sender experience years: {resume.experience_years}")
        if resume.past_projects:
            profile_lines.append(f"Sender background: {(resume.past_projects or '')[:800]}")
    variables = [str(v).strip("{} ") for v in (data.variable_keys or []) if str(v).strip()]
    var_list = ", ".join("{{" + v + "}}" for v in variables) or "(none)"
    purpose = (data.purpose or "introduction").strip()
    tone = (data.tone or "professional").strip()

    base_rules = (
        "You write a cold outreach email for the sender profile below.\n"
        f"Purpose: {purpose}. Tone: {tone}.{'' if not data.extra.strip() else f' Extra instructions: {data.extra.strip()[:300]}'}\n"
        f"Available variables (use them where natural; keep tokens EXACTLY as written, never invent their values): {var_list}\n"
        "No emojis. No invented credentials, jobs, metrics or sender facts. "
        "Keep it concise and human.\n"
        + ("\n".join(profile_lines) or "Sender profile: not provided.")
    )
    if mode == "designed":
        shape = (
            'Output ONLY JSON: {"subject": "...", "intro": "...", "body": "...", "cta_text": "..."}. '
            "body paragraphs separated by a blank line. cta_text is a short button label."
        )
    elif mode == "html":
        shape = (
            'Output ONLY JSON: {"subject": "...", "html": "..."}. html is a complete email-ready '
            "HTML fragment with inline CSS only (tables or divs, max-width 600px), including a "
            "visible {{sender_name}} sign-off. No external assets or scripts."
        )
    else:
        shape = 'Output ONLY JSON: {"subject": "...", "text": "..."}.'

    prompt = f"{base_rules}\n{shape}{_doc_language_instruction(data.language)}"
    try:
        raw = await call_ai(prompt, db, system_prompt="", max_tokens=1800)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI call failed: {str(e)[:200]}")
    obj = _extract_json(raw)
    if not obj or not str(obj.get("subject") or "").strip():
        raise HTTPException(status_code=502, detail="AI returned an incomplete email. Please try again.")
    out = {"subject": str(obj.get("subject") or "").strip(), "mode": mode}
    if mode == "plain":
        out["text"] = str(obj.get("text") or "").strip()
        if not out["text"]:
            raise HTTPException(status_code=502, detail="AI returned an empty email body. Please try again.")
    elif mode == "designed":
        out["intro"] = str(obj.get("intro") or "").strip()
        out["body"] = str(obj.get("body") or "").strip()
        out["cta_text"] = str(obj.get("cta_text") or "").strip()
        if not (out["intro"] or out["body"]):
            raise HTTPException(status_code=502, detail="AI returned an empty email body. Please try again.")
    else:
        out["html"] = str(obj.get("html") or "").strip()
        if not out["html"]:
            raise HTTPException(status_code=502, detail="AI returned empty HTML. Please try again.")
    return out


class AttachmentIn(BaseModel):
    filename: str = ""
    content_base64: str = ""
    content_type: str = ""


class TestSendRequest(BaseModel):
    to: str = ""
    subject_template: str = ""
    text_template: str = ""
    html_template: str = ""
    sample_vars: dict = {}
    attachments: list = []


@router.post("/test")
async def test_send(data: TestSendRequest, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    to = (data.to or "").strip()
    if not _EMAIL_RE.match(to):
        raise HTTPException(status_code=422, detail="Enter a valid test recipient email.")
    sender_values = await _sender_values(db, current_user.id)
    values = _recipient_values(strip_null_like(data.sample_vars or {}), to, sender_values)
    subject = render_template(data.subject_template, values)
    text_body = render_template(data.text_template, values)
    html_body = render_template(data.html_template, values, escape_html=True) if data.html_template else None
    if html_body and not text_body.strip():
        from scrapers.jobposting import html_to_text
        text_body = html_to_text(html_body)
    attachments = _decode_attachments(data.attachments)
    ok, msg = await send_bulk_email(to, subject, text_body, html_body, db, attachments=attachments or None)
    if not ok:
        raise HTTPException(status_code=502, detail=msg)
    return {"sent": True, "to": to}


class RecipientIn(BaseModel):
    email: str = ""
    vars: dict = {}
    source: str = ""


class CampaignCreateRequest(BaseModel):
    name: str = ""
    mode: str = "plain"
    preset_id: str = ""
    subject_template: str = ""
    text_template: str = ""
    html_template: str = ""
    attachments: list = []
    recipients: list = []


def _serialize_campaign(c: BulkCampaign) -> dict:
    try:
        attachments_meta = json.loads(c.attachments_json or "[]")
        if not isinstance(attachments_meta, list):
            attachments_meta = []
    except (json.JSONDecodeError, TypeError):
        attachments_meta = []
    attachments = [
        {"filename": a.get("filename", ""), "size": a.get("size", 0), "content_type": a.get("content_type", "")}
        for a in attachments_meta if isinstance(a, dict)
    ]
    return {
        "attachments": attachments,
        "id": c.id,
        "name": c.name or "",
        "mode": c.mode,
        "preset_id": c.preset_id or "",
        "status": c.status,
        "total": c.total,
        "sent_count": c.sent_count,
        "failed_count": c.failed_count,
        "error": c.error or "",
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "updated_at": c.updated_at.isoformat() if c.updated_at else None,
    }


async def _run_campaign(campaign_id: int):
    async with async_session() as db:
        campaign = (await db.execute(select(BulkCampaign).where(BulkCampaign.id == campaign_id))).scalar_one_or_none()
        if not campaign or campaign.status == "cancelled":
            return
        campaign.status = "sending"
        await db.commit()
        sender_values = await _sender_values(db, campaign.user_id)
        rate_limited = False

        # Load campaign attachments once (persisted files survive resumes).
        attachments = []
        try:
            meta = json.loads(campaign.attachments_json or "[]")
        except (json.JSONDecodeError, TypeError):
            meta = []
        for item in meta if isinstance(meta, list) else []:
            try:
                path = Path(item.get("path") or "")
                if path.exists():
                    attachments.append((item.get("filename") or path.name, path.read_bytes(), item.get("content_type") or None))
            except Exception as e:
                print(f"BulkEmail: could not read attachment {item}: {e}")

        while True:
            result = await db.execute(
                select(BulkRecipient)
                .where(BulkRecipient.campaign_id == campaign_id, BulkRecipient.status == "pending")
                .order_by(BulkRecipient.id)
                .limit(1)
            )
            recipient = result.scalars().first()
            if not recipient:
                break
            fresh = await db.execute(
                select(BulkCampaign.status).where(BulkCampaign.id == campaign_id)
            )
            if fresh.scalar_one_or_none() == "cancelled":
                return

            try:
                row_vars = json.loads(recipient.vars_json or "{}")
            except (json.JSONDecodeError, TypeError):
                row_vars = {}
            values = _recipient_values(strip_null_like(row_vars), recipient.email, sender_values)
            subject = render_template(campaign.subject_template, values)
            text_body = render_template(campaign.text_template, values)
            html_body = None
            if campaign.html_template:
                html_body = render_template(campaign.html_template, values, escape_html=True)
                if not text_body.strip():
                    from scrapers.jobposting import html_to_text
                    text_body = html_to_text(html_body)

            ok, msg = await send_bulk_email(recipient.email, subject, text_body, html_body, db, attachments=attachments or None)
            if ok:
                recipient.status = "sent"
                recipient.sent_at = datetime.now(timezone.utc).replace(tzinfo=None)
                recipient.error = None
                campaign.sent_count = (campaign.sent_count or 0) + 1
            elif "limit reached" in msg.lower():
                campaign.status = "rate_limited"
                campaign.error = msg
                rate_limited = True
                await db.commit()
                return
            else:
                recipient.status = "failed"
                recipient.error = msg[:300]
                campaign.failed_count = (campaign.failed_count or 0) + 1
            await db.commit()
            await asyncio.sleep(1)

        if not rate_limited:
            campaign.status = "done"
            campaign.error = None
            await db.commit()


@router.post("/campaigns")
async def create_campaign(data: CampaignCreateRequest, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    mode = (data.mode or "plain").strip().lower()
    if mode not in _MODES:
        mode = "plain"
    if not (data.subject_template or "").strip():
        raise HTTPException(status_code=422, detail="Subject line is required.")
    if mode == "html" and not (data.html_template or "").strip():
        raise HTTPException(status_code=422, detail="HTML body is required for html mode.")
    if mode != "html" and not (data.text_template or "").strip():
        raise HTTPException(status_code=422, detail="Email body is required.")
    recipients_in = data.recipients or []
    if not recipients_in:
        raise HTTPException(status_code=422, detail="Select at least one recipient.")
    if len(recipients_in) > 500:
        raise HTTPException(status_code=422, detail="Maximum 500 recipients per campaign.")

    decoded_attachments = _decode_attachments(data.attachments)

    campaign = BulkCampaign(
        user_id=current_user.id,
        name=(data.name or "").strip()[:120] or None,
        mode=mode,
        preset_id=(data.preset_id or "").strip() or None,
        subject_template=data.subject_template,
        text_template=data.text_template or "",
        html_template=data.html_template or None,
        attachments_json="[]",
        total=len(recipients_in),
        sent_count=0,
        failed_count=0,
        status="queued",
    )
    db.add(campaign)
    await db.flush()

    if decoded_attachments:
        camp_dir = UPLOAD_DIR / str(campaign.id)
        camp_dir.mkdir(parents=True, exist_ok=True)
        meta = []
        for idx, (filename, blob, ctype) in enumerate(decoded_attachments):
            stored_name = f"{idx}_{filename}"
            stored_path = camp_dir / stored_name
            stored_path.write_bytes(blob)
            meta.append({
                "filename": filename,
                "size": len(blob),
                "content_type": ctype,
                "path": str(stored_path),
            })
        campaign.attachments_json = json.dumps(meta, ensure_ascii=False)
    for r in recipients_in:
        if not isinstance(r, dict):
            continue
        email_addr = str(r.get("email") or "").strip()
        status = "pending" if _EMAIL_RE.match(email_addr) else "skipped"
        db.add(BulkRecipient(
            campaign_id=campaign.id,
            email=email_addr,
            vars_json=json.dumps(r.get("vars") or {}, ensure_ascii=False),
            source=str(r.get("source") or "")[:120] or None,
            status=status,
            error=None if status == "pending" else "Invalid email address",
        ))
    await db.commit()
    await db.refresh(campaign)
    background_tasks.add_task(_run_campaign, campaign.id)
    return _serialize_campaign(campaign)


@router.get("/campaigns")
async def list_campaigns(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(BulkCampaign)
        .where(BulkCampaign.user_id == current_user.id)
        .order_by(BulkCampaign.created_at.desc())
        .limit(20)
    )
    return [_serialize_campaign(c) for c in result.scalars().all()]


@router.get("/campaigns/{campaign_id}")
async def get_campaign(campaign_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(BulkCampaign).where(BulkCampaign.id == campaign_id, BulkCampaign.user_id == current_user.id)
    )
    campaign = result.scalar_one_or_none()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    r_result = await db.execute(
        select(BulkRecipient).where(BulkRecipient.campaign_id == campaign_id).order_by(BulkRecipient.id)
    )
    recipients = [{
        "id": r.id,
        "email": r.email,
        "source": r.source or "",
        "status": r.status,
        "error": r.error or "",
        "sent_at": r.sent_at.isoformat() if r.sent_at else None,
    } for r in r_result.scalars().all()]
    return {**_serialize_campaign(campaign), "recipients": recipients}


@router.post("/campaigns/{campaign_id}/cancel")
async def cancel_campaign(campaign_id: int, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(BulkCampaign).where(BulkCampaign.id == campaign_id, BulkCampaign.user_id == current_user.id)
    )
    campaign = result.scalar_one_or_none()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    if campaign.status in ("queued", "sending", "rate_limited"):
        campaign.status = "cancelled"
        await db.commit()
    return _serialize_campaign(campaign)


@router.post("/campaigns/{campaign_id}/resume")
async def resume_campaign(campaign_id: int, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    result = await db.execute(
        select(BulkCampaign).where(BulkCampaign.id == campaign_id, BulkCampaign.user_id == current_user.id)
    )
    campaign = result.scalar_one_or_none()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    if campaign.status not in ("rate_limited", "cancelled", "failed"):
        raise HTTPException(status_code=409, detail=f"Campaign is {campaign.status}; only rate_limited/cancelled campaigns can resume.")
    campaign.status = "queued"
    campaign.error = None
    await db.commit()
    background_tasks.add_task(_run_campaign, campaign.id)
    return _serialize_campaign(campaign)
