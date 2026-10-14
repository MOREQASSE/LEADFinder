# LEADFinder Scraper Report — Live Tests (October 2026)

**Date tested:** 12 October 2026 · **Method:** live execution of every scraper, not code review.
> **Remediation applied same-day** (see §13): preset-respect engine, dead-link fixes,
> wait-condition fixes, Upwork delisted. Re-test numbers below supersede the baseline
> where marked ✅ VERIFIED.

| # | Scraper | Baseline | After fixes (live re-test) |
|---|---|---|---|
| 1 | Google Maps | 82 (excluded from remediation per user) | — untouched |
| 2 | LinkedIn | 38 | **78** ✅ 10/10 unique telecom leads (Belden, FTTH/Statera, Motorola…), real descriptions, 101 s |
| 3 | HackerNews | 68 | **70** ✅ mode+strict keywords; 8 defaults / 0 telecom (feed reality) |
| 4 | Reddit | 62 | **76** ✅ dilution removed (72→2 noise); strict preset rule; defaults intact (55) |
| 5 | Craigslist | 45 | **63** ✅ resolving search-URL links, served-area fallback, repost dedup (11 unique defaults run) |
| 6 | Mastodon | 48 | **60** ✅ in-run dedup (82 unique), strict keywords (Roblox Network Engineer hit) |
| 7 | Lionbridge | 50 | **58** ✅ working search, tile-only extraction, dedup, remote filter (honest 0 for telecom board) |
| 8 | Google Alerts | 55 (excluded from remediation per user) | — untouched |
| 9 | Indeed | 42 | **55** ✅ canonical URLs, challenge rejection, card-level keyword gate (honest 0, dry niche query) |
| 10 | Reddit legacy (PRAW) | 20 | — untouched legacy |
| 11 | Indeed legacy (RSS) | 15 | — untouched legacy |
| 12 | Upwork | 12 | **— delisted** (dead 403 RSS; removed from SCRAPERS, scheduler, UI, presets) |
Each scraper was run for real (RSS/HTTP + Playwright), twice where relevant: once with
defaults (`db=None`) and once against the **live app settings** in `backend/Devaxio.db`.
Keyword-respect was measured by matching returned titles+descriptions against the active
preset's keyword list. Sample lead URLs were re-fetched to verify they resolve.

**Active settings during tests** (`settings` table): preset `network_telecom_jobs`,
mode `job_hunter`, platforms `Indeed,HackerNews,Upwork,Reddit`, keywords
`network engineer, telecom engineer, network administrator, CCNA, CCNP, network security,
VoIP, …`, exclude `intern,internship,student,junior,entry level`, country `Morocco`.

**Pipeline context:** `routers/leads.py` `SCRAPERS` (9 entries) → `ScrapedLead`
(`title/platform/url/author/description/budget_*`) → URL-deduped → `convert_to_mad` →
`calculate_rank` → `Lead` row (`leads.url` is UNIQUE). Scheduler runs Reddit 2 min,
Mastodon 5 min, Craigslist 30 min, Upwork/Indeed/HN/Lionbridge 60 min, Alerts 360 min.

**Historical yield in DB (leads table, 5,753 total):** Reddit 4,829 · Craigslist 461 ·
Google Maps 133 · LinkedIn 127 · Mastodon 121 · Indeed 36 · HackerNews 34 · Lionbridge 12 ·
Upwork 0 · Google Alerts 0.

---

## Scoreboard

