# Student Appeal & Grievance Management System

Student Appeal & Grievance Management System – A Debre Berhan University (College of Computing, Group 1) project for managing student appeals, complaints, grievances, investigations, escalations, and resolution processes.

## Architecture Overview

- **`backend/`**: Express.js + Prisma ORM + TypeScript (MVC Architecture)
- **`frontend/`**: Next.js (App Router) + TypeScript + Tailwind CSS (frontend-only)
- **`docs/architecture.md`**: Approved architecture decisions, auth/CORS conventions, and folder structure
- **`docs/openapi/openapi.yaml`**: OpenAPI 3.1 API specification

## Vercel Deployment Configuration

The frontend proxies API requests through its own origin so browser authentication cookies work when the frontend and backend are deployed as separate Vercel projects. In the frontend Vercel project, set `BACKEND_URL` to the backend origin (for example, `https://student-appeal-grievance-management.vercel.app`, without `/api/v1`) for every deployment environment, then redeploy the frontend. The frontend calls `/api/v1/*`; do not point browser requests directly at the backend deployment.

---

## Backend Setup (`backend/`)

### 1. Prerequisites
- Node.js 20+
- npm 10+
- Supabase project (PostgreSQL + private Storage bucket `case-documents`)

### 2. Environment Variables
Configure `backend/.env` from `backend/.env.example` before running the server or Prisma commands (see [Environment Configuration](#2-environment-configuration) under Database Setup).

### 3. Install Dependencies & Generate Prisma Client
```powershell
cd backend
npm ci
npm run prisma:generate
```

### 4. Run Locally
```powershell
npm run dev
```
- API base URL: `http://localhost:5000/api/v1`
- Health check: `http://localhost:5000/api/v1/health` (or `http://localhost:5000/health`)
- Swagger / OpenAPI UI: `http://localhost:5000/api/docs`

### 5. Available Backend Scripts
| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express dev server with `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run compiled production server (`dist/server.js`) |
| `npm run lint` | Run ESLint across `src/` and `tests/` |
| `npm run format:check` | Check Prettier formatting |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run Vitest unit & integration tests |
| `npm run prisma:validate` | Validate `prisma/schema.prisma` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:dev -- --name <migration_name>` | Create and apply a named local development migration |
| `npm run prisma:migrate:deploy` | Apply committed migrations without creating new ones |
| `npm run prisma:seed` | Run idempotent reference-data seed (`prisma/seed.ts`) |

---

## Database Setup (`backend/prisma/`)

All Prisma and database commands below should be run from the `backend/` directory using Windows PowerShell.

### 1. Prerequisites
- **Node.js 20+** and **npm 10+**
- **PostgreSQL** or **Supabase PostgreSQL** database access
- Install backend dependencies cleanly from `backend/`:
  ```powershell
  cd backend
  npm ci
  ```

### 2. Environment Configuration
Copy `backend/.env.example` to `backend/.env` and provide your own database connection strings (keep all credentials private and **never** commit `.env`):
```powershell
Copy-Item .env.example .env
```
- **`DATABASE_URL`**: Pooled PostgreSQL connection string (e.g., Supabase PgBouncer on port `6543` with `?pgbouncer=true`) used by Prisma Client at runtime.
- **`DIRECT_URL`**: Direct PostgreSQL connection string (e.g., port `5432`) required by Prisma Migrate to apply schema migrations.

### 3. Prisma Validation & Client Generation
Before running migrations or starting the server, validate the schema and generate the Prisma Client:
```powershell
npx prisma validate
npx prisma generate
```

### 4. Local Development Migrations
To create and apply a new migration during local development:
```powershell
npm run prisma:migrate:dev -- --name <migration_name>
```
This generates a new SQL migration under `backend/prisma/migrations/` and applies it to your configured database. Use this command against a local development database rather than casually against a shared team database.

### 5. Shared / Deployment Database Migrations
To apply existing, committed migrations to a shared, staging, or production database:
```powershell
npm run prisma:migrate:deploy
```
This applies pending migration files in `backend/prisma/migrations/` and does **not** generate new migrations. Migration files must be reviewed and committed before deployment.

### 6. Database Seeding
To seed reference data (`backend/prisma/seed.ts`):
```powershell
npm run prisma:seed
```
- Seeds the **7 internal roles** (`STUDENT`, `INITIAL_APPEAL_COMMITTEE`, `DEPARTMENT`, `COLLEGE`, `ACADEMIC_VICE_PRESIDENT`, `PRESIDENT`, `SYSTEM_ADMIN`).
- Seeds the **10 SRS grievance categories**.
- Seeding runs inside a transaction using `upsert` operations, so it is **idempotent** and safe to repeat.
- **Departments** are not currently seeded because the official department list has not been provided.
- A **development administrator account** is not currently seeded because safe password hashing and password-change functionality are not yet implemented.

### 7. Database Constraint Testing
A standalone PostgreSQL verification script is available at [`backend/prisma/tests/constraint-tests.sql`](backend/prisma/tests/constraint-tests.sql):
- Uses fictional test records only (while reading existing seeded roles and categories).
- Verifies uniqueness (`User.email`, `Case.caseNumber`), foreign key enforcement (`Case.departmentId`), the one-to-one `CourtReferral` constraint, and `ON DELETE RESTRICT` protection on historical `CaseHistory` records.
- Runs inside a `BEGIN ... ROLLBACK` transaction so all temporary test records are rolled back.
- Review the script first and execute it **only** against the intended database (for example, in the Supabase SQL Editor or via `psql` using `DIRECT_URL`).
