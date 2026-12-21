from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger
from sqlalchemy import select
from database import async_session
from models import Lead
from notifications import notify_new_lead
from utils.ranking import calculate_rank
from utils.currency import convert_to_mad

scheduler = AsyncIOScheduler()

# (platform display name, interval minutes) — scrapes run in isolated
# subprocesses via scrapers.runner, so a hung/OOM scraper cannot kill
# this scheduler process (or the API).
JOBS = [
    ("Reddit", 2),
    ("Craigslist", 30),
    ("Mastodon", 5),
    ("Indeed", 60),
    ("HackerNews", 60),
    ("Google Alerts", 360),
    ("Lionbridge", 60),
    ("Joblia", 30),
    ("Stagiaires", 30),
    ("RemoteOK", 60),
    ("Remotive", 60),
    ("WeWorkRemotely", 60),
    ("Rekrute", 60),
    ("ANAPEC", 60),
]


async def run_scraper(platform_name: str):
    try:
        from scrapers.runner import run_platform_isolated
        result = await run_platform_isolated(platform_name)
        if result.error:
            print(f"Scraper {platform_name} error: {result.error}")
            return
        async with async_session() as db:
            new_leads = []
            for sl in result.leads:
                existing = await db.execute(select(Lead).where(Lead.url == sl.url))
                if existing.scalar_one_or_none():
                    continue
                mad_amount = None
                if sl.budget_min is not None:
                    mad_amount = await convert_to_mad(sl.budget_min, sl.budget_currency)
                rank = await calculate_rank(sl.budget_min, sl.budget_max, sl.description, sl.title, db)
                lead = Lead(
                    title=sl.title, platform=sl.platform, url=sl.url,
                    timestamp=sl.timestamp, author=sl.author,
                    budget_raw=sl.budget_raw, budget_min=sl.budget_min,
                    budget_max=sl.budget_max, budget_currency=sl.budget_currency,
                    budget_mad=mad_amount, description=sl.description,
                    rank=rank, status="new",
                )
                db.add(lead)
                new_leads.append(lead)
            if new_leads:
                await db.commit()
                for lead in new_leads:
                    await notify_new_lead(lead, db)
    except Exception as e:
        print(f"Scraper {platform_name} error: {e}")


def start_scheduler():
    for platform_name, minutes in JOBS:
        scheduler.add_job(run_scraper, IntervalTrigger(minutes=minutes), args=[platform_name])
    scheduler.start()