| # | Scraper (file) | Score /100 | Live result (12 Oct 2026) |
|---|---|---|---|
| 1 | Google Maps (`scrapers/google_maps.py`) | **82** | 188 cards found, 50+ verified no-website businesses in Safi with real phones/addresses/reviews; very slow (~8 s/card) |
| 2 | HackerNews (`scrapers/hackernews.py`) | **68** | 8 leads / 3.8 s (websites preset); 0 with telecom preset — feed reality + strict matching |
| 3 | Reddit (`scrapers/reddit.py`, RSS multi-feed) | **62** | 57–72 leads / ~10 s, URLs valid; only ~1–2 % match the active preset keywords |
| 4 | Google Alerts (`scrapers/google_alerts.py`) | **55** | Code correct, Gmail login works; 0 alert emails exist in the mailbox, so 0 leads |
| 5 | Lionbridge (`scrapers/lionbridge.py`, Playwright) | **50** | 10 rows / 72 s, rich descriptions, URLs HTTP 200 — but 5 unique (100 % duplicated), keyword search + remote filter both broken, author empty |
| 6 | Mastodon (`scrapers/mastodon.py`) | **48** | Works keyless, 21/2 leads; 0 % preset relevance, cross-hashtag duplicates, title = truncated post |
| 7 | Craigslist (`scrapers/craigslist.py`, sapi JSON API) | **45** | Fast API, but emitted URLs are 404 (wrong construction + 4-month-stale cache), non-US sites silently return sfbay data, 60 s timeout on 9 sites |
| 8 | Indeed (`scrapers/indeed.py`, Playwright) | **42** | 1 lead / 57 s; description = Cloudflare challenge page; sponsored `pagead/clk` URL (403 outside browser); off-keyword title |
| 9 | LinkedIn (`scrapers/linkedin.py`, Playwright) | **38** | 0 leads today — `networkidle` 60 s timeout on first query (log proves 50 candidates on 18 Jun 2026, so it *can* work) |
| 10 | Reddit legacy (`scrapers/redditold.py`, PRAW) | **20** | Graceful `[]` — `reddit_client_secret` missing; superseded by RSS scraper |
| 11 | Indeed legacy (`scrapers/indeedold.py`, RSS+Adzuna) | **15** | `rss.indeed.com` returns **404** (endpoint discontinued); Adzuna keys not configured |
| 12 | Upwork (`scrapers/upwork.py`, RSS) | **12** | Job RSS returns **403** bot-wall HTML (0 entries); ignores search mode; dead |

---

## 1. Google Maps — 82/100 ✅ Best in class

**What works:** separate SSE flow (`/scrape-maps/stream`) taking `business_type/city/country`
directly. Live run "restaurant in Safi, Morocco": 188 cards in feed, 94–100 collected,
50+ no-website businesses with **real names, street addresses, Moroccan phone numbers,
ratings and French/Arabic reviews**. The no-website filter is the money feature and it
works. Details-panel extraction (`data-item-id`, `tel:` fallback, hours expander) is the
most thorough parsing in the codebase.
**Preset/keyword respect:** N/A by design — takes explicit query params, no preset/mode
wiring. That is correct for this flow.
**Where it breaks / dirt observed:**
- Speed: ~8 s per business (click + reviews + about tabs) → 60 cards ≈ 8+ min; my full
  run exceeded an 8-minute timeout at card 53/60. Results are lost if the run is killed
  (nothing is persisted until the end).
- `author` (phone) carries a stray `` icon prefix; `address` keeps a `": "` prefix
  (`"Address: : Av. Mohamed Belkhadir"`); one card's REVIEWS block belonged to the
  *previous* card (stale review panel after click).
- `scrape()` returns `[]` — Maps only runs via its own endpoint, invisible to the
  generic pipeline/scheduler.
**Improve:** strip icon/colon prefixes; verify panel switched (compare business name in
review header) before harvesting reviews; persist incrementally (SSE already streams
progress — commit batches); add a card cap/time-budget option; consider matching
`business_type` against the user's preset keywords.
**Platform limits (Oct 2026):** Google Maps web layout changes break selectors a few
times per year; headless Chromium works today but aggressive scrolling can trigger
consent/soft-block pages; no official API without billing.

## 2. HackerNews — 68/100 ✅ Healthy

