# BudgetBuddy: A Full-Stack Personal Budget Planning and Expense Management Platform

BudgetBuddy is a personal finance web app that helps students manage pocket money, track expenses and income, set monthly budgets and savings goals, monitor spending habits, and download financial reports.

**Live demo**

- Frontend: https://budget-buddy-deploy.vercel.app
- Backend API: https://budgetbuddy-backend-gppt.onrender.com

> The backend runs on a free Render plan. After a quiet period the first request can take about a minute while the server wakes up.

## Features

| Module | What it does |
|---|---|
| Authentication and roles | Register and log in with JWT tokens (Simple JWT), with Student, Premium and Admin roles |
| Expense tracking | Add, edit and delete expenses, with categories: Food, Travel, Shopping, Education, Entertainment, Miscellaneous (plus custom categories) |
| Income management | Add and view income records |
| Budget planning | Monthly budgets with progress bars and alerts when spending passes 80% of a budget |
| Savings goals | Create goals, add money to them, and track progress, with milestone alerts |
| Notifications | In-app notification bell with an unread count, plus email notifications |
| Analytics dashboard | Charts and summaries of spending and income |
| Reports and export | Monthly reports as PDF and Excel files |
| Validation and testing | Input validation on the APIs and an automated pytest test suite |

## User roles

Every user has one of three roles. New users start as Student, and an admin changes roles in the Django admin page.

| Role | Access |
|---|---|
| Student | All the budgeting features: expenses, income, budgets, goals, notifications, analytics and reports |
| Premium User | Same access as a Student. The role and a `IsPremiumOrAdmin` permission are in place for premium-only features |
| Admin | Everything a Student can do, plus a Users page that lists all users and their roles (`/api/auth/users/`) |

The top bar shows the logged-in user's role as a badge. The role cannot be set during registration or changed through the API, so users cannot make themselves admins.

## Email notifications

An email is created when a user:

| Action | Email subject |
|---|---|
| Registers | Welcome! |
| Adds an expense | Expense added |
| Adds income | Income added |
| Creates a budget | Budget created |
| Creates a goal | Goal created |
| Adds money to a goal | Money added to goal |
| Spends over 80% of a budget | Budget alert |

If `EMAIL_USER` is not set, emails are printed in the Django console (or in the server logs when deployed). If it is set, they are sent through Gmail.

**Note on the live demo:** Render's free plan blocks outgoing email ports, so real emails are sent only when the project runs locally with Gmail settings. A paid Render plan or an HTTPS email service would be needed for emails on the live site.

## Tech stack

**Backend:** Python, Django, Django REST Framework, Simple JWT, django-cors-headers, python-decouple, ReportLab (PDF), OpenPyXL (Excel), Gunicorn, WhiteNoise, dj-database-url, psycopg2.

**Frontend:** React (Vite), JavaScript, React Router, Axios, Recharts.

**Database:** SQLite for local development, PostgreSQL in production.

**Testing:** pytest and pytest-django.

**Tools and hosting:** VS Code, Git and GitHub, Render (backend and database), Vercel (frontend).

## Architecture

The React frontend sends HTTPS requests to the Django REST API under `/api/`. The API returns JSON and reads and writes data in the database. Login uses JWT tokens that the frontend sends with each request. The frontend and backend are hosted separately and connected through CORS settings.

```
React (Vercel)  --HTTPS / JSON-->  Django REST API (Render)  -->  PostgreSQL (Render)
```

## Project structure

```
BudgetBuddy-AI-Tool/
├── backend/
│   ├── config/          Django settings and URLs
│   ├── accounts/        users, login, registration
│   ├── expenses/        expenses and categories
│   ├── incomes/         income records
│   ├── budgets/         monthly budgets
│   ├── goals/           savings goals
│   ├── notifications/   in-app notifications and emails
│   ├── analytics/       summary data for charts
│   ├── reports/         PDF and Excel reports
│   ├── tests/           automated tests
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    ├── vercel.json
    └── package.json
```

## Run it locally

### 1. Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
```

Create a file named `backend/.env` (use `.env.example` as a guide). For local testing it can contain just:

```
DEBUG=True
SECRET_KEY=any-long-random-text
```

Then run:

```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The API runs at http://127.0.0.1:8000/api/

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

The app runs at http://localhost:5173. It calls `http://127.0.0.1:8000/api` unless `VITE_API_URL` is set.

### 3. Tests

```bash
cd backend
python -m pytest
```

## Environment variables

**Backend (`backend/.env` locally, Render environment settings when deployed)**

| Name | Purpose |
|---|---|
| `SECRET_KEY` | Django secret key |
| `DEBUG` | `True` locally, `False` when deployed |
| `DATABASE_URL` | PostgreSQL address (leave empty locally to use SQLite) |
| `ALLOWED_HOSTS` | Allowed host names, for example `.onrender.com` |
| `CORS_ALLOWED_ORIGINS` | Frontend addresses allowed to call the API |
| `CSRF_TRUSTED_ORIGINS` | Frontend addresses trusted for admin login |
| `EMAIL_USER` | Gmail address (optional, enables real emails) |
| `EMAIL_PASSWORD` | Gmail app password (optional) |
| `EMAIL_PORT` | `587` for Gmail |

**Frontend (Vercel environment settings)**

| Name | Purpose |
|---|---|
| `VITE_API_URL` | Backend API address, for example `https://budgetbuddy-backend-gppt.onrender.com/api` |

Never commit the `.env` file or any password to GitHub.

## Deployment

**Backend on Render**

- Root directory: `backend`
- Build command: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
- Start command: `gunicorn config.wsgi:application`
- A Render PostgreSQL database provides `DATABASE_URL`.

**Frontend on Vercel**

- Root directory: `frontend`
- Framework preset: Vite
- `frontend/vercel.json` sends all page addresses to the React app so refreshing a page does not show a 404.

Both sites are served over HTTPS by Render and Vercel.

## Development milestones

| Milestone | Scope | Status |
|---|---|---|
| 1 | Backend setup, database design, JWT authentication, React frontend | Complete |
| 2 | Expense and income management, categories, budgets, transactions page | Complete |
| 3 | Savings goals, notifications, budget alerts, analytics, reports | Complete |
| 4 | Dashboard charts, validation, testing, production settings, deployment | Complete |

## Not implemented

- OAuth2 login (Google or GitHub), which the project plan lists as optional.
- Push notifications (Firebase), SMS, and SendGrid email. Emails use Django's email system with Gmail.
- Real email delivery on the live site, because Render's free plan blocks outgoing email ports.

## Known limitations

- The free Render server sleeps when idle, so the first request after a quiet period is slow.

## Author

Asmitha
