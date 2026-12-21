from datetime import datetime
from scrapers.base import BaseScraper, ScrapedLead, passes_domain_gate
import re

def strip_html(html):
    """Strip HTML tags from text."""
    if not html:
        return ""
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html)
    # Decode common HTML entities
    text = text.replace('&lt;', '<').replace('&gt;', '>')
    text = text.replace('&amp;', '&').replace('&quot;', '"')
    text = text.replace('&#39;', "'").replace('&apos;', "'")
    text = text.replace('&nbsp;', ' ')
    # Clean up extra whitespace
    text = ' '.join(text.split())
    return text.strip()

class MastodonScraper(BaseScraper):
    def __init__(self, db=None):
        super().__init__(db)
        self.platform_name = "Mastodon"

    async def _get_access_token(self):
        """Get Mastodon access token from database."""
        if not self.db:
            return None
        from utils.settings_loader import get_setting
        return await get_setting(self.db, "mastodon_access_token", "") or None

    async def _get_hashtags(self):
        """Get hashtags based on preset and mode."""
        if not self.db:
            return ["webdev", "freelance", "website", "hireadeveloper"]
        from utils.settings_loader import get_setting
        preset = await get_setting(self.db, "search_preset_active", "websites")
        mode = await self._get_mode()
        
        # Mode takes precedence, then fall back to preset-based logic
        if mode == "job_hunter":
            return ["hiring", "jobs", "jobsearch", "careers", "remotework", "techjobs"]
        elif mode == "internship_scout":
            return ["internship", "internships", "intern", "entrylevel", "newgrad", "techintern",
                    "stage", "stages", "pfe", "alternance", "offredestage", "stagepfe"]
        elif mode == "clients_excavator":
            if "cybersecurity" in preset:
                return ["cybersecurity", "infosec", "pentesting", "securityjobs"]
            elif "network" in preset:
                return ["networking", "sysadmin", "devops", "networkengineer"]
            else:
                return ["webdev", "freelance", "website", "hireadeveloper", "webdesign"]
        
        # Fallback: preset-based
        if "cybersecurity" in preset:
            return ["cybersecurity", "infosec", "pentesting", "securityjobs"]
        elif "network" in preset:
            return ["networking", "sysadmin", "devops", "networkengineer"]
        elif "job" in preset or "internship" in preset:
            return ["jobs", "hiring", "jobsearch", "careers"]
        else:
            return ["webdev", "freelance", "website", "hireadeveloper"]

    async def scrape(self) -> list[ScrapedLead]:
        leads = []
        try:
            from mastodon import Mastodon
            access_token = await self._get_access_token()
            mastodon = Mastodon(
                access_token=access_token,
                api_base_url="https://mastodon.social",
            )
            
            base_keywords = await self._get_keywords("need,looking for,hire,website,job,internship")
            is_custom = await self._has_custom_keywords()
            if is_custom:
                # Hashtag timelines carry the MODE signal; keywords must carry
                # the PRESET domain signal only. Appending precise singles
                # (stage/intern) made ANY internship toot pass — removed.
                keywords = [k.strip().lower() for k in base_keywords if k.strip()]
            else:
                keywords = await self._get_mode_keywords(base_keywords)
            max_leads = await self._int_setting("mastodon_max_leads", 30, 1, 200)
            exclude = await self._get_mode_exclude(
                await self._get_exclude("free,cheap"))
            hashtags = await self._get_hashtags()

            def _content_hash(text: str) -> str:
                # Boosts/reposts share text under distinct URLs — dedupe those too.
                norm = re.sub(r"https?://\S+|#\w+|@\w+", "", text.lower())
                norm = re.sub(r"\s+", " ", norm).strip()
                return norm[:140]

            seen_urls: set[str] = set()
            seen_texts: set[str] = set()
            for tag in hashtags:
                if len(leads) >= max_leads:
                    break
                try:
                    results = mastodon.timeline_hashtag(tag, limit=20)
                    for post in results:
                        if len(leads) >= max_leads:
                            break
                        clean_content = strip_html(post.get("content", ""))
                        content = clean_content.lower()

                        from scrapers.base import _term_in
                        matches_keyword = passes_domain_gate(
                            clean_content[:200], clean_content, keywords, is_custom
                        )
                        matches_exclude = any(_term_in(content, ex) for ex in exclude)

                        if matches_keyword and not matches_exclude:
                            url = post.get("url", "")
                            if url and url in seen_urls:
                                continue
                            thash = _content_hash(post.get("content", ""))
                            if thash and thash in seen_texts:
                                continue
                            if url:
                                seen_urls.add(url)
                            if thash:
                                seen_texts.add(thash)
                            leads.append(ScrapedLead(
                                title=clean_content[:200],
                                platform="Mastodon",
                                url=post.get("url", ""),
                                timestamp=post.get("created_at"),
                                author=post.get("account", {}).get("username", ""),
                                description=clean_content[:1000],
                            ))
                except Exception as e:
                    print(f"Mastodon hashtag {tag} error: {e}")
                    continue
        except Exception as e:
            print(f"Mastodon scrape error: {e}")
        return leads