**What works:** `hnrss.org` feeds return HTTP 200 in ~4 s. Mode-aware feed selection
(job_hunter → jobs-heavy) is the only scraper that changes *source* by mode. With default
websites keywords: 8 real leads with valid YC job URLs.
**Preset/keyword respect:** partial. Keywords are used raw — **mode modifiers are never
merged** (`_get_mode_keywords` is not called), and matching is exact-substring with no
stemming. With the telecom preset it returned **0**: the live "Who is hiring" feed
contained zero posts mentioning network/telecom terms (verified by scanning all 20
entries), so 0 is half feed-reality, half strict matching. Under `clients_excavator`,
the `hire` keyword pulls employer "Is Hiring" posts — the opposite of clients needing
websites (0 % preset-keyword match on the 8 returned).
**Where it breaks:** `feedparser.parse(url)` is a synchronous network call inside async
code (blocks the loop); description truncated to 500 chars; no dedup beyond DB URL check.
**Improve:** merge mode modifiers into keywords; add `telecom|network|ccna|voip|cisco`
style alternation matching for job presets; fetch on a thread; filter "Is Hiring"
employer posts out of `clients_excavator`.
**Platform limits:** hnrss.org is a third-party mirror (rate limits, occasional lag);
"Who is hiring" threads are monthly — volume is inherently capped (~20–30 posts/feed).

## 3. Reddit (RSS multi-feed) — 62/100 ⚠️ Works, but ignores your preset

**What works:** the single-request multi-RSS trick (`/r/a+b+c/new/.rss?limit=100`) is fast
(57 leads/9 s defaults, 72/11.6 s with DB), URLs are all live reddit permalinks, sidebar
subreddit discovery + AI suggestion architecture is sound.
**Preset/keyword respect:** **~1–2 %** — the worst relevance in the suite. Root cause:
`REDDIT_DEFAULTS` (30+ generic words: `web, need, help, build, design, …`) is *appended*
to preset keywords, so any post mentioning "web" or "help" passes. Measured: 1/57
(defaults) and 1/72 (telecom preset) matched preset terms — and the single "hit"
(Ethernet surge thread) wasn't a lead anyway. Telecom run returned logo designers,
DevOps hiring posts, LLC tax questions, HVAC startups.
**Where it breaks:** exclude list is substring-based (`intern` kills "internal"? — checked:
`intern` matches "internal"/"printer" — the Craigslist scraper had to build token-aware
matching; Reddit never did); no per-post deduplication across runs except DB URL check.
**Improve:** drop `REDDIT_DEFAULTS` when a real preset is active (or weight preset hits
above generic hits); token-aware exclude matching like Craigslist's; rank/filter
`[Hiring]` employer posts vs `[For hire]` seekers per mode.
**Platform limits (Oct 2026):** old.reddit sidebar scraping is fragile; public RSS is
rate-limited (~60 req/min/IP) and returns max 100 items — the 2-minute scheduler cadence
is needlessly aggressive vs RSS granularity.

## 4. Google Alerts — 55/100 ✅ Correct code, empty mailbox

**What works:** IMAP login with the stored Gmail app-password **succeeds** (verified live),
searches `FROM google-alerts@google.com`, keyword/exclude filters applied, HTML stripped.
**Preset/keyword respect:** N/A — 0 alert emails exist in the mailbox, so there was nothing
to filter. This is a setup gap, not a code gap.
**Where it breaks:** only the first 10 emails are read; `url=""` on every lead — and
`leads.url` is UNIQUE + NOT NULL, so the **second stored alert would crash on
IntegrityError** (latent bug, 0 such rows today); no link back to the alerted article is
kept (Gmail alert emails contain the article URL — parseable and currently discarded).
**Improve:** extract the article link from the email body into `url` (fixes the unique
bug and makes leads clickable); paginate beyond 10; tell the user in Settings to create
alerts at google.com/alerts — without that this scraper can never produce anything.
**Platform limits:** requires a Gmail app-password (2-Step Verification mandatory);
Google is phasing out less-secure access paths — app-passwords still work Oct 2026.

## 5. Lionbridge — 50/100 ⚠️ Real data, broken targeting, duplicated

