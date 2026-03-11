# Backend Engineering Take-Home Submission

This repository contains two standalone backend services in one workspace:

- `python-service/` — FastAPI + SQLAlchemy + manual SQL migrations
- `ts-service/` — NestJS + TypeORM + async summary worker

## Prerequisites

- Docker
- Python 3.12
- Node.js 22+
- npm

## 1) Start database

From repository root:

```bash
docker compose up -d postgres
```

Postgres runs on `localhost:5432`:

- database: `assessment_db`
- user: `assessment_user`
- password: `assessment_pass`

## 2) Setup and run both services

### Python service (`python-service`)

```bash
cd python-service
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
python -m uvicorn app.main:app --reload --port 8000
```

### TypeScript service (`ts-service`)

```bash
cd ts-service
npm install
cp .env.example .env
npm run start:dev
```

API docs (Swagger) for TS service:

- `http://localhost:3000/api/docs`

## 3) Run migrations

### Python migrations

```bash
cd python-service
source .venv/bin/activate
python -m app.db.run_migrations up
```

Rollback latest migration:

```bash
python -m app.db.run_migrations down --steps 1
```

### TypeScript migrations

```bash
cd ts-service
npm run migration:run
```

## 4) Run tests

### Python tests

```bash
cd python-service
source .venv/bin/activate
python -m pytest
```

### TypeScript tests

```bash
cd ts-service
npm test
npm run test:e2e
```

## Assumptions and tradeoffs

- Fake auth is intentionally header-based (`x-user-id`, `x-workspace-id`) for local assessment scope.
- TS queue is in-memory (simple, local, no external queue infrastructure).
- Python report HTML is persisted on generation for fast retrieval.
- LLM provider in TS supports fake provider by default and Gemini via env var.

Additional notes and schema/design details:

- [NOTES.md](NOTES.md)
- [python-service/README.md](python-service/README.md)
- [ts-service/README.md](ts-service/README.md)
