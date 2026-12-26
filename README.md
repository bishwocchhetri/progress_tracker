# Progress OS (Academic Edition)

*Personal Progress OS — LEARN. BUILD. PRACTISE. IMPROVE.*

A full-stack personal progress workspace for goals, daily study, learning tracks, assessments, projects, achievements, finance (NPR / USD), reviews, analytics and personal development. Every number is calculated from records you save. The app never invents progress or financial data. Sample data is optional, clearly labelled, and removable. Every list you might want to make your own — achievement, habit, milestone and goal categories, assessment types, finance categories, resource types — lets you add a custom option instead of forcing a fixed choice.

> **Academic Edition:** the interface follows a *Scholarly Paper* design concept — warm archival paper, deep ink typography, Oxford navy accents, numbered navigation and hairline rules — designed for clarity, accessibility and presentation in a Master's thesis or portfolio review.

---

## 1. What is included

| Area | What works |
| --- | --- |
| Authentication | Register, login, JWT bearer access token, `/api/auth/me`, per-user data isolation, logout. Passwords are hashed with bcrypt. |
| Dashboard | Today's achievement, study time planned vs actual, weekly achievement rate, monthly savings, study streak, consistency, XP/level (optional), missed targets, today's focus, track study chart, upcoming deadlines, recent achievements, monthly money summary. |
| Daily Planner | Date navigation, ~4h default daily study target, planned/actual minutes, task status (pending/completed/partial/missed), complete/partial/reschedule/miss/reopen actions, missed reasons, evidence, notes, study sessions, track/skill/goal links, change schedule. |
| Weekly / Monthly / Annual Goals | Hierarchical yearly → monthly → weekly goals, parent validation, target/actual values, deadlines, progress, upcoming/overdue/completed/partial/missed/rescheduled views, archive and delete. Incomplete measurable goals are never auto-marked achieved. |
| Missed Targets | Automatic collection of missed goals and tasks plus manual entries. Reasons, time-management flag, corrective action, new deadline, outcome. Failure patterns and suggestions are built from real missed records. |
| Learning Tracker | Your own subjects (nothing predefined), editable/archivable/removable tracks and skills, custom tracks, separate theory mastery ("Can I explain?") and practical mastery ("Can I apply independently?"), topics, resources, revision history, skill detail pages. |
| Assessments | Labs, coding tests, SQL exercises and other editable assessment types, max marks, score, pass mark, percentage, pass/fail, time taken, mistakes, skill/project links. |
| Projects | Projects with technologies, GitHub/docs/evidence links, milestones, project tasks, linked skills, real completion from milestones → tasks → manual fallback, automatic completion correction. |
| Achievements | Automatic verified achievements from real outcomes, manual achievements (unverified until verified), optional gamification with XP only for verified completed activities. |
| Finance (NPR / USD) | Real income/expense transactions, editable categories (add a new one inline while recording a transaction or budget), monthly budgets, financial goals with custom goal types, net savings, savings rate, net worth, education/certification/freelancing metrics, 12-month chart, category breakdown. Switch between Nepalese Rupees (NPR) and US Dollars (USD) in Settings; dashboards, charts and exports follow the chosen currency. Demo amounts scale sensibly for USD workspaces. |
| Reviews & Analytics | Weekly, monthly and annual reviews, date-range analytics, study hours, track comparison, goal completion, assessment average, savings rate, daily/monthly series, CSV export. |
| Personal Development | Reading list, habits with daily check-ins and streaks, personal milestones, module visibility settings. |
| Settings | Study schedule (daily hours and planned study days), module toggles, gamification toggle, demo data load/clear, CSV exports. |
| Exports | CSV export for goals, tasks, sessions, skills, assessments, projects, transactions, achievements, reviews, missed targets, books and habits. |
| UI states | Loading, empty, error and success states; responsive desktop sidebar and mobile drawer; keyboard-friendly modal forms; confirmation dialogs for destructive actions. |

### 1.1 Design concept — Scholarly Paper (Academic Edition)

The Academic Edition replaces decorative motion with a quiet, typographic system suited to academic evaluation and demonstration:

