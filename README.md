# Orbitly

Orbitly is a multi-tenant project and task management application with a React/Vite frontend and an Express/Prisma API.

## Applications

- `frontend/`: React, TypeScript, Vite, React Router, Tailwind CSS.
- `backend/`: Node.js, Express 5, TypeScript, Prisma 7, PostgreSQL.

Each application has its own `package.json` and lockfile. Install and run commands from the corresponding directory. Local configuration templates are `frontend/.env.example` and `backend/.env.example`; copy them to ignored `.env` files and replace placeholders with local values.

## Local development

1. Create/configure a PostgreSQL development database and set `DATABASE_URL` in `backend/.env`.
2. Generate a random `SESSION_SECRET` (at least 32 bytes) and set it in `backend/.env`.
3. From `backend/`, install dependencies, apply only reviewed development migrations with `npm run db:migrate:dev`, then run `npm run dev`.
4. From `frontend/`, run `npm ci` and `npm run dev`.

The frontend uses `/api/v1` and Vite proxies `/api` to the local API. See `DEPLOYMENT.md` for production configuration, migration sequencing, container build, static hosting, security requirements, and remaining deployment tasks.

## Verification

Run backend and frontend commands separately from their directories. Backend tests use the guarded test database configuration; never point `TEST_DATABASE_URL` at development or production data.
