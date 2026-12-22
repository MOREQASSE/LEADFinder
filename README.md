<p align="center">
  <br/>
  <img src="assets/images/Logo.webp" alt="LEADFinder" width="120" />
  <br/>
  <br/>
  <strong style="font-size: 3.5em; font-family: 'Impact', 'Arial Black', sans-serif; letter-spacing: 0.02em;">
    <span style="color: #FF6B35;">LEAD</span>Finder
  </strong>
  <br/>
  <span style="font-size: 1em; font-weight: 700; color: #555; letter-spacing: 0.15em; text-transform: uppercase;">
    By <a href="https://moreqasse.github.io/MyCV/" style="color: #2563eb;">MoReqasse</a>
  </span>
  <br/>
  <br/>
  <span style="font-size: 1.1em; font-weight: 600; color: #333;">
    AI-powered lead discovery engine — scrapes, ranks, hunts contacts, and drafts replies across<br/>
    <strong style="color: #FF6B35;">15+ platforms</strong> (including Morocco's major job boards) so you never miss a client.
  </span>
  <br/>
  <br/>

  <!-- Tech badges -->
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=fff" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=fff" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=111" alt="React" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=fff" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=fff" alt="SQLite" />
  <img src="https://img.shields.io/badge/OpenRouter-FF6B35?style=for-the-badge&logo=openai&logoColor=fff" alt="OpenRouter AI" />
</p>

<br/>

---

> **LEADFinder** is a full-stack localhost application that turns the chaos of
> 15+ platforms into one clean, brutalist dashboard. It scrapes Moroccan job boards
> (Joblia, Stagiaires, Rekrute, ANAPEC), global boards (Indeed, LinkedIn, RemoteOK,
> Remotive, WeWork Remotely), and community feeds (Reddit, Mastodon, Hacker News,
> Craigslist, Lionbridge, Google Alerts) — plus Google Maps business scraping —
> then uses a strict keyword gate to keep only real, preset-relevant leads, ranks
> them, hunts down decision-maker contacts (OSINT), and drafts personalized
> replies, CVs, and cover letters from your uploaded resume. A built-in
> **Bulk Email** sender can then mail hundreds of contacts with personalized,
> designed templates and attachments.
>
> *Zero monthly cost. Runs on your machine. No junk leads — every result passes the same strict domain gate.*

<br/>

---

<br/>

<p align="center">
  <a href="#rocket-quick-start">
    <kbd>
      <img src="assets/images/screenshots/get-leads.png" alt="LEADFinder Get Leads — 15 platform cards with logos, active preset/mode/keywords header, live summary" width="90%" style="max-width: 820px;" />
    </kbd>
  </a>
  <br/>
  <em style="font-size: 0.85em; font-weight: 700; color: #777; text-transform: uppercase;">/// live pipeline — jobs streaming in from 15+ platforms, ranked by AI ///</em>
</p>

<br/>

---

<br/>

## :rocket: Quick Start

### Option A — One-click executable (Windows, recommended)

Download **`LEADFinder.exe`** from the [Releases](../../releases) page and double-click it.

- **First run:** automatically installs Python 3.12 + Node.js LTS if missing, creates an isolated `.venv`, installs `requirements.txt` (pinned versions), frontend `node_modules`, and the Playwright browser engine. Shows progress in its console window.
- **Every later run:** detects everything already installed (hash markers) and **skips straight to launch** — no reinstalls. Your browser opens automatically when the app is ready.
- **Closing:** close the console window, click **`LEADFinder-Stop.exe`**, or use the **Quit app** button at the bottom of the sidebar. All paths terminate the entire process tree (backend, frontend, scheduler, browsers) via a Windows Job Object — **no orphan processes, no memory left behind**.

> Keep `LEADFinder.exe` in the project folder (next to `backend/` and `frontend/`). Optional settings for the launcher are automatic; manual terminal use below still works exactly as before.

### Option B — Terminal (any OS)

```powershell
# 1. Install Python 3.10+ (Windows: tick "Add Python to PATH") and Node.js 18+
python --version
node --version

# 2. Install backend dependencies (versions are pinned — fresh installs are reproducible)
pip install -r requirements.txt

# 3. Install Playwright browser binaries (required for LinkedIn, Indeed, Joblia, Maps scrapers)
playwright install chromium

# 4. Install frontend dependencies
cd frontend && npm install && cd ..

# 5. Launch both servers (supervisor auto-restarts the backend if it ever crashes)
python run.py
```

Then open **[http://localhost:5173](http://localhost:5173)** — the backend API docs
live at **[http://localhost:8000/docs](http://localhost:8000/docs)**.

> [!TIP]
> **First run?** Create an account, upload your resume (AI auto-parses it),
> then head to **Settings → Presets** to pick a search configuration.
> Full workflow in the [Launch Guide](#checkered_flag-first-launch).

### Building the executables from source

```powershell
pip install pyinstaller
python -m PyInstaller --onefile --console --name LEADFinder --icon assets\leadfinder.ico --distpath . --workpath build\pyi-launcher launcher.py
python -m PyInstaller --onefile --console --name LEADFinder-Stop --icon assets\leadfinder.ico --distpath . --workpath build\pyi-stopper stopper.py
```

The compiled exes are intentionally **not committed to git** (binaries bloat history) — publish them as assets on a [GitHub Release](../../releases) instead. The source (`launcher.py`, `stopper.py`) is in the repo root.

<br/>

---

<br/>

## :wrench: Tech Stack

<p align="center">
  <!-- Language badges -->
  <a href="#">
    <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=fff" alt="Python" />
    <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=111" alt="JavaScript" />
    <img src="https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=fff" alt="HTML5" />
    <img src="https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=fff" alt="CSS3" />
  </a>
</p>

| Layer | Technologies |
|-------|-------------|
| **Backend** | ![](https://img.shields.io/badge/FastAPI-009688?flat-square&logo=fastapi&logoColor=fff) ![](https://img.shields.io/badge/SQLAlchemy-D71F00?flat-square&logo=sqlalchemy&logoColor=fff) ![](https://img.shields.io/badge/SQLite-003B57?flat-square&logo=sqlite&logoColor=fff) ![](https://img.shields.io/badge/Authlib-000?flat-square&logo=auth0&logoColor=fff) |
| **AI / LLM** | ![](https://img.shields.io/badge/OpenRouter-FF6B35?flat-square&logo=openai&logoColor=fff) ![](https://img.shields.io/badge/Mistral-7A3E9D?flat-square&logo=cloudflare&logoColor=fff) ![](https://img.shields.io/badge/Llama-0467DF?flat-square&logo=meta&logoColor=fff) ![](https://img.shields.io/badge/Gemma-4285F4?flat-square&logo=google&logoColor=fff) |
| **Frontend** | ![](https://img.shields.io/badge/React-61DAFB?flat-square&logo=react&logoColor=111) ![](https://img.shields.io/badge/Vite-646CFF?flat-square&logo=vite&logoColor=fff) ![](https://img.shields.io/badge/Tailwind_CSS-06B6D4?flat-square&logo=tailwindcss&logoColor=fff) ![](https://img.shields.io/badge/Recharts-22B5BF?flat-square&logo=recharts&logoColor=fff) |
| **Scraping** | ![](https://img.shields.io/badge/Playwright-2EAD33?flat-square&logo=playwright&logoColor=fff) ![](https://img.shields.io/badge/PRAW-FF4500?flat-square&logo=reddit&logoColor=fff) ![](https://img.shields.io/badge/feedparser-4B8BBE?flat-square&logo=rss&logoColor=fff) ![](https://img.shields.io/badge/Beautiful_Soup-4B8BBE?flat-square&logo=python&logoColor=fff) ![](https://img.shields.io/badge/Mastodon.py-6364FF?flat-square&logo=mastodon&logoColor=fff) |
| **Infra** | ![](https://img.shields.io/badge/Uvicorn-1C1E24?flat-square&logo=gunicorn&logoColor=fff) ![](https://img.shields.io/badge/APScheduler-000?flat-square&logo=clockify&logoColor=fff) ![](https://img.shields.io/badge/httpx-000?flat-square&logo=python&logoColor=fff) |

<br/>

---

<br/>

## :open_file_folder: Structure

```
LEADFinder/
├── backend/                    # FastAPI application
│   ├── ai/                     # AI clients, resume/cover-letter generator, provider fallback chain
│   ├── osint/                  # Contact hunter: identity resolution, board-domain denylist,
│   │                           #   website scraper, email patterns + SMTP verification, company cache
│   ├── routers/                # API endpoints
│   │   ├── auth.py             # Login / register / OAuth
│   │   ├── leads.py            # CRUD, ranking, scrape trigger, age-based bulk delete + undo
│   │   ├── replies.py          # Drafts + send + retry
│   │   ├── automation.py       # OSINT extract, LinkedIn DM finder, auto-apply, documents, /api/system/quit
│   │   ├── bulk_email.py       # Bulk campaigns: variables, fallbacks, attachments, send/resume engine
│   │   ├── dashboard.py        # Stats, notifications, insights
│   │   ├── settings.py         # Settings, Gmail/connection config, rate limits
│   │   ├── ai_config.py        # Model providers + AI keyword builder
│   │   ├── experience.py       # Work experience CRUD
│   │   └── portfolio.py        # Portfolio project CRUD
│   ├── scrapers/               # Source-specific scrapers (see platform table below)
│   │   ├── base.py             # Shared strict domain gate, modes, JobPosting helpers
│   │   ├── runner.py           # Subprocess isolation + Job Object kill-on-close
│   │   ├── platform_worker.py  # One-platform worker process
│   │   └── …                   # joblia, stagiaires, rekrute, anapec, indeed, linkedin,
│   │                           # remoteok, remotive, weworkremotely, reddit, mastodon,
│   │                           # hackernews, craigslist, lionbridge, google_alerts, google_maps
│   ├── utils/                  # Ranking, currency, contact extractor, email sender
│   ├── scheduler.py            # APScheduler jobs (runs in isolated worker process)
│   ├── scrape_worker.py        # Scheduler process entry point
│   ├── main.py                 # FastAPI entry point (+ /health, /api/system/quit)
│   ├── database.py             # SQLAlchemy config + migrations
│   └── models.py               # DB schemas (leads, campaigns, company profiles, backups…)
│
├── frontend/                   # React application
│   ├── src/
│   │   ├── components/         # Dashboard, Leads, GetLeads, ScrapeMaps, BulkEmail,
│   │   │                       # Layout (Sidebar incl. Quit app), Settings, Tools, Profile, Auth
│   │   ├── data/               # Bulk email design presets (Basic + Larper tiers)
│   │   ├── hooks/              # useAuth, useSettings, useLeads
│   │   └── services/
│   │       └── api.js          # Axios instance
│   ├── public/platforms/       # Platform logos for Get Leads cards
│   ├── package.json
│   └── vite.config.js
│
├── assets/
│   ├── images/                 # Logo, screenshots
│   └── leadfinder.ico          # Executable icon
├── launcher.py                 # → LEADFinder.exe (one-click bootstrap + launch)
├── stopper.py                  # → LEADFinder-Stop.exe (clean shutdown)
├── requirements.txt            # Pinned Python dependencies
└── run.py                      # Supervisor launcher (backend auto-restart, quit sentinel)
```

<br/>

---

<br/>

## :dart: Features

<dl>
  <dt><strong>Multi-Platform Scraping (15 sources + Google Maps)</strong></dt>
  <dd>Every scraper runs in a <strong>fresh subprocess with a hard timeout</strong> — a crash, hang, or DNS storm in one platform can never kill the app. Each platform is purpose-built around how that board actually works:</dd>
</dl>

| Platform | Method | Notes |
|----------|--------|-------|
| **Joblia** (MA) | Playwright browser-check → WP REST API + JobPosting JSON-LD | Moroccan jobs & internships |
| **Stagiaires** (MA) | Sitemap inventory → slug pre-filter → JSON-LD detail verification | Moroccan internships & first jobs |
| **Rekrute** (MA) | Server-rendered listings + lenient JSON-LD parsing | Moroccan jobs & internships |
| **ANAPEC** (MA) | `anapec.ma` listings → sigec detail pages | Public employment offers |
| **Indeed** (MA) | Playwright stealth, canonical job URLs, salary parsing | May need `indeed_proxy` or a persistent profile on flagged networks |
| **LinkedIn** | Partitioned sweep: rotating keyword slices × locations, pagination, JS card extraction, seen-job cache | Guest search; deep-scan ranked by domain proof |
| **RemoteOK / Remotive / WeWork Remotely** | Public APIs/feeds | Location-eligibility allowlist (Worldwide/EMEA/Europe/Africa/Morocco) **before** the keyword gate |
| **Reddit / Craigslist / Mastodon / Hacker News** | APIs & RSS/feeds | Feed search, capped & gated |
| **Lionbridge / Google Alerts** | RSS/feeds | Gated like every source |
| **Google Maps** | Playwright (Scrape Maps page) | Local business lead generation by city + business type |

> **One gate for every platform.** All scrapers share `passes_domain_gate`: accent-folded phrase matching plus a domain-token path (strong tokens in title + body, core-token families repeated across the preset, weak/generic heads like “developer”, “mobile”, “stage” never count as proof alone). Boards’ own chrome (headers/footers, sitewide phones/emails) never becomes a lead. If a platform is blocked or empty, it returns a clean 0 — **never junk filler to inflate numbers**.

<dl>
  <dt><strong>Search Presets &amp; Modes</strong></dt>
  <dd><strong>7 built-in presets</strong> (Website Development · Network &amp; Telecom Jobs/Internships · Cybersecurity Jobs/Internships · High-Ticket Tech Agency · Broad Freelance), each with <strong>100 domain-specific keywords</strong> in a 45% one-word / 35% two-word / 20% three+-word formula, in English + French + a touch of Arabic — no generic filler words. Three modes (<strong>Job Hunter</strong>, <strong>Internship Scout</strong>, <strong>Clients Excavator</strong>) reshape terms/excludes per intent. An <strong>AI keyword builder wizard</strong> (branching questions → validated term list) generates custom presets, with chip editing, two-step apply + undo, fork/edit/delete with undo, and corrupt-list recovery.</dd>

  <dt><strong>OSINT Contact Hunter (identity-first)</strong></dt>
  <dd>Finds the <em>company’s</em> real contact — never the job board’s. The company domain is resolved and <strong>verified</strong> (homepage must load showing the company name and be able to receive mail); board domains (`stagiaires.ma`, `joblia.ma`, `indeed.*`, …) are denylisted at every layer, except recruiter addresses printed inside the job description itself (kept as flagged relays). Results are scored by source tier (job-description body &gt; official contact page &gt; official site &gt; directories &gt; patterns), email patterns run only on the verified domain with catch-all probing, phones must carry real evidence (label/`tel:`/`wa.me`), and findings are <strong>cached per company</strong> — hunt once, reuse across every lead. No verifiable contact → honest “unavailable”, never a guess. Previously poisoned board contacts are auto-purged and re-hunted.</dd>

  <dt><strong>AI Ranking, Drafts, CVs &amp; Cover Letters</strong></dt>
  <dd>Leads are auto-ranked <em>Hot / Warm / Cold</em> (budgets converted to MAD). Upload your resume once — AI parses skills, experience, pricing, and tone, then generates platform-aware outreach drafts, <strong>CVs and cover letters in English, Français, or العربية</strong> (remembered per user). A server-side <strong>skill whitelist</strong> prevents invented skills on generated CVs. Provider chain: your configured providers first, keyless fallback last.</dd>

  <dt><strong>Bulk Email Sender</strong></dt>
  <dd>A dedicated page (<code>/bulk-email</code>) for high-volume outreach, ready once Gmail is connected in Settings:</dd>
</dl>

- **Recipients:** grouped selector (newest source first) with per-row/per-group select, invalid & duplicate badges; CSV import with column auto-mapping and coverage report.
- **Personalization:** `{{variables}}` from lead fields + your own custom variables (saved for reuse), a floating `+` inserter, and **per-variable fallbacks** — null-like values (`n/a`, `-`, empty…) are automatically replaced with your chosen fallback text.
- **Compose modes:** plain text, designed templates, or custom HTML — with a **live-editing HTML preview** (token-protected chips, formatting toolbar, two-way sync with the code editor, zero reloads).
- **Design presets:** 11 “Basic” clean templates + 6 “Larper” portfolio-spectacle designs (signal rings, ASCII topology, packet journeys…), fully editable colors/spacing/text, plus your own saved HTML presets and an AI writer button.
- **Attachments:** up to 10 files (8 MB each / 20 MB total) attached to test and campaign sends.
- **Sending:** required test send (or explicit skip), review screen, live progress with stop/resume, full send history. Campaigns persist recipients + attachments so an interrupted run resumes where it stopped. Rate limits: **100/hour, 1000/day** (configurable).

<dl>
  <dt><strong>Leads Workspace</strong></dt>
  <dd>List / Kanban (New → Drafted → Replied → Archived) / Split views, filters, AI <strong>Reclassify</strong>, and <strong>age-based bulk delete</strong> next to it — delete everything before today / this week / this month / everything, bypassing pagination, with live counts, two-step confirm, and a <strong>5-second undo</strong> (server-side backup batches, 24h retention).</dd>

  <dt><strong>LinkedIn Outreach</strong></dt>
  <dd>Find hiring managers, draft connection notes in your voice, and send DMs/connect requests from a warmed browser profile. One-click auto-apply assistant for LinkedIn Easy Apply postings.</dd>

  <dt><strong>18 Built-in Tools</strong></dt>
  <dd>ATS Resume Checker, Invoice Generator (branded PDF), Word Counter, QR Code Generator, JSON Formatter, Hash Generator, Password Generator, Email Validator, Spam Checker, Base64, URL Encoder, Case Converter, Color Converter, Unit Converter, Whitespace Cleaner, Dice Roller, Wheel Spinner, Typing Speed Test.</dd>

  <dt><strong>Stability Engineering</strong></dt>
  <dd>Scrapers isolated in subprocesses with timeouts and process-tree kills; browsers closed in `finally` blocks and reaped by a Windows Job Object; the `run.py` supervisor drains logs to <code>logs/backend.log</code> and auto-restarts a dead backend with backoff; DNS-failure circuit breakers abort a platform cleanly instead of hammering it; scheduler runs in its own monitored worker process. Closing the app (console, Stop exe, or <strong>Quit app</strong>) leaves <strong>zero orphan processes</strong>.</dd>

  <dt><strong>Configurable Everything</strong></dt>
  <dd>Budget ranges, rate limits, keyword boosts/blacklists, AI models, search presets, platform cards on Get Leads — all editable from the Settings panel. Settings are global; profile accounts remain per-user.</dd>

  <dt><strong>Multi-User Ready</strong></dt>
  <dd>Email/password or OAuth (Google/GitHub) auth. Local SQLite — no cloud costs.</dd>
</dl>

<br/>

---

<br/>

## :checkered_flag: First Launch

1. Open [localhost:5173](http://localhost:5173) and **create an account**
2. Go to **Profile** and upload your resume — AI parses it instantly (add experience/portfolio projects too)
3. Go to **Settings → Presets** and pick a built-in preset — or build your own with the **AI Keyword Builder**
4. Configure **Connections** (Gmail for drafting/bulk email, Reddit/Mastodon tokens, AI provider keys)
5. Set budget & rate limits to match your workflow (email defaults: 100/hour, 1000/day)
6. Open **Get Leads**, pick platforms, and scrape — the dashboard populates as gated, ranked leads stream in
7. Open any lead to run the **OSINT contact hunter**, generate a CV/cover letter (EN/FR/AR), and draft outreach — or gather recipients and send at scale from **Bulk Email**

<br/>

---

<br/>

## :camera: Screenshots

*Captured live from the current build — real data, no mockups (screenshots live in `assets/images/screenshots/`).*

### :zap: Dashboard — pipeline at a glance

<p align="center">
  <kbd><img src="assets/images/screenshots/dashboard.png" alt="LEADFinder Dashboard" width="820" /></kbd>
  <br/>
  <em>Hot/warm pipeline cards, conversion funnel (captured → contact found → outreach → reply → applied), weekly comparison, and per-platform ROI — plus the Quit app button at the bottom of the sidebar.</em>
</p>

| :mag: Get Leads — platform cards | :inbox_tray: Leads workspace |
|----------------------------------|------------------------------|
| <kbd><img src="assets/images/screenshots/get-leads.png" alt="Get Leads platform selection" width="400" /></kbd> | <kbd><img src="assets/images/screenshots/leads.png" alt="Leads list, kanban and split views" width="400" /></kbd> |
| *15 platform cards with logos (Reddit → ANAPEC), active preset/mode/keywords header, live summary — sequential scraping that respects rate limits* | *List / Kanban / Split views, AI Reclassify, and age-based bulk delete with 5-second undo* |

| :paper_plane: Bulk Email | :gear: Settings & Presets |
|--------------------------|---------------------------|
| <kbd><img src="assets/images/screenshots/bulk-email.png" alt="Bulk Email composer" width="400" /></kbd> | <kbd><img src="assets/images/screenshots/settings.png" alt="Settings and search presets" width="400" /></kbd> |
| *Gmail-connected sending budget (100/hr · 1000/day), CSV/paste/import recipients, saved variable fallbacks, EN/FRA/AR writing mode* | *Search presets (7 built-ins × 100 keywords), AI keyword builder, modes, connections, budgets & rate limits* |

| :hammer: 18 Built-in Tools | :bust_in_silhouette: Profile & Resume |
|----------------------------|----------------------------------------|
| <kbd><img src="assets/images/screenshots/tools.png" alt="Tools grid" width="400" /></kbd> | <kbd><img src="assets/images/screenshots/profile.png" alt="Profile and resume" width="400" /></kbd> |
| *ATS checker, invoice generator, QR, JSON, hash, password, spam checker & more* | *Resume parsing, experience & portfolio — the single source for every AI draft, CV, and cover letter* |

| :page_facing_up: ATS Resume Checker | :receipt: Invoice Generator |
|-------------------------------------|-----------------------------|
| <kbd><img src="assets/images/ATS.png" alt="ATS Resume Checker" width="400" /></kbd> | <kbd><img src="assets/images/Invoice.png" alt="Invoice Generator" width="400" /></kbd> |
| *Paste any job description — Our Algorithm scores your resume and highlights skill gaps* | *Create branded PDF invoices with one click, ready to send* |

<p align="center">
  <kbd><img src="assets/images/screenshots/login.png" alt="LEADFinder sign-in" width="640" /></kbd>
  <br/>
  <em>Sign in / register — email+password or OAuth.</em>
</p>

<br/>

---

<br/>

<p align="center">
  <span style="font-size: 0.85em; font-weight: 700; color: #999; text-transform: uppercase; letter-spacing: 0.1em;">
    Built with <span style="color: #FF6B35;">&#9632;</span> by
    <a href="https://moreqasse.github.io/MyCV/" style="color: #2563eb; font-weight: 900; text-decoration: none;">MoReqasse</a>
  </span>
  <br/>
  <span style="font-size: 0.75em; color: #bbb;">
    LEADFinder &mdash; 2026 &mdash; Local-first &mdash; AI-native
  </span>
</p>