| Principle | Implementation |
| --- | --- |
| **Legibility first** | Warm ivory canvas (`#f6f4ee`), white paper sheets, deep ink text (`#1d252e`), hairline rules; no aurora gradients, glows, striped bars or floating cards. |
| **Typographic hierarchy** | Instrument Serif for display titles and epigraphs, IBM Plex Sans for interface text, IBM Plex Mono with tabular numerals for measured values. |
| **Numbered index** | Sidebar organised as a four-part index (`I. Overview`, `II. Plan`, `III. Study`, `IV. Life & Record`); every route and feature remains accessible. |
| **Evidence-led layout** | Dashboard reads as a daily ledger: a masthead, four primary measures, one ruled row of secondary measures, then focused study, timer and record sections. |
| **Restrained colour** | Oxford navy for primary actions and data, archival green, ochre and burgundy for semantic states; all chart series use the same muted academic palette. |
| **Reduced motion** | Only brief opacity/transition changes remain; `prefers-reduced-motion` is respected. |

### 1.2 Currency and custom entries

Two principles keep the workspace personal rather than prescriptive:

- **NPR and USD only.** A new account uses Nepalese Rupees (`NPR`) by default; switch to US Dollars (`USD`) in **Settings → Currency**. Every finance metric, chart axis, tooltip, transaction form and goal amount follows the selected currency, using `en-IN` digit grouping for NPR and `en-US` for USD. Existing records are shown as entered (no hidden conversion), and demo finance data scales to a realistic USD range when seeded into a USD workspace. Existing `INR` accounts are migrated to `NPR` by migration `c7a2e4f19b30`.
- **Add your own everywhere a list is offered.** Categories for achievements, habits, personal milestones and financial goals accept a custom value from the same select ("＋ Add your own…"). Assessment types, finance categories (including directly from the transaction and budget forms), resource types and learning tracks are user-managed. Only workflow states (priority, task status, goal level, income/expense, book status) stay fixed because calculation rules depend on them.

---

