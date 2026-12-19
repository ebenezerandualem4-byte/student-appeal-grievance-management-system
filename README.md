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

For the detailed backend deployment, migration, recovery, and release-acceptance status, see [`backend/README.md`](backend/README.md).

### Prerequisites

- Node.js **22 or later**, as required by `backend/package.json`. GitHub Actions currently uses Node.js 24; use Node.js 24 locally to match CI where possible.
- npm is not independently pinned in `package.json`; use the npm bundled with the supported Node.js installation. CI uses Node.js 24 and the committed lockfile.
- A development Supabase project with PostgreSQL and a private Storage bucket named `case-documents`. Do not use production resources for local development.

The backend uses npm and the committed `backend/package-lock.json` (lockfile version 3). Run `npm ci` from `backend/` to install the exact locked dependency tree; do not use `npm install` for a clean or CI-equivalent install.

### Configure the environment

From `backend/`, copy the example file and set its values privately:

```powershell
Copy-Item .env.example .env
```

The backend requires these environment-variable names: `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`. The JWT secrets must each be at least 16 characters. Do not put secret values in documentation, source control, or frontend configuration.

Optional variables and their application defaults are: `NODE_ENV` (`development`), `PORT` (`5000`), `CORS_ORIGIN` (`http://localhost:3000`), `SUPABASE_STORAGE_BUCKET` (`case-documents`), `JWT_ACCESS_EXPIRES_IN` (`15m`), and `JWT_REFRESH_EXPIRES_IN` (`7d`). `NODE_ENV` accepts `development`, `test`, or `production`.

Use separate, non-production credentials and services for development and tests. The default `development` environment is for local work; `test` is for automated tests and must not use production database or storage resources; `production` is only for the deployed service and its managed secrets. Never copy production secrets into a developer's `.env` or test configuration.

### Install and start locally

From the repository root, run:

```powershell
Set-Location backend
npm ci
npm run prisma:generate
npm run dev
```

The dev server requires a valid `.env` and verifies the configured private Storage bucket before it starts listening. The API base URL is `http://localhost:5000/api/v1`; the health endpoint is `http://localhost:5000/api/v1/health` (also available at `/health`), and Swagger UI is `http://localhost:5000/api/docs`.

For a compiled local run, use:

```powershell
npm run build
npm start
```

### Tests and code checks

Run the unit and API integration suites (the same test command used in CI) from `backend/`:

```powershell
npm test
```

`npm test` runs Vitest under `tests/unit/` and `tests/integration/`. The separate `npm run test:db` and `npm run test:storage` scripts require `TEST_DATABASE_URL` to target PostgreSQL on `localhost` or `127.0.0.1` and the database named `sagms_test`; the storage suite also uses the configured Supabase project and Storage bucket. These suites create and clean up test records and files. Only run them with dedicated disposable test resources and never point them at production.

Many default workflow tests use mocks. The separate real database and Supabase Storage integration checks, Storage backup/retention checks, and production deployment have not been completed as release evidence. Explicit security readiness and PM/Product Owner acceptance are still required.

Run static checks with:

```powershell
npm run lint
npm run typecheck
npm run format:check
```

`npm run typecheck` generates the Prisma client before running TypeScript. The CI workflow also runs `npm run prisma:validate` and `npm run build`. CI does not apply database migrations or run the separate database/storage test suites.

### Backend scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express dev server with `tsx watch` |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run start` | Run compiled production server (`dist/server.js`) |
| `npm run lint` | Run ESLint across `src/` and `tests/` |
| `npm run format:check` | Check Prettier formatting |
| `npm run typecheck` | Generate Prisma Client and run `tsc --noEmit` |
| `npm test` | Run Vitest unit and API integration tests |
| `npm run test:db` | Run real PostgreSQL tests against the isolated local `sagms_test` database |
| `npm run test:storage` | Run the real PostgreSQL and Supabase Storage integration test |
| `npm run prisma:validate` | Validate `prisma/schema.prisma` |
| `npm run prisma:generate` | Generate Prisma Client |
| `npm run prisma:migrate:dev -- --name <migration_name>` | Create and apply a named local development migration |
| `npm run prisma:migrate:deploy` | Apply committed migrations without creating new ones |
| `npm run prisma:seed` | Run idempotent reference-data seed (`prisma/seed.ts`) |

---

## Database Setup (`backend/prisma/`)

All Prisma and database commands below should be run from the `backend/` directory using Windows PowerShell.

### 1. Prerequisites
- **Node.js 22+** (Node.js 24 is used by CI); npm is not independently pinned (see [Backend Setup](#backend-setup-backend))
- **PostgreSQL** or **Supabase PostgreSQL** database access

### 2. Environment Configuration
Configure `backend/.env` as described in [Backend Setup](#configure-the-environment). Keep all credentials private and **never** commit `.env`.
- **`DATABASE_URL`**: Pooled PostgreSQL connection string (e.g., Supabase PgBouncer on port `6543` with `?pgbouncer=true`) used by Prisma Client at runtime.
- **`DIRECT_URL`**: Direct PostgreSQL connection string (e.g., port `5432`) required by Prisma Migrate to apply schema migrations.

### 3. Prisma Validation & Client Generation
Before running migrations, validate the schema and generate the Prisma Client:
```powershell
npm run prisma:validate
npm run prisma:generate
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
This applies pending migration files in `backend/prisma/migrations/` and does **not** generate new migrations. Migration files must be reviewed and committed before deployment. Confirm the selected environment and obtain the required deployment approval before applying migrations; never run development migration commands against a shared or production database.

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
