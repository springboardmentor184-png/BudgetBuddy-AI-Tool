# BudgetBuddy — Personal Budget Planning & Expense Management Platform

A full-stack personal finance web application built with **React, Vite, Tailwind CSS, Python, and Django REST Framework**. BudgetBuddy helps users track income and expenses, manage budgets, monitor savings goals, and analyze their financial activity.

**Project:** Infosys Internship Project  
**Developer:** Ramagiri Chakravardhan  
**GitHub:** [Chakravardhan333](https://github.com/Chakravardhan333)

---

## Table of Contents

- [Overview](#overview)
- [Developer Details](#developer-details)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Key Features](#key-features)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [Production Deployment](#production-deployment)
- [Future Enhancements](#future-enhancements)

## Overview

BudgetBuddy provides a centralized platform for organizing personal finances through an interactive web interface and a RESTful backend API. It combines transaction management, budgeting, savings tracking, and financial reporting in one application.

## Developer Details

| Field | Details |
|---|---|
| Developer | Ramagiri Chakravardhan |
| Degree | B.Tech — Electronics and Communication Engineering |
| University | Mohan Babu University, Tirupati |
| Graduation Batch | 2027 |
| GitHub Profile | [Chakravardhan333](https://github.com/Chakravardhan333) |
| Contribution Branch | `chakravardhan-budgetbuddy` |

## System Architecture

```text
┌──────────────────────────────────────┐
│           Frontend Client            │
│       React + Vite + Tailwind        │
│    React Router + Recharts + Axios   │
└──────────────────┬───────────────────┘
                   │
                   │ REST API + JWT
                   ▼
┌──────────────────────────────────────┐
│            Backend API               │
│       Python + Django REST           │
│       Framework + SimpleJWT          │
│       ReportLab + OpenPyXL           │
└──────────────────┬───────────────────┘
                   │
                   │ Django ORM
                   ▼
┌──────────────────────────────────────┐
│             Database                 │
│         SQLite / PostgreSQL          │
└──────────────────────────────────────┘
```

*Deployment targets: Vercel for the frontend and Render for the backend, when configured.*

## Technology Stack

**Frontend**
- React
- Vite
- Tailwind CSS
- React Router
- Recharts
- Axios

**Backend**
- Python
- Django
- Django REST Framework
- SimpleJWT for token-based authentication

**Database and Reporting**
- SQLite for local development
- PostgreSQL for production, when configured
- ReportLab for PDF generation
- OpenPyXL for Excel exports

**Development Tools**
- Git and GitHub
- Cursor / Visual Studio Code
- npm and Python virtual environments

## Key Features

### 1. Authentication and User Management
- User registration and login
- JWT-based authentication and token refresh
- User profile management and access control

### 2. Expense Management
- Create, view, update, and delete expense records
- Organize expenses by category and date
- Filter and search transaction records

### 3. Income Tracking
- Record income from different sources
- Review income history and transaction details

### 4. Budget Planning
- Set monthly budgets
- Monitor spending against budget limits
- Track remaining balances and spending utilization

### 5. Savings Goals
- Define savings targets and deadlines
- Track contributions and goal progress

### 6. Financial Analytics
- Visualize income and expenses
- Review category-wise spending
- Understand cash flow and savings trends

### 7. Financial Reports
- Generate PDF financial reports
- Export transaction and financial data to Excel

### 8. Notifications and Administration
- Budget threshold alerts and savings milestone notifications
- Administrative tools and user management, where implemented

## Project Structure

```text
BudgetBuddy-AI-Tool/
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── budgetbuddy_core/
│   ├── accounts/
│   ├── transactions/
│   ├── reports/
│   └── ...
├── frontend/
│   ├── package.json
│   ├── src/
│   ├── public/
│   └── ...
├── .gitignore
├── LICENSE
└── README.md
```

*The listed Django apps are examples of the expected structure; adjust them to match the actual repository.*

## Getting Started

### Prerequisites

- Python 3.11 or a compatible version supported by the project
- Node.js and npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/springboardmentor184-png/BudgetBuddy-AI-Tool.git
cd BudgetBuddy-AI-Tool
```

### 2. Configure the Backend

Open a terminal at the project root:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

The backend development server runs at:

`http://127.0.0.1:8000/`

### 3. Configure the Frontend

Open a second terminal at the project root:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL displayed by Vite, usually:

`http://localhost:5173/`

Keep both servers running while using the application locally.

## Testing

### Backend Tests

Run the test suite from
