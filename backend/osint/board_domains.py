"""Job-board / platform domains that must never be treated as the target
company's own domain. Contacts found on these domains (sitewide header/
footer chrome, mailto links, pattern guesses) belong to the platform,
not to the hiring company — harvesting them was the root cause of
"Stagiaires' phone number returned for a BTECHNOLOGIE lead".
"""
from urllib.parse import urlparse

BOARD_ROOTS = {
    "stagiaires.ma",
    "joblia.ma",
    "rekrute.com",
    "anapec.ma",
    "anapec.org",
    "emploi.ma",
    "indeed.com",
    "linkedin.com",
    "remoteok.com",
    "remotive.com",
    "weworkremotely.com",
    "glassdoor.com",
    "glassdoor.fr",
    "ziprecruiter.com",
    "bayt.com",
    "jooble.org",
    "jooble.com",
    "keejob.com",
    "craigslist.org",
    "reddit.com",
    "upwork.com",
    "google.com",
    "facebook.com",
    "instagram.com",
    "twitter.com",
    "x.com",
}


def host_of(url_or_host: str) -> str:
    s = str(url_or_host or "").strip().lower()
    if "@" in s and "://" not in s:
        s = s.split("@", 1)[1]
    if "://" in s:
        try:
            return (urlparse(s).hostname or "").lower()
        except Exception:
            return ""
    return s.split("/")[0].split(":")[0].strip()


def is_board_domain(url_or_host_or_email: str) -> bool:
    host = host_of(url_or_host_or_email)
    if not host:
        return False
    return any(host == root or host.endswith("." + root) for root in BOARD_ROOTS)
