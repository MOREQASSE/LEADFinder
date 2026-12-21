from datetime import datetime
import feedparser
from scrapers.base import BaseScraper, ScrapedLead, _term_in, passes_domain_gate

class HackerNewsScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "HackerNews"

    async def scrape(self) -> list[ScrapedLead]:
        leads = []
        base_keywords = await self._get_keywords("looking for,need a,hire,website,web dev,freelance,job,internship")
        is_custom = await self._has_custom_keywords()
        if is_custom:
            keywords = [k.strip().lower() for k in base_keywords if k.strip()]
        else:
            keywords = await self._get_mode_keywords(base_keywords)
        exclude = await self._get_mode_exclude(await self._get_exclude("free,cheap,no pay"))
        mode = await self._get_mode()
        
        try:
            # Check preset to decide which feeds to use
            preset = "websites"
            if self.db:
                from utils.settings_loader import get_setting
                preset = await get_setting(self.db, "search_preset_active", "websites")
            
            # Mode-aware feed selection
            if mode == "job_hunter":
                feeds = [
                    ("https://hnrss.org/jobs", 30),  # Who is hiring
                    ("https://hnrss.org/frontpage", 10),
                ]
            elif mode == "internship_scout":
                feeds = [
                    ("https://hnrss.org/jobs", 20),
                    ("https://hnrss.org/frontpage", 15),
                ]
            elif mode == "clients_excavator":
                feeds = [
                    ("https://hnrss.org/frontpage", 20),
                    ("https://hnrss.org/jobs", 10),
                    ("https://hnrss.org/show", 10),
                ]
            elif any(term in preset for term in ["job", "internship", "cybersecurity", "network"]):
                feeds = [
                    ("https://hnrss.org/jobs", 20),
                    ("https://hnrss.org/frontpage", 10),
                ]
            else:
                feeds = [
                    ("https://hnrss.org/frontpage", 20),
                    ("https://hnrss.org/jobs", 10),
                ]
            
            for feed_url, limit in feeds:
                try:
                    feed = feedparser.parse(feed_url)
                    for entry in feed.entries[:limit]:
                        title_lower = entry.title.lower()
                        desc_lower = entry.get("summary", "").lower()
                        combined = title_lower + " " + desc_lower
                        
                        # Domain gate (preset terms decide; substring ANY-match
                        # let unrelated posts through on a single common word).
                        matches_keyword = passes_domain_gate(entry.title, entry.get("summary", ""), keywords, is_custom)
                        matches_exclude = any(_term_in(combined, ex) for ex in exclude)
                        
                        if matches_keyword and not matches_exclude:
                            author = entry.get("author_detail", {}).get("name", "") or ""
                            leads.append(ScrapedLead(
                                title=entry.title,
                                platform="HackerNews",
                                url=entry.link,
                                author=author,
                                timestamp=datetime(*entry.published_parsed[:6]) if hasattr(entry, "published_parsed") else None,
                                description=entry.get("summary", "")[:500],
                            ))
                except Exception as e:
                    print(f"HackerNews feed {feed_url} error: {e}")
                    continue
        except Exception as e:
            print(f"HackerNews scrape error: {e}")
        return leads