## 2. Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│  Browser                                                            │
│  React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + Recharts + Lucide│
│  JWT stored in localStorage; Fetch client in src/lib/api.ts          │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ /api/*  (JSON, CSV downloads, JWT)
┌───────────────────────────────▼──────────────────────────────────────┐
│  FastAPI backend (Python 3.12)                                      │
│  app/api/          auth, planning, learning, projects, achievements,  │
│                    finance, life, insights                           │
│  app/services/     defaults seeder, calculation/automation rules      │
│  app/models.py     25 SQLAlchemy models (+ project_skills link table)│
│  app/schemas.py    Pydantic request/response models                   │
│  app/core/config.py  environment settings (.env)                     │
│  Alembic           f385db4f416c initial → c7a2e4f19b30 currency        │
└───────────────────────────────┬──────────────────────────────────────┘
                                │ SQLAlchemy 2 + psycopg 3
┌───────────────────────────────▼──────────────────────────────────────┐
│  PostgreSQL 16                                                      │
│  users, learning_tracks, skills, topics, learning_resources,          │
│  revision_records, goals, daily_tasks, study_sessions,                │
│  assessment_types, assessments, projects, project_milestones,         │
│  project_tasks, project_skills, achievements, finance_categories,     │
│  finance_transactions, financial_goals, budgets, habits, habit_logs,  │
│  books, personal_milestones, reviews, missed_targets                  │
└──────────────────────────────────────────────────────────────────────┘
```

### Key calculation rules

- **Goal status**: stored status is `active/completed/archived`; effective status is computed as `completed`, `partially_achieved`, `missed`, `rescheduled`, `active` or `archived`. A measurable goal cannot be stored as completed below its target; overdue incomplete goals show as missed.
- **Daily tasks**: credit is `1` for completed, `actual_minutes / planned_minutes` for partial, `0` for pending/missed. Completed tasks use planned minutes when actual is 0 and create/update a study session automatically. Pending tasks past their date become missed.
- **Projects**: completion comes from milestones when present, otherwise project tasks, otherwise the manual fallback. A project with open milestones cannot stay marked completed.
- **XP**: only verified achievements count. Manual achievements start unverified. Levels are derived from verified XP.
- **Finance**: metrics use real transactions only. Budgets compare against expense transactions for the same month/category. Net worth is income minus expenses across all recorded transactions.
- **Missed targets**: synchronised from missed goals/tasks; manual entries are supported and can be edited or deleted. Only manual entries are deletable.
- **Per-user isolation**: every record is scoped to the authenticated user; cross-user access returns 404.

### Project structure

```text
personal-progress-os/
├── backend/
│   ├── alembic/                  # Alembic environment + migrations
│   ├── app/
│   │   ├── api/                  # auth, planning, learning, projects,
│   │   │                         # achievements, finance, life, insights
│   │   ├── core/config.py        # Pydantic settings from .env
│   │   ├── db/                   # SQLAlchemy base + session
│   │   ├── services/             # defaults.py, calculations.py
│   │   ├── main.py               # FastAPI app, CORS, optional SPA hosting
│   │   ├── models.py             # SQLAlchemy models
│   │   └── schemas.py            # Pydantic schemas
│   ├── scripts/run_local_pg.py   # optional local PostgreSQL via pgserver
│   ├── tests/                    # pytest API/DB tests
│   ├── .env.example
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── Dockerfile
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/           # Layout, UI, charts, forms, goal/review/skill UI
│   │   ├── lib/                  # API client, auth, toast, formatting, hooks, types
│   │   ├── pages/                # all application pages
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── nginx.conf                # production SPA + /api reverse proxy
│   ├── Dockerfile
│   ├── package.json
│   └── vite.config.ts
├── docker-compose.yml            # PostgreSQL + API + frontend
├── Dockerfile                    # optional single-container deployment
├── .env.example                  # Docker Compose env example
└── README.md
```

### Frontend routes

| Route | Page |
| --- | --- |
| `/login` | Sign in / create account |
| `/` | Dashboard |
| `/planner` | Daily Planner |
| `/weekly`, `/monthly`, `/annual` | Goal levels |
| `/missed-targets` | Missed Targets |
| `/learning` | Learning Tracker |
| `/tracks/:trackId` | Individual track page |
| `/assessments` | Assessments |
| `/projects` | Projects |
| `/achievements` | Achievements |
| `/finance` | Finance |
| `/analytics` | Analytics |
| `/reviews` | Reviews |
| `/personal` | Personal Development |
| `/settings` | Settings |

---

## 3. Implementation status

The complete application is implemented, not a partial phase.

- [x] Phase 1 — Data model, migrations, authentication, seeded editable defaults
- [x] Phase 2 — Goal hierarchy, daily planner, study sessions, missed targets
- [x] Phase 3 — Learning tracks, skills, topics, resources, revisions, assessments
- [x] Phase 4 — Projects, milestones, project tasks, achievements, XP
- [x] Phase 5 — Finance (NPR / USD), budgets, financial goals, reviews, personal development
- [x] Phase 6 — Dashboard, analytics, CSV exports, demo data, settings, responsive UI
- [x] Phase 7 — Automated backend tests, documentation, Docker, deployment files

Verification performed for this release:

- Backend tests against PostgreSQL: **15 passed** (auth, defaults, goals/statuses, planner math, learning/assessments, projects/achievements, finance, habits/books/reviews, missed targets, user isolation, demo data/analytics/export/clear, settings/custom track, currency validation and USD demo scaling, custom categories/goal types).
- Frontend TypeScript check: passed.
- Frontend production build (`tsc --noEmit && vite build`): passed.
- Alembic migration check: upgraded a database at `f385db4f416c` to `c7a2e4f19b30`; existing `INR` users became `NPR`, `USD` users were unchanged, and the column default is `NPR`.
- Browser smoke check on the built app: register → load demo data → all 15 main routes plus a track page loaded with no console errors; switching currency NPR ↔ USD relabels Finance and Analytics figures and chart axes; custom transaction category, custom budget category (auto-created finance category), custom achievement category and custom habit category all saved and rendered.
- Not run on the build VM: Docker image build/run (no Docker binary available there). Docker files follow the same commands verified locally.

---

## 4. Local setup (Windows PowerShell)

Prerequisites:

- Python **3.12** (with `py` launcher)
- Node.js **22 LTS** and npm
- PostgreSQL **16** running locally, or the optional `pgserver` path below

### 4.1 Backend

Open **PowerShell** in the extracted project folder:

```powershell
cd personal-progress-os
cd backend
py -3.12 -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Open `backend\.env` and set your PostgreSQL connection string:

```dotenv
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/personal_progress
JWT_SECRET=replace-with-a-long-random-string
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=10080
CORS_ORIGINS=http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173
ENVIRONMENT=development
```

Create the database. Use the `psql.exe` path that matches your PostgreSQL installation:

```powershell
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -c "CREATE DATABASE personal_progress;"
```

If `psql` is already on your PATH, this is enough:

```powershell
psql -U postgres -c "CREATE DATABASE personal_progress;"
```

Run migrations and start the API:

```powershell
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Check that the API is running:

- API root: http://127.0.0.1:8000/api
- Health: http://127.0.0.1:8000/api/health
- Swagger docs: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

### 4.2 Frontend

Open a **second PowerShell window**:

```powershell
cd personal-progress-os\frontend
npm install
npm run dev
```

Open http://localhost:3000. Vite proxies `/api` to `http://127.0.0.1:8000` (see `frontend/vite.config.ts`).

Create an account, then optionally go to **Settings → Demo data → Load demo data** to explore a clearly labelled sample workspace. Clear demo data before entering your own real records.

### 4.3 Optional: local PostgreSQL without a system install

`backend/scripts/run_local_pg.py` starts a PostgreSQL server inside `backend/.pgdata` using the `pgserver` package (already in `requirements-dev.txt`). From `backend` with the virtual environment active:

```powershell
Start-Process python -ArgumentList "scripts\run_local_pg.py" -WindowStyle Hidden
Start-Sleep -Seconds 8
$env:DATABASE_URL = ((Get-Content .pg_uri).Trim() -replace '^postgresql://', 'postgresql+psycopg://')
$env:TEST_DATABASE_URL = ($env:DATABASE_URL -replace '/postgres\?', '/ppo_test?')
```

Then run `alembic upgrade head` or `pytest` in that same PowerShell window. To stop the local server, end the background Python process you started.

### 4.4 Local setup (macOS / Linux)

```bash
cd personal-progress-os/backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements-dev.txt
cp .env.example .env
# Edit .env with your PostgreSQL URL, then:
psql -U postgres -c "CREATE DATABASE personal_progress;"
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

In a second terminal:

```bash
cd personal-progress-os/frontend
npm install
npm run dev
```

---

## 5. Database migrations

Alembic reads `DATABASE_URL` from `backend/.env` (via `app.core.config.Settings`) and overrides `sqlalchemy.url` at runtime. The migration history is:

```text
backend/alembic/versions/f385db4f416c_initial_schema.py     # 25 tables + association table
backend/alembic/versions/c7a2e4f19b30_currency_npr_usd.py   # INR -> NPR, default NPR
```

The second migration updates existing accounts that stored `INR` to `NPR` and sets `NPR` as the database default for new users. It runs automatically on deploy (`alembic upgrade head`).

Run from `backend/` with the virtual environment active:

```powershell
alembic upgrade head
alembic current
alembic history
```

Create a new migration after changing models:

```powershell
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

Rollback the latest migration:

```powershell
alembic downgrade -1
```

> The migration creates all application tables: 25 model tables plus the `project_skills` association table, and Alembic's `alembic_version` table. Registration seeds editable assessment types (8) and finance categories (11) per user. Learning subjects, skills and topics start empty and are created by the user; nothing is hardcoded in the UI.

---

## 6. Tests and checks

### Backend tests

The test suite creates and drops a dedicated `ppo_test` database. Make sure PostgreSQL is running and your user can create databases.

```powershell
cd personal-progress-os\backend
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
$env:TEST_DATABASE_URL = "postgresql+psycopg://postgres:postgres@localhost:5432/ppo_test"
pytest
```

Expected result:

```text
15 passed
```

What the tests cover in `backend/tests/test_api.py`:

1. Health endpoint, API root tagline and Swagger/OpenAPI docs
2. Register, login, `/me`, duplicate email, bad password, logout, protected-route rejection
3. Registration-seeded defaults (8 assessment types, 11 finance categories; no learning subjects)
4. Goal hierarchy validation and all effective statuses
5. Daily task credit, automatic study sessions, rescheduling, auto-missed pending tasks, partial-minutes validation, dashboard math
6. Learning tracks, skill mastery, topics, resources, revisions and assessments
7. Project milestone completion, completion correction and verified achievements/XP
8. Finance metrics, budgets, goals, category validation and duplicate budgets
9. Habits/streaks, books, personal milestones and reviews
10. Missed-target sync, patterns, suggestions and manual entries
11. Cross-user isolation
12. Demo seed, dashboards, analytics, CSV exports and demo clear
13. Settings and custom track/skill workflow
14. Currency preference validation (`NPR`/`USD` only, case-normalized) and USD demo-data scaling
15. Custom finance categories, budget categories and financial goal types

### Frontend checks

```powershell
cd personal-progress-os\frontend
npm run typecheck
npm run build
```

`npm run build` runs `tsc --noEmit` and then Vite's production build into `frontend/dist`.

### Manual smoke flow

1. Open http://localhost:3000/login.
2. Create an account.
3. Open **Settings → Demo data → Load demo data**.
4. Visit Dashboard, Daily Planner, Weekly/Monthly/Annual Goals, Missed Targets, Learning Tracker, both tracks, Assessments, Projects, Achievements, Finance, Analytics, Reviews, Personal Development and Settings.
5. In Daily Planner, add a task, mark it complete, then try partial/reschedule/miss/reopen.
6. In Finance, add income and an expense, then check Overview, Transactions, Budgets and Financial goals.
7. Export CSV files from Settings.
8. Clear demo data from Settings before adding real records.

---

## 7. API overview

Base URL: `http://127.0.0.1:8000/api` (development) or `/api` through the frontend origin in production.

Authentication endpoints:

- `POST /api/auth/register` — JSON `{ "email", "password", "full_name" }`, returns JWT + user
- `POST /api/auth/login` — OAuth2 form fields `username` (email) + `password`
- `GET /api/auth/me` — current user (Bearer token required)
- `POST /api/auth/logout` — logout acknowledgement

Main resource groups (all require `Authorization: Bearer <token>` unless noted):

| Prefix | Examples |
| --- | --- |
| `/api/goals` | Goal CRUD, filters by level/status, parent validation |
| `/api/tasks` | Daily task CRUD, complete/partial/miss/reschedule handling |
| `/api/sessions` | Study session CRUD and filters |
| `/api/missed-targets` | Auto/manual missed items, patterns, suggestions |
| `/api/tracks`, `/api/skills` | Tracks, skills, topics, resources, revisions |
| `/api/assessment-types`, `/api/assessments` | Custom assessment types and results |
| `/api/projects` | Projects, milestones, project tasks, linked skills |
| `/api/achievements` | Verified/manual achievements, summary and XP |
| `/api/finance/*` | categories, transactions, goals, budgets, summary |
| `/api/habits`, `/api/books`, `/api/personal-milestones`, `/api/reviews` | Personal development and reviews |
| `/api/dashboard`, `/api/analytics`, `/api/weekly`, `/api/monthly`, `/api/annual` | Computed dashboards |
| `/api/settings` | Study schedule, module toggles, gamification |
| `/api/export/{entity}` | CSV downloads |
| `/api/demo/seed`, `/api/demo/clear` | Clearly labelled demo workspace |

Open Swagger UI at `/docs` for the full interactive schema (65 paths, 111 operations).

---

## 8. Docker

Docker support is provided in three forms.

### 8.1 Full stack with Docker Compose (PostgreSQL + API + frontend)

```powershell
cd personal-progress-os
Copy-Item .env.example .env
# Edit .env and set JWT_SECRET (and optionally POSTGRES_PASSWORD)
docker compose up --build
```

Then open:

- App: http://localhost:3000
- API docs through the frontend proxy: http://localhost:3000/docs
- API docs directly: http://localhost:8000/docs
- API health: http://localhost:8000/api/health

The backend container runs `alembic upgrade head` automatically before starting Uvicorn.

Stop the stack:

```powershell
docker compose down
```

Stop and delete the database volume:

```powershell
docker compose down -v
```

### 8.2 Single container (FastAPI serves the built React app)

```powershell
cd personal-progress-os
docker build -t personal-progress-os .
docker run --rm -p 8000:8000 -e DATABASE_URL="postgresql+psycopg://postgres:postgres@host.docker.internal:5432/personal_progress" -e JWT_SECRET="replace-with-a-long-random-string" -e CORS_ORIGINS="http://localhost:8000" personal-progress-os
```

Open http://localhost:8000 and http://localhost:8000/docs. On Linux, replace `host.docker.internal` with the host IP or use a managed PostgreSQL URL.

### 8.3 Separate containers

- `backend/Dockerfile` builds the API on `python:3.12-slim`, runs migrations and starts Uvicorn on port 8000.
- `frontend/Dockerfile` builds the React app on Node 22 and serves it with Nginx; `frontend/nginx.conf` proxies `/api/`, `/docs`, `/redoc` and `/openapi.json` to `backend:8000`.

---

## 9. Deployment

### Option A — Docker Compose on a VPS

1. Copy the project to the server.
2. Create `.env` with strong values:

   ```dotenv
   POSTGRES_PASSWORD=a-long-database-password
   JWT_SECRET=a-long-random-jwt-secret
   CORS_ORIGINS=https://your-domain.example
   ENVIRONMENT=production
   ```

3. Run `docker compose up -d --build`.
4. Put a reverse proxy or TLS terminator (Caddy, Nginx, Traefik) in front of port 3000 for HTTPS.
5. Back up the `pgdata` Docker volume regularly.

### Option B — Single container (Render, Railway, Fly.io, any container host)

1. Build from the root `Dockerfile`; it builds the frontend and serves it from FastAPI.
2. Create a managed PostgreSQL database and set:

   - `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE`
   - `JWT_SECRET=<long random secret>`
   - `CORS_ORIGINS=https://your-app-domain.example`
   - `ENVIRONMENT=production`

3. Expose port `8000` (or set the platform's `PORT`; if the platform injects `PORT`, change the start command to use `$PORT`).
4. The container applies Alembic migrations on start.

If your provider gives a `postgres://` or `postgresql://` URL, change the scheme to `postgresql+psycopg://` for psycopg 3.

### Option C — Static frontend + separate API

Frontend (Vercel, Netlify, Cloudflare Pages, Nginx):

```powershell
cd frontend
npm ci
npm run build
```

Set the build/output settings:

- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_URL=https://your-api-host.example/api`

Backend (Render, Railway, Fly.io, VPS):

```powershell
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Set backend environment variables:

```dotenv
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:PORT/DATABASE
JWT_SECRET=<long random secret>
CORS_ORIGINS=https://your-frontend-domain.example
ENVIRONMENT=production
```

### Production checklist

- Use a long random `JWT_SECRET`; never commit `.env`.
- Use HTTPS on both frontend and API.
- Set `CORS_ORIGINS` to your real frontend origin(s), comma-separated, no trailing slash.
- Use managed PostgreSQL backups and run `alembic upgrade head` on each deployment.
- Demo data is off by default per account. Remember that any user who clicks **Load demo data** gets sample records marked "Demo data"; they can clear them in Settings.

---

## 10. Environment reference

### `backend/.env.example`

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql+psycopg://postgres:postgres@localhost:5432/personal_progress` | PostgreSQL connection string with psycopg 3 |
| `JWT_SECRET` | dev placeholder | HMAC signing key for access tokens |
| `JWT_ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` (7 days) | Access token lifetime |
| `CORS_ORIGINS` | localhost origins | Comma-separated allowed browser origins |
| `ENVIRONMENT` | `development` | Environment label shown by `/api/health` |

### Root `.env.example` (Docker Compose)

| Variable | Default | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | `postgres` | Compose database password |
| `JWT_SECRET` | placeholder | Backend token signing key |
| `CORS_ORIGINS` | localhost origins | Allowed browser origins |
| `ENVIRONMENT` | `development` | Environment label |

### Frontend environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | API base URL; change only when the frontend is hosted separately from the API |

---

## 11. Design and behaviour notes

- **No fake data**: empty accounts show empty states and zero metrics until records exist. Demo data is explicit, labelled in the top banner and individually marked "Demo data".
- **Editable defaults**: assessment types and finance categories are database rows created at registration and can be edited or deleted. Learning subjects, skills and topics start empty and are fully user-created.
- **Missed targets are never hidden**: overdue goals and missed tasks appear on the Missed Targets page, in dashboard counts and in analytics. Failure patterns and suggestions are derived from recorded reasons and time-management flags.
- **Gamification is optional**: turning it off hides XP emphasis; verified achievements still record outcomes.
- **CSV export**: use Settings or `/api/export/{entity}`; exports are scoped to the signed-in user.
- **Responsive layout**: desktop sidebar is collapsible; below 1024px it becomes a drawer with an overlay, and page cards/tables reflow for phones.
