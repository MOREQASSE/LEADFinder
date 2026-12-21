import smtplib
import json
import time
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from sqlalchemy.ext.asyncio import AsyncSession
from utils.settings_loader import get_setting

RATE_LIMIT_KEY = "email_rate_limit_hour"
RATE_LIMIT_DAILY_KEY = "email_rate_limit_daily"
SEND_LOG_KEY = "email_send_log"

DEFAULT_HOURLY = 100
DEFAULT_DAILY = 1000

async def get_gmail_credentials(db: AsyncSession) -> tuple[str, str] | None:
    email = await get_setting(db, "gmail_email", "")
    password = await get_setting(db, "gmail_app_password", "")
    if not email or not password:
        return None
    return (email, password)

async def check_rate_limits(db: AsyncSession) -> tuple[bool, str]:
    hourly_str = await get_setting(db, RATE_LIMIT_KEY, str(DEFAULT_HOURLY))
    daily_str = await get_setting(db, RATE_LIMIT_DAILY_KEY, str(DEFAULT_DAILY))
    hourly_max = int(hourly_str) if hourly_str.isdigit() else DEFAULT_HOURLY
    daily_max = int(daily_str) if daily_str.isdigit() else DEFAULT_DAILY

    log_str = await get_setting(db, SEND_LOG_KEY, "[]")
    try:
        log = json.loads(log_str)
    except (json.JSONDecodeError, TypeError):
        log = []

    now = time.time()
    hour_ago = now - 3600
    today_start = now - 86400

    recent_hour = [t for t in log if t > hour_ago]
    recent_day = [t for t in log if t > today_start]

    if len(recent_hour) >= hourly_max:
        return False, f"Hourly limit reached ({hourly_max}/hour)"
    if len(recent_day) >= daily_max:
        return False, f"Daily limit reached ({daily_max}/day)"

    return True, "ok"

async def log_send(db: AsyncSession):
    import json
    log_str = await get_setting(db, SEND_LOG_KEY, "[]")
    try:
        log = json.loads(log_str)
    except (json.JSONDecodeError, TypeError):
        log = []
    log.append(time.time())
    cutoff = time.time() - 86400 * 7
    log = [t for t in log if t > cutoff]
    from models import Setting
    from sqlalchemy import select
    result = await db.execute(select(Setting).where(Setting.key == SEND_LOG_KEY))
    setting = result.scalar_one_or_none()
    if setting:
        setting.value = json.dumps(log)
    else:
        db.add(Setting(key=SEND_LOG_KEY, value=json.dumps(log)))
    await db.commit()

async def send_bulk_email(to: str, subject: str, text_body: str, html_body: str | None, db: AsyncSession, attachments=None) -> tuple[bool, str]:
    """Bulk sender: proper multipart/alternative (plain always present,
    HTML part when provided) — better deliverability than HTML-only.
    attachments: optional list of (filename, bytes, content_type|None);
    when present the alternative part is wrapped in multipart/mixed.
    Reuses the same Gmail credentials and hourly/daily rate-limit log."""
    creds = await get_gmail_credentials(db)
    if not creds:
        return False, "Gmail not configured. Set gmail_email and gmail_app_password in Settings."

    email_addr, app_password = creds

    ok, msg = await check_rate_limits(db)
    if not ok:
        return False, msg

    try:
        alt = MIMEMultipart("alternative")
        alt.attach(MIMEText(text_body or "", "plain", "utf-8"))
        if html_body:
            alt.attach(MIMEText(html_body, "html", "utf-8"))

        if attachments:
            from email import encoders
            from email.mime.base import MIMEBase
            import mimetypes
            msg_obj = MIMEMultipart("mixed")
            msg_obj.attach(alt)
            for filename, data, ctype in attachments:
                maintype, _, subtype = (ctype or mimetypes.guess_type(filename)[0] or "application/octet-stream").partition("/")
                part = MIMEBase(maintype or "application", subtype or "octet-stream")
                part.set_payload(data)
                encoders.encode_base64(part)
                part.add_header("Content-Disposition", "attachment", filename=filename)
                msg_obj.attach(part)
        else:
            msg_obj = alt

        msg_obj["From"] = email_addr
        msg_obj["To"] = to
        msg_obj["Subject"] = subject

        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as server:
            server.login(email_addr, app_password)
            server.sendmail(email_addr, to, msg_obj.as_string())

        await log_send(db)
        return True, "Sent"
    except smtplib.SMTPAuthenticationError:
        return False, "Gmail authentication failed. Check app password."
    except smtplib.SMTPRecipientsRefused:
        return False, "Recipient refused by server."
    except Exception as e:
        return False, f"SMTP error: {str(e)}"


async def send_email(to: str, subject: str, html_body: str, db: AsyncSession) -> tuple[bool, str]:
    creds = await get_gmail_credentials(db)
    if not creds:
        return False, "Gmail not configured. Set gmail_email and gmail_app_password in Settings."

    email_addr, app_password = creds

    ok, msg = await check_rate_limits(db)
    if not ok:
        return False, msg

    try:
        msg_obj = MIMEMultipart("alternative")
        msg_obj["From"] = email_addr
        msg_obj["To"] = to
        msg_obj["Subject"] = subject
        msg_obj.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as server:
            server.login(email_addr, app_password)
            server.sendmail(email_addr, to, msg_obj.as_string())

        await log_send(db)
        return True, "Sent"
    except smtplib.SMTPAuthenticationError:
        return False, "Gmail authentication failed. Check app password."
    except smtplib.SMTPRecipientsRefused:
        return False, "Recipient refused by server."
    except Exception as e:
        return False, f"SMTP error: {str(e)}"
