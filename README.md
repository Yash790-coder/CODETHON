# OneOrbit

OneOrbit is a role-based platform for investors, startups, and freelancers. It is organized as a React/Vite frontend and a FastAPI backend with SQLAlchemy models that work with PostgreSQL (and SQLite for local development).

## Run locally

### Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

By default, the API uses a local SQLite database. To use PostgreSQL, set `DATABASE_URL` in `backend/.env` to a PostgreSQL SQLAlchemy URL. Set `JWT_SECRET` to a unique, long random value before deployment. API documentation is available at `http://localhost:8000/docs`.

To provision an administrator, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 16 characters) in the backend process environment and run `python -m app.bootstrap_admin` from `backend`. Admin access is never available through public registration.

### Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

The frontend defaults to `http://localhost:8000/api`; set `VITE_API_URL` to change it.

## Implemented

- Account registration/login, Argon2 password hashing, signed JWTs, role-gated API actions, and editable role-specific profiles.
- Investor/startup and startup/freelancer deterministic matching with ranked numeric criterion scores (no generated match explanations).
- Startup project posting, freelancer applications, investor interest requests, status decisions, direct messages, and notifications.
- Responsive role-aware workspace dashboards, discovery/search, profile editing, and workflow views.
- Relational entities and foreign keys for users, role profiles, normalized skills, projects, applications, investment requests, matches, messages, notifications, and moderation reports.
- Admin member directory, verification controls, and report resolution/dismissal workflows.

## Production follow-up

Before production, add Alembic migrations, provision PostgreSQL and secrets through the deployment environment, add rate limiting and email verification, implement administrator provisioning and moderation/reporting, and add comprehensive API and browser tests. `Base.metadata.create_all` is for this initial runnable implementation, not a substitute for production schema migrations. Gemini is intentionally not called: the current matching criteria are directly measurable and scored deterministically.
