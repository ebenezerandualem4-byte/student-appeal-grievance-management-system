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

The application loads `.env` and validates its configuration during startup. The schema requires both JWT secret variables and checks that each contains at least 16 characters. It does **not** check entropy, cryptographic randomness, or that the access and refresh secret values differ. Generate each secret independently using a cryptographically secure generator; use separate values for every environment. Do not commit or share production secrets. If a key is exposed or suspected compromised, rotate it through the approved secret-management process; JWT key rotation invalidates tokens signed with the previous key.

`CORS_ORIGIN` is the existing configuration variable for the allowed frontend origin. The schema validates it as a URL, and the CORS middleware uses that single configured string as its origin and sets `credentials: true` globally for cookie-based authentication. The application does not maintain an approved-origin allowlist, make credentials conditional, or implement an explicit wildcard policy. Configure the exact approved frontend origin for each environment; do not use wildcard origins in production.

`SUPABASE_SERVICE_ROLE_KEY` is consumed by the server-side Supabase client in `src/config/supabase.ts`. Source inspection found no frontend source reference to this key. Keep it only in the backend's protected environment/secret store, never commit it, and do not include it in browser responses or logs. The current storage and error-handling code uses generic error messages rather than returning the key or raw service error details.

The Storage bucket configured by `SUPABASE_STORAGE_BUCKET` must exist and be **private**. The server checks the bucket's existence and `public` flag on startup and exits if the check fails. This does not verify object upload/download behavior, backup, retention, or recovery. Provision and verify the actual bucket and its access policies through the approved Supabase administration process.

## API URLs and health checks

With the default local port:

- API base URL: `http://localhost:5000/api/v1`
- Health probe: `http://localhost:5000/health`
- API-prefixed health probe: `http://localhost:5000/api/v1/health`
- Swagger UI: `http://localhost:5000/api/docs`
- OpenAPI JSON: `http://localhost:5000/api/docs.json`

Both `GET /health` and `GET /api/v1/health` are simple route handlers returning HTTP 200 and a JSON status, service name, environment, and timestamp. They do not call Prisma or Supabase. These are **basic liveness checks only**: they show that the HTTP process can answer, not that the database or Storage is reachable or that the application is ready to serve workflows.

Database connectivity is not checked at startup or by either health endpoint. If PostgreSQL becomes unavailable, a health probe can still return 200 while database-dependent requests fail. Supabase Storage is different at startup: `server.ts` calls `listBuckets()` and verifies the configured bucket is private before listening. If this check fails, startup exits with an error. If Storage becomes unavailable after startup, the health endpoints still return 200 while Storage-dependent operations may fail. There is no separate readiness endpoint or ongoing dependency health check; this is a release-readiness gap.

A platform liveness probe can use `GET /health`, for example:

```powershell
Invoke-RestMethod http://localhost:5000/health
```

Swagger UI and the OpenAPI JSON are registered unconditionally at `/api/docs` and `/api/docs.json`; no authentication or production-only restriction is applied in the application. They are accessible wherever the backend is reachable. If production policy requires limited API-spec access, restrict these paths using the approved hosting/network access controls; that restriction is not currently implemented by this backend.

## Supabase Storage lifecycle, backup, and retention

The configured bucket is private by requirement, and the application verifies bucket existence/privacy at startup. Uploaded object keys are built as `cases/{caseId}/{random UUID}-{sanitized filename}` in that bucket. Database document metadata stores the storage path. Downloads check application authorization and then issue a signed URL with a **60-second** expiration. Treat a signed URL as a temporary bearer link and do not publish or log it. These are implementation facts; no live bucket, access policy, upload, download, backup, or restore was checked as part of this documentation audit.

The upload services for student evidence, authority reports, and Court documents attempt to remove the uploaded object if the following database transaction fails. If that cleanup attempt also fails, the service logs a generic cleanup error. Source inspection found no general user-facing document deletion route or scheduled retention/deletion job. This failure cleanup is not a backup or retention system.

| Storage policy or evidence | Current status |
| :--- | :--- |
| Bucket name/private configuration | Code defaults to `case-documents` and checks existence/private status at startup. Actual deployed bucket configuration and policy have not been independently verified. |
| Evidence/document object location | Code stores objects in the configured bucket under `cases/{caseId}/{random UUID}-{sanitized filename}` and records metadata/path in PostgreSQL. |
| Backup owner/responsibility | **Not yet defined.** |
| Backup frequency | **Not yet defined.** |
| Retention period and ordinary deletion/cleanup policy | **Not yet defined.** Code only attempts cleanup after a failed metadata transaction; no general retention job was found. |
| Recovery procedure and ownership | **Not yet defined.** |
| Recovery testing | **Not yet completed.** |
| Supabase Storage backup/retention verification | **Not yet completed.** |

PostgreSQL backups do not contain Supabase Storage objects. A database restore alone cannot restore evidence/document files. Define a separate Storage backup, retention, ownership, and recovery process and test it safely before release acceptance. Do not assume a provider feature or backup frequency that has not been selected and verified.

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
