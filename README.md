# BudgetBuddy

BudgetBuddy is a Django REST Framework and React application for personal finance tracking. It retains the existing Django apps, JWT authentication, and database migration history.

## Features

- JWT registration, login, refresh, and authenticated endpoints.
- Owner-scoped expense and income CRUD with positive amount validation.
- Expense filters: `date_from`, `date_to`, `category`, `min_amount`, and `max_amount`.
- General or category-specific budgets with utilization and remaining balance.
- Savings goals with completion percentage, remaining amount, and active/completed/overdue status.
- In-app alerts, SendGrid email, and opt-in Firebase Cloud Messaging browser push for budget limits and savings goals.
- Six-month income, expense, savings, category, budget, and savings-goal analytics.
- Date-filtered PDF and Excel financial report exports.
- React dashboard charts and expense, budget, savings-goal, notification, and report screens.

## Local setup

### Backend (PowerShell)

```powershell
Set-Location .\backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py test
.\.venv\Scripts\python.exe manage.py runserver
```

Development uses the PostgreSQL settings in `config.settings.development`; configure `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, and `DB_PORT` in your local `.env` for your existing database. Tests use an isolated in-memory SQLite database. Email prints to the backend console unless SendGrid is configured. The configured database is preserved when applying additive migrations; do not use database-reset commands.

### Frontend (new PowerShell terminal)

```powershell
Set-Location .\frontend
npm.cmd install
Copy-Item .env.example .env
npm.cmd run dev
```

`VITE_API_BASE_URL` defaults to `http://127.0.0.1:8000/api`.

## API endpoints

All endpoints below except health, registration, and token issuance require a JWT access token.

| Endpoint | Methods / purpose |
|---|---|
| `/api/health/` | Public health check |
| `/api/auth/register/` | Register |
| `/api/auth/token/` | Obtain JWT pair |
| `/api/auth/token/refresh/` | Refresh access token |
| `/api/auth/me/` | Current authenticated account |
| `/api/profiles/me/` | Read/update current profile |
| `/api/expenses/` | Expense CRUD and filters |
| `/api/incomes/` | Income CRUD |
| `/api/budgets/` | Budget CRUD |
| `/api/goals/` | Savings-goal CRUD |
| `/api/notifications/` | List owner notifications |
| `/api/notifications/devices/` | Register or unregister the authenticated browser's FCM push token |
| `/api/notifications/{id}/read/` | Mark one notification read |
| `/api/notifications/read-all/` | Mark all current-user notifications read |
| `/api/dashboard/summary/` | Current-month totals and recent transactions |
| `/api/analytics/?months=6` | Analytics, with 1–24 months supported |
| `/api/reports/export/?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD&export_format=pdf` | Download PDF report; choose `xlsx` for Excel |

Financial API results are scoped to the authenticated user. Reports include that user's income and expenses in the selected date range, overlapping budgets, and savings-goal balances.

## Email and browser push notifications

Notifications are stored in the app, emailed through SendGrid, and optionally sent as browser push through Firebase Cloud Messaging (FCM). Configure these values locally; never commit API keys, Firebase service-account files, or `.env` files.

### SendGrid email

1. Create a SendGrid API key and verify a sender address in SendGrid.
2. Set `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` in `backend/.env`; the sender must be verified by SendGrid.
3. Restart the backend. Budget and savings alerts are emailed to the email address on each BudgetBuddy account.

When `SENDGRID_API_KEY` is unset, local development continues to print emails to the backend console.

### Firebase browser push

1. Create a Firebase project, register a Web App, and enable Firebase Cloud Messaging.
2. Put the Firebase Web App values and the Web Push certificate key (VAPID key) in `frontend/.env` using the `VITE_FIREBASE_*` names from `frontend/.env.example`.
3. Create a Firebase service-account JSON key and store it outside the repository. Set `FCM_SERVICE_ACCOUNT_FILE` in `backend/.env` to that file's path.
4. Run migrations, restart both servers, log in, open **Notifications**, and click **Enable browser push**. Browser permission and HTTPS are required; localhost is accepted for local development.

FCM is optional: without a service-account file, in-app notifications and SendGrid email continue working. Email or push delivery failures are logged, and the in-app notification remains saved.

Schedule `py manage.py send_financial_reminders` to run daily in the hosting provider's scheduler so goals nearing their target date trigger reminders without requiring a dashboard visit. The command is safe to repeat and deduplicates notifications.

## Tests

Run the backend tests and checks from `backend`:

```powershell
py manage.py test --settings=config.settings.test
py manage.py check --settings=config.settings.test
py manage.py makemigrations --check --dry-run --settings=config.settings.test
```

Build the frontend from `frontend`:

```powershell
npm.cmd run build
```

The tests use Django's isolated test database. Do not run destructive database operations against development or production databases.

## Production preparation

Production uses `config.settings.production`. Configure the following environment values in the chosen hosting provider; never commit secrets or `.env` files:

- `DJANGO_SETTINGS_MODULE=config.settings.production`
- `DJANGO_SECRET_KEY` (unique, high-entropy secret of at least 50 characters)
- `DJANGO_ALLOWED_HOSTS` (backend hostname, without scheme)
- `CORS_ALLOWED_ORIGINS` (exact frontend origin, including `https://`)
- `DATABASE_URL` (PostgreSQL connection URL)
- `SENDGRID_API_KEY` and `SENDGRID_FROM_EMAIL` if email alerts should be delivered
- `FCM_SERVICE_ACCOUNT_FILE` and the `VITE_FIREBASE_*` frontend build variables if browser push should be delivered
- `VITE_API_BASE_URL=https://<backend-host>/api` in the frontend build environment

The production settings enforce PostgreSQL, HTTPS redirects, secure cookies, HSTS, and explicitly configured hosts/origins. The backend build script installs dependencies, collects static files, and runs migrations. Verify the migration plan against the target database before a production release.

For Render, set the backend root directory to `backend` when deploying this project directory, use `bash build.sh` as the build command, and `gunicorn config.wsgi:application` as the start command. For Vercel, set the frontend root directory to `frontend`, build with `npm run build`, publish `dist`, and configure `VITE_API_BASE_URL`. Configure PostgreSQL and SMTP through the hosting provider's secret environment-variable UI.

This repository has not been deployed. Live Render/Vercel/AWS setup requires selecting the provider, configuring provider accounts/domains/secrets, and explicit deployment approval.
