# Backend Setup, Deployment, and Handover

This guide covers backend development and release operations. It does not certify a deployment or replace the required security review and Product Owner acceptance.

## Runtime and package manager

- `backend/package.json` requires Node.js **22 or later**. The backend CI workflow uses Node.js **24**; use Node.js 24 locally to match CI.
- The project uses npm and the committed `backend/package-lock.json` (lockfile version 3). The repository does not pin an npm version. Use the npm bundled with the supported Node.js installation and use `npm ci` for clean, lockfile-based installs.
- The CI workflow is [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It installs dependencies, generates and validates Prisma Client/schema, runs lint, type-check, unit/integration tests, and builds. It does not deploy, apply migrations, or run the separate database/storage test suites.

## Clean local setup

From the repository root in PowerShell:

```powershell
Set-Location backend
Copy-Item .env.example .env
npm ci
npm run prisma:generate
npm run dev
```

Before starting the server, replace the example placeholders in the local `.env` with credentials for **non-production** resources. Never commit `.env`, paste credentials into documentation/issues, or expose server secrets to frontend configuration.

The dev server uses `tsx watch`. The compiled build and production process are:

```powershell
npm run build
npm start
```

`npm run build` generates Prisma Client and compiles TypeScript. Build and startup do not apply migrations or seed data. `npm start` verifies that the configured Supabase Storage bucket exists and is private before listening; startup therefore requires reachable Supabase configuration. The check lists bucket metadata; it is not an upload/download or backup test.

## Environment configuration

The environment schema is defined in `src/config/env.ts`; `.env.example` contains placeholders. Required names are:

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | PostgreSQL connection used by Prisma Client at runtime (normally the provider's pooled URL). |
| `DIRECT_URL` | Direct PostgreSQL URL used by Prisma migration operations. |
| `SUPABASE_URL` | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged key used by the backend Storage client. |
| `JWT_ACCESS_SECRET` | Access-token signing key; minimum 16 characters. |
| `JWT_REFRESH_SECRET` | Refresh-token signing key; minimum 16 characters. |

Optional variables and defaults:

| Variable | Default |
| :--- | :--- |
| `NODE_ENV` | `development`; allowed values are `development`, `test`, and `production`. |
| `PORT` | `5000` |
| `CORS_ORIGIN` | `http://localhost:3000`; set to the exact approved frontend origin for deployment. |
| `SUPABASE_STORAGE_BUCKET` | `case-documents` |
| `JWT_ACCESS_EXPIRES_IN` | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | `7d` |

Use separate credentials and services for development, automated tests, staging, and production. Set production values through the hosting platform's secret/environment-variable facility. Generate distinct, high-entropy JWT secrets for each environment and rotate them through an approved procedure. `SUPABASE_SERVICE_ROLE_KEY` must remain server-side and must never be placed in frontend variables.

The Storage bucket configured by `SUPABASE_STORAGE_BUCKET` must exist and be **private**. The server checks this on startup and exits if the check fails. Provision and verify the bucket and its access policies through the approved Supabase administration process; no bucket setup or storage backup is automated by this repository.

## API URLs and health checks

With the default local port:

- API base URL: `http://localhost:5000/api/v1`
- Health probe: `http://localhost:5000/health`
- API-prefixed health probe: `http://localhost:5000/api/v1/health`
- Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI JSON: `http://localhost:5000/api/docs.json`

The health endpoints return process-level status; they do not prove database connectivity, Storage object access, or end-to-end readiness. A platform probe can use `GET /health`, for example:

```powershell
Invoke-RestMethod http://localhost:5000/health
```

## Prisma validation and migration safety

Run Prisma commands from `backend/` and confirm which environment the local environment variables select before any database-connected command.

| Command | Effect |
| :--- | :--- |
| `npm run prisma:validate` | Validates the Prisma schema; does not apply migrations or write application data. |
| `npm run prisma:generate` | Generates Prisma Client artifacts locally; does not apply migrations or write application data. |
| `npm run build` | Generates Prisma Client and compiles the backend; does not apply migrations or seed data. |
| `npx prisma migrate status` | Connects to the configured database to read migration status; it does not apply migrations. Confirm the target database first. |
| `npm run prisma:migrate:dev -- --name <migration_name>` | **Writes:** creates a migration and applies it to the configured development database. Use only with a disposable/local development database. |
| `npm run prisma:migrate:deploy` | **Writes:** applies pending migration files present in `prisma/migrations` to the configured database. The command does not check Git commit state; review and commit migration files before a release. This is not run automatically by CI or server startup. |
| `npm run prisma:seed` | **Writes:** runs the reference-data seed script. It is not run automatically by build, CI, or startup. |

For a shared or production release, the intended sequence is gated and manual:

1. Review the committed migration SQL and CI results. Validate the schema and generate/build the application without applying migrations.
2. Confirm the exact target environment and database URLs with the release owner. Take a provider-supported database backup/snapshot and verify the recovery plan before applying changes.
3. Apply the same committed migrations in staging using `npm run prisma:migrate:deploy`, then test the staged application and migration compatibility.
4. Obtain explicit deployment, security, and Product Owner approval before any production change. Confirm the production backup and recovery point, then apply only reviewed migrations using `npm run prisma:migrate:deploy`.
5. Deploy the application using the hosting provider's approved process, verify the health endpoint and approved acceptance checks, and monitor platform logs.

Do not use `prisma migrate dev` against staging or production. Do not assume `migrate deploy` is reversible: Prisma does not automatically roll back an applied migration. Prefer a reviewed forward-fix when safe. If restoration is necessary, follow a tested provider recovery procedure and coordinate application writes and schema compatibility. This repository does not contain a verified database restore procedure.

Database backups do **not** include objects in Supabase Storage. File backup, retention, and restore assumptions for the private bucket need a separate approved and tested procedure. Storage backup and retention checks have not been completed.

## Build, deployment, logging, and recovery notes

There is no backend-specific hosting manifest or deployment workflow in this repository. The frontend Vercel proxy note in the root README is not evidence that the backend is deployed or that its provider-specific build, secrets, networking, or rollback settings are configured. A deployment owner must document and verify those settings for the selected hosting platform. At minimum, configure the backend working directory, Node.js runtime, build command `npm ci` followed by `npm run build`, start command `npm start`, required environment variables, and a health probe at `/health`.

Unexpected runtime failures are returned as a generic HTTP 500 response. Outside the test environment, the current error handler logs a generic `Unhandled server error` marker rather than returning exception details to the client. Startup failure during the Storage bucket check is also logged generically. Keep secrets and exception details out of API responses; ensure the hosting platform's logging/monitoring is configured and reviewed, since detailed exception diagnostics are not emitted by this handler.

Before rollback or recovery, coordinate with the database and application owners. An application rollback is safe only when the current database schema remains compatible with that application version. Database restore and Storage object recovery are separate operations; do not treat a database snapshot as a file backup. The restore and retention processes must be rehearsed in a safe environment before release approval.

## CI, tests, and release acceptance status

`npm test` runs Vitest under `tests/unit/` and `tests/integration/`. Many workflow and route acceptance tests use mocks; passing this suite is not proof of persistence or live Storage behavior. Separate commands `npm run test:db` and `npm run test:storage` target real PostgreSQL and, for storage tests, Supabase Storage. They can create and clean up records/files; use only isolated disposable resources and never production.

Release acceptance remains incomplete:

- The real database integration tests have not yet been completed as release evidence.
- Supabase Storage integration and file backup/retention checks have not yet been completed.
- Production deployment and production frontend/backend communication have not been verified.
- A production deployment is not approved by this documentation. Security readiness and explicit Product Owner/PM demonstration approval are still required.

Do not describe the backend as production-ready or the release as accepted until these blockers are resolved and documented.
