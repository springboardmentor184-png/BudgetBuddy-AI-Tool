# BudgetBuddy — Milestone 2 finance workflows

BudgetBuddy is a student finance application built with Django REST Framework, JWT authentication, and React. It supports account/profile management, income and expense tracking, budgets with threshold alerts, savings goals and contributions, notifications, financial analytics, on-demand PDF downloads, and a signed-in dashboard.

## Milestone 1 scope and roles
- A registered student manages their own profile, income, expenses, budgets, savings goals, notifications, analytics, and reports.
- Django staff users are administrators who can manage the application through Django Admin; regular users are not granted staff access.
- Milestone 1 established authentication and the database schema. Milestone 2 adds owner-scoped finance workflows and a transaction dashboard.

## Backend structure
- `config/settings/base.py` contains shared settings; `development.py` uses SQLite for local development; `test.py` uses in-memory SQLite for tests; `production.py` requires PostgreSQL and explicit production hosts/origins.
- `apps/` contains separate authentication, profile, income, expense, budget, savings-goal, notification, and analytics modules.
- `common/` contains reusable timestamps, owner/admin permissions, and API pagination.
- `users/migrations/` is retained as a migration-compatibility archive. The modular apps map to the existing database tables, so applying migrations preserves current data rather than recreating tables.
- The project keeps Django's built-in user model to preserve existing accounts and migration history. Regular registered users are students; Django's `is_staff` and groups provide the administrator capability.

## Database design
All finance and account-related records are linked to Django's user model. Deleting a user deletes their related records.
- `Profile`: one-to-one account profile, preferred three-letter currency code (defaults to INR), optional allowance, and JSON preferences.
- `Income`: source, positive amount, date received, and optional notes.
- `Expense`: category, positive amount, date spent, and optional description.
- `Budget`: name, positive planned amount, and inclusive start/end dates.
- `SavingsGoal`: name, target and current amounts, and optional target date.
- `Notification`: title, message, read state, and creation time.

The schema is implemented as Django models and checked-in migrations. Local development uses SQLite, production uses PostgreSQL, and tests use in-memory SQLite without requiring PostgreSQL database-creation privileges. All environments use the same migrations.
The legacy reports table remains in the migration history for compatibility, but is no longer exposed or written to; PDF reports are generated on demand and downloaded directly.

## Included workflows
- Django REST API with public registration, JWT login/refresh, authenticated profile endpoint, and health check.
- Profile creation during account registration.
- React + Vite registration/login flow and signed-in finance dashboard with analytics visualizations.
- Expired access tokens are refreshed automatically while the refresh token remains valid; otherwise the app returns to login.
- Authenticated profile update, expense and income CRUD, budget CRUD and utilization summaries.
- Savings-goal CRUD, validated contributions, progress tracking, and completion notifications.
- Owner-scoped notifications with read/unread management and deduplicated 80%/100% budget alerts.
- Email alerts to the account email for newly recorded income and expenses, budget usage reaching 100%, and completed savings goals.
- Date-range analytics for totals, savings rate, monthly income/expense trends, and category breakdowns.
- On-demand financial report PDFs generated for the requested date range and downloaded to the user's device; PDFs are not saved on the server.
- Configurable CORS and separate development/production database settings.

## Windows local setup

Run these commands from the workspace folder `D:\budgetbuddy2`. The project is in
`budgetbuddy_part1`, so include that folder when changing directories.

### Backend (PowerShell)
```powershell
Set-Location .\budgetbuddy_part1\backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe manage.py migrate
$env:DJANGO_SETTINGS_MODULE = "config.settings.test"
.\.venv\Scripts\python.exe manage.py test
$env:DJANGO_SETTINGS_MODULE = "config.settings.development"
.\.venv\Scripts\python.exe manage.py runserver
```
The backend loads values from `.env` at startup. The supplied example is for local development; do not use its development secret in production. Development accepts either `localhost` or `127.0.0.1` as the frontend origin, uses the SQLite database at `backend/db.sqlite3`, and tests use an in-memory SQLite database. Development prints email messages in the backend terminal until SMTP is configured in `backend/.env`; `EMAIL_HOST` selects direct SMTP, or `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` select SendGrid's SMTP relay automatically. Production requires PostgreSQL and SMTP credentials. The API health check is `http://127.0.0.1:8000/api/health/`.