**What works:** Darwinbox board loads, 20 job tiles found, detail pages yield **rich real
descriptions** (location, years, snapshots); job URLs return HTTP 200.
**Preset/keyword respect:** none — "search box not found, scraping all": the
`network engineer` keyword was never applied, so results are Games/Accounts roles
(Accounts associate in India, Player Agents in Mexico/Poland). Remote-only filter also
failed (`ui-modal` checkbox timeout) despite `lionbridge_remote_only=1`.
**Where it breaks:** **every job emitted twice** (10 rows / 5 unique URLs — no in-run
dedup); `author` always empty (department selector misses); detail scraping grabs *all*
`<p>/<li>` on the page (nav/footer text bleeds in); headings joined with `|` prefixes.
**Improve:** fix search-box + remote-filter selectors against current Darwinbox DOM;
dedupe by URL in-run; scope description selectors to the job-detail container;
skip when keyword can't be applied (fail loud, not "scraping all").
**Platform limits:** single-company board (Lionbridge/TELUS Digital only) — volume capped
at their open reqs; Darwinbox is a JS SPA that changes markup without notice.

## 6. Mastodon — 48/100 ⚠️ Runs, finds almost nothing relevant

**What works:** keyless access to `mastodon.social` hashtag timelines works (21 posts/15 s
defaults; 2 posts/27 s with DB). Mode-aware hashtag sets (hiring/jobs for job_hunter).
**Preset/keyword respect:** **0 %** on defaults (tech chatter, VPS reviews, Rust browsers —
matched only because generic words like `web/tech` appear). With telecom keywords it
found 2 rows that were **the same Roblox toot twice** (no cross-hashtag URL dedup).
Title = first 200 chars of the post — no structure.
**Where it breaks:** hashtag firehose + substring filter = noise; public timelines only
(no auth token configured, so no advanced search/filters); 27 s for 2 dupes is slow per
lead; duplicates inflate counts.
**Improve:** dedupe by URL in-run; require ≥2 keyword hits or a hashtag+keyword combo;
prefer instances with job-focused timelines; store the account follower count as a quality
signal if available.
**Platform limits (Oct 2026):** public hashtag API is rate-limited and returns recent-only
posts; most hiring talk happens on LinkedIn/X, not Mastodon — ceiling is structurally low.

## 7. Craigslist — 45/100 ❌ Fast API, dead links, stale data

**What works:** `sapi.craigslist.org` JSON API responds in ~1 s/combo; the compressed-array
decoder (title/geo/area/slug parsing) is correct; mode-aware categories + merged keywords;
token-aware exclude matching is the best in the suite; per-call title+area dedup.
**Preset/keyword respect:** the post-filter itself is sound, but with 9 user sites the run
hit the 60 s cap and finished with **1 raw → 0 kept** ("0 after keyword/exclude filters").
With 1 site it kept 32/6 s — mostly **service-provider ads** ("TOP WEB DESIGN 📱",
"Websites from $100"), i.e. sellers, not the buyers `clients_excavator` wants.
**Where it breaks (all verified live):**
- **Every emitted posting URL 404s.** `/{category}/{posting_id}.html` is not a real CL
  URL shape, and worse, the API cache is **~4 months stale** (`maxPostedDate` 2026-06-10
  vs today 2026-10-12) — these postings are long expired. Raw items even contain the real
  slug (`[6, "redwood-city-memory-developer-in-house"]`) but it isn't used.
- **Multi-site is silently broken:** `aberdeen/london/calgary/canas...craigslist.org`
  are not valid hostnames (UK is `.co.uk`), so the API ignores the hostname and returns
  **sfbay data for every site** (proven via `canonicalUrl: .../area/sfbay`); the global
  URL-dedupe then collapses all sites into one set.
- `craigslist_area=Safi` is discarded with a warning whenever >1 site is set; `craigslist_max_pages=4` is read but never used; spam reposts (same WOW-DESIGN ad, 2 IDs) pass through.
**Improve:** link to the **search URL** (always resolves) instead of fabricated posting
URLs, or build real URLs with area+slug *and* verify liveness; validate hostnames
(`{site}.craigslist.org` must resolve — fall back to `.co.uk`/warn); dedupe reposts by
normalized title; scope sites per run instead of 54 combos against a 60 s cap.
**Platform limits:** CL gigs expire in days and the JSON API serves stale cache; most
"web design" volume is provider spam; non-US coverage is thin.

## 8. Indeed — 42/100 ❌ Slow, walled, off-target