### Frontend (new PowerShell terminal)
```powershell
Set-Location .\budgetbuddy_part1\frontend
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```
Open the Vite URL printed in the terminal (usually `http://localhost:5173`).

## API endpoints
- `GET /api/health/` — public health check
- `POST /api/auth/register/` — create account; JSON: `username`, `email`, `password`, `password_confirm`
- `POST /api/auth/token/` — JWT login; JSON: `username`, `password`
- `POST /api/auth/token/refresh/` — refresh access token
- `GET /api/auth/me/` — authenticated account; send `Authorization: Bearer <access-token>`.
- `GET/PATCH /api/profiles/me/` — current user profile and financial preferences.
- `/api/expenses/` — authenticated expense list and CRUD (category, amount, date, description).
- `/api/incomes/` — authenticated income list and CRUD (source, amount, received date, notes).
- `/api/budgets/` — authenticated budget list and CRUD, including period spending and utilization.
- `/api/goals/` — authenticated savings goal CRUD; `POST /api/goals/{id}/contribute/` accepts a positive `amount`.
- `/api/notifications/` — authenticated notification list, mark-read actions, and deletion.
- `GET /api/dashboard/summary/` — current-month income, expenses, net, category totals, and active budget count.
- `GET /api/analytics/overview/` — date-range summary, savings rate, monthly trends, and category breakdown.
- `GET /api/analytics/categories/` and `/api/analytics/trends/` — focused category and monthly data.
- `GET /api/analytics/report.pdf` — download a PDF financial report; accepts optional `start_date` and `end_date` query parameters in `YYYY-MM-DD` format. If omitted, includes the current and previous five calendar months. The report is generated per request and is not persisted.

Finance records are private to the authenticated owner. Expense, income and budget endpoints support create, list, retrieve, update, and delete; profiles are retrieved and updated through the current-user endpoint.

## Deployment notes
The repository includes a Render Blueprint in `render.yaml` for the Django API and PostgreSQL database, and `frontend/vercel.json` for Vercel single-page routing. Render and Vercel provide managed TLS certificates; production Django settings enforce HTTPS, secure cookies, HSTS, and PostgreSQL SSL.

To deploy:
1. Connect the repository to Render and deploy the Blueprint. The Blueprint generates `DJANGO_SECRET_KEY` and wires `DATABASE_URL`; confirm the Render backend hostname matches `DJANGO_ALLOWED_HOSTS`.
2. Set the Render `CORS_ALLOWED_ORIGINS` value to the exact Vercel production origin, including `https://` and without a trailing slash.
3. Configure SMTP using either `EMAIL_HOST`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, and `DEFAULT_FROM_EMAIL`, or SendGrid's `SENDGRID_API_KEY` and verified `SENDGRID_FROM_EMAIL`. Keep credentials in Render's environment settings, not in source control. The Blueprint uses port `587` with TLS by default for SMTP.
4. Import `frontend` as the Vercel project root, set `VITE_API_BASE_URL` to `https://<render-backend-host>/api`, and deploy. Vite embeds this value at build time, so redeploy after changing it.
5. Confirm the Render health endpoint at `/api/health/`, then register a fresh test account and complete the trail run described below.

The deployment provider accounts, repository connection, and production secrets must be supplied by the deployer; this repository cannot create or verify live cloud resources. Do not set production secrets in committed files.

### Local test and trail run
Run `python manage.py test` from `backend` and `npm.cmd run build` from `frontend`. The API tests cover registration, goal contributions, budget-alert thresholds, owner isolation, analytics, and PDF response generation. In Analytics, select an optional date range and click **Download PDF**; the file downloads to the user's device without creating a saved report.

## Security and scope
This is a development starter, not a finished or independently security-audited production application. Never commit real secrets or `.env` files. Before production, review password, CORS, database, SMTP, and HTTPS configuration. Push notifications, forecasting, and scheduled report distribution are outside the current scope.