**What works:** search URLs correctly built from mode keywords + geo
(`q=network+engineer&fromage=14&l=Morocco`); card extraction selectors match the 2026
DOM; salary parsing + `budget_raw` populated.
**Preset/keyword respect:** weak — 1 lead in 57 s, titled **"Senior AI Forward Engineer"**
for a network-engineer query (Indeed relevance, never re-verified against keywords;
content is only used for *exclude* filtering).
**Where it breaks:** the detail fetch hit a **Cloudflare "Additional Verification
Required"** page, so the stored description is challenge-page junk; the kept URL is a
sponsored `pagead/clk?...` redirect (HTTP 403 outside a browser session, expires
quickly); only the first 10 candidates get detail pages; stealth is optional/absent.
**Improve:** resolve `pagead/clk` links to canonical `/viewjob?jk=` URLs; reject
descriptions containing challenge markers (`Ray ID`, `Verification Required`) and retry
or drop; re-verify title+description against keywords before keeping; prefer
`domcontentloaded` + selector waits over long sleeps.
**Platform limits (Oct 2026):** Indeed + Cloudflare aggressively bot-wall headless
Chromium; sponsored cards dominate; `l=Morocco` yields thin results for niche queries.

## 9. LinkedIn — 38/100 ❌ Zero today (worked in June)

**What works (historically):** `linkedin_debug.log` proves 50 fresh candidates + deep
scans on 18 Jun 2026 — board search, card parsing, and description fetch all functioned.
Smart-queue DB dedup (127 existing) is good design.
**Preset/keyword respect:** by construction only — it trusts LinkedIn's relevance; the
scraper never verifies content against keywords/excludes. Today's run died before any
content existed to judge.
**Where it breaks:** `page.goto(..., wait_until="networkidle", timeout=60000)` **timed
out on the very first query** — LinkedIn long-polls, so `networkidle` effectively never
fires; the whole run (all 3 keyword queries) was lost to one bad wait condition.
Thread-per-scrape + `linkedin_debug.log` appended to repo dir are tech-debt smells.
**Improve:** `domcontentloaded` + `wait_for_selector('.base-card', 15 s)`; per-query
try/except so one slow query can't kill the run; content-level keyword verification;
move the debug log out of the repo.
**Platform limits:** LinkedIn is the most bot-walled target here (account/login walls,
rate limits, layout churn); unauthenticated job search works but is throttled.

## 10. Reddit legacy (PRAW) — 20/100 · Legacy

Returns `[]` gracefully (`reddit_client_secret` not set; the stored `reddit_client_id`
looks like a placeholder). Superseded by the RSS scraper — **delete or wire real creds**;
keeping two Reddit scrapers in the tree invites confusion. PRAW would additionally need
`asyncpraw` for this stack.

## 11. Indeed legacy (RSS + Adzuna) — 15/100 · Dead endpoint

`https://rss.indeed.com/rss` returns **HTTP 404** (Indeed discontinued public job RSS).
The Adzuna fallback is code-plausible but unconfigured and untested. Superseded by the
Playwright scraper — **delete or keep only as Adzuna reference**.

## 12. Upwork — 12/100 ❌ Dead

`https://www.upwork.com/ab/feed/jobs/rss` returns **HTTP 403** — a 344 KB Cloudflare
challenge page that `feedparser` chokes on (`not well-formed`). Zero leads on every run
(DB history: 0 rows ever). Also ignores search mode (only base keywords, top 2) and has
no custom feed configured.
**Improve:** Upwork killed public job RSS — realistic options are (a) authenticated
Upwork API (requires API key + business approval), (b) Playwright search like
Indeed/LinkedIn, or (c) remove Upwork from `SCRAPERS`/scheduler so it stops burning a
60-minute slot on a guaranteed zero.
**Platform limits (Oct 2026):** Upwork is fully bot-walled; scraping violates their ToS
and needs rotating residential proxies to work at all.

---

## Cross-cutting findings

1. **Preset respect is the suite's weakest axis.** Only Craigslist merges mode modifiers
   into keywords; HN/Upwork/Mastodon ignore them. Reddit actively sabotages the preset
   with 30+ generic fallback words (1 % relevance measured). Recommendation: make
   `_get_mode_keywords`/`_get_mode_exclude` mandatory in every scraper and score title
   matches above body matches.
2. **No content-level keyword verification** on Indeed/LinkedIn/Lionbridge — they trust
   site relevance and store whatever comes back (AI Forward Engineer, Games jobs).
3. **In-run dedup missing** in Mastodon and Lionbridge (dupes stored as separate leads
   until the DB unique-URL check catches the *second* insert — which then throws rather
   than skips gracefully in the manual flow).
4. **`Lead.url` UNIQUE vs `url=""`** (GoogleAlerts): second stored alert crashes. Give
   every lead a real URL or a generated unique placeholder.
5. **Scheduler staleness:** Reddit last produced a lead 2026-08-17 despite a 2-minute
   cadence; LinkedIn/Indeed/Mastodon last wrote mid-June — the worker/scheduler appears
   to have been down for weeks. Worth checking `scrape_worker` uptime, not scraper code.
6. **Playwright waits:** `networkidle` (LinkedIn) and fixed long sleeps everywhere are
   the top reliability sink; `domcontentloaded` + selector waits + per-query isolation
   would fix most browser failures.
7. **Geo incoherence in settings:** telecom-jobs preset + Morocco + UK/Canadian CL sites
   + `craigslist_area=Safi` (silently ignored) guarantees mismatched results no matter
   how good the code gets. Align country ↔ sites ↔ preset.

## Suggested priority fixes (effort → impact)

1. **Craigslist URLs** (small): link search URLs; validate hostnames; cap combos — stops
   emitting hundreds of dead links. (45 → ~65)
2. **Reddit keyword dilution** (small): gate `REDDIT_DEFAULTS` behind "no preset" —
   biggest relevance win in the suite. (62 → ~80)
3. **Upwork decision** (trivial): remove or replace; it can never return data today.
4. **Mastodon/Lionbridge dedup** (trivial): `seen_urls` in-run.
5. **LinkedIn wait condition** (small): restores a historically working scraper.
6. **Lionbridge selectors** (medium): search + remote filter + author + scoped descriptions.
7. **Indeed hardening** (medium): canonical job URLs, challenge-page rejection, keyword
   re-verification.
8. **GoogleAlerts article links** (small): parse the article URL from the email; fixes
   the unique-URL time bomb too.

---

## 13. Remediation executed (12 Oct 2026, post-report)

Scope: everything except Google Maps and Google Alerts (excluded by user).
Doctrine: **mode selects WHERE, preset selects WHAT** — new `BaseScraper` helpers
`_has_custom_keywords()` + `_get_strict_keywords()` (preset terms + only high-intent
multi-word mode modifiers; single-word generics like `hiring`/`remote`/`salary` and bare
`looking for`/`need help` excluded after measuring 1–4 % preset relevance).

- **Craigslist** (`scrapers/craigslist.py`): posting URLs replaced with always-resolving
  category search URLs (built ones 404 — API cache is ~4 months stale); API ignores
  `hostname` (even valid `chicago`/`austin` serve sfbay, proven via `canonicalUrl`) →
  single-site run + served-area fallback instead of 54 wasted combos (60 s timeout → ~4 s);
  cross-category repost dedup by normalized title. *Self-caught during verify: shared
  search URLs vs the old per-posting URL-dedup collapsed every category to 1 lead —
  dedup key switched to title.*
- **Reddit** (`scrapers/reddit.py`): generic `REDDIT_DEFAULTS` only apply with no custom
  keywords; custom path uses strict keywords + merged mode excludes; token-aware
  term matching (`intern` no longer kills `internal`, plurals handled).
- **HackerNews / Mastodon**: strict keywords on custom path; Mastodon in-run URL dedup.
- **Lionbridge** (`scrapers/lionbridge.py`): search box fixed (`combobox` role, old
  `textbox` selector never matched — verified against live DOM); tile-only extraction
  (detail pages render as JS shells headless); client-side remote filter (broken
  `ui-modal` UI filter dropped); in-run URL dedup; keyword gate. 72 s → 27 s.
- **LinkedIn** (`scrapers/linkedin.py`): `networkidle` → `domcontentloaded` + card
  selector wait (LinkedIn long-polls; old wait timed out the whole run); per-query
  isolation; title-level mode-exclude filter. **0 → 10 telecom leads.**
- **Indeed** (`scrapers/indeed.py`): sponsored `pagead/clk` hrefs → canonical
  `viewjob?jk=` URLs; Cloudflare-challenge descriptions rejected; card-level keyword
  gate (query terms must appear in title/company/location/salary).
- **Upwork delisted**: removed from `routers/leads.py` SCRAPERS, `scheduler.py`,
  `GetLeads.jsx` platform list, and all 7 preset platform strings in
  `SearchPresets.jsx`; file kept with a deprecation header.

Re-test (live, same settings): LinkedIn 10/10 unique · Reddit 72→2 noise (strict) ·
Mastodon 82 unique, 0 dupes · Craigslist 11 unique, all links resolving ·
Lionbridge honest 0 (Games board, telecom preset) · Indeed honest 0 (dry niche query,
gate proven working) · HN/defaults paths unchanged. All files `py_compile` clean;
scratch harnesses removed from `backend/`.

**Follow-up crash fix (Upwork delist fallout):** saved `search_platforms` values still
containing `Upwork` made `/leads/scrape` return `results: []`, so `res.data.results[0]`
was `undefined` and the results `reduce()` crashed GetLeads (`leads_found` of
undefined). Fixed on both sides: backend emits an explicit
`Unknown or disabled platform` entry per unknown name (so `results[0]` always exists);
frontend filters `selected` against known `PLATFORMS`, guards the push (`throw` →
error entry) and null-safe reduce (`r?.leads_found || 0`).

---

## 14. Internship Scout overhaul (13 Oct 2026)

Goal: real internships (FR + EN), not senior jobs mentioning "interns".
- **Vocabulary** (`scrapers/modes.py`): +stage, offre de stage(s), stagiaire, stage
  PFE/PFA, projet de fin d'études/année, stage ouvrier/technique, alternance,
  apprenti, trainee/traineeship, co-op, externship, working student, PFE, PFA.
  Excludes +cdi, confirmé/expérimenté, 5 ans, ans d'expérience.
- **Strict matching** (`scrapers/base.py`): precise singles (intern/stage/stagiaire/
  fresher/apprentice/alternance/trainee) and ALL-CAPS acronyms (PFE/PFA) survive;
  generic singles (hiring/remote/salary) and bare "looking for"/"need help" dropped.
  Shared `_term_in` helper (phrases = substrings, singles = tokens) now used by
  Reddit + Mastodon.
- **LinkedIn** (`scrapers/linkedin.py`): `f_JT=I` job-type filter (true internships
  only) + 30-day window (`r2592000`) in scout mode + 600 s hard deadline for the
  worker thread (a hung runaway once OOMed the Playwright driver). Live: **10 true
  internships / 87 s** (ALTEN, PwC Cybersécurité, IDEMIA Cyberdéfense, Inetum PFE…).
- **LinkedIn POSTS: verified unreachable** without login — direct content search is
  login-walled, DuckDuckGo bot-walls headless, Bing indexes zero LinkedIn posts.
  No fake source shipped; the jobs board with `f_JT=I` is the working equivalent.
- **Indeed** (`scrapers/indeed.py`): `jt=internship` param in scout mode (0 results
  for Morocco telecom — genuinely dry, gate proven working).
- **Mastodon**: FR hashtags (stage/stages/pfe/alternance/offredestage/stagepfe);
  preset-terms-only keywords on custom path (hashtags already carry mode signal);
  content-hash dedup kills cross-timeline boosts. Live: **113 posts, 73% strict
  internship relevance** (was 0%).
- **Frontend presets**: internship presets gained FR terms (stage telecom, offre de
  stage, stage PFE/PFA, stagiaire…).
- Reddit/HN strict paths pick the new vocabulary up automatically (0 results for
  niche FR telecom in current windows — honest zeros).
