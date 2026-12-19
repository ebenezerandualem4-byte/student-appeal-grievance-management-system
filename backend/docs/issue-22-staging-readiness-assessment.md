# Issue 22 — Backend Staging Readiness Assessment

**Assessment date:** 2026-12-19  
**Branch:** `feature/issue-22-acceptance-deployment-handover`  
**Assessment type:** Read-only source, configuration, and documentation review

## Executive summary

**The backend is not yet verified or approved for staging deployment.** The repository contains a Node/Express build and startup configuration, environment-variable validation, Prisma migrations, a startup check for a private Supabase Storage bucket, and CI. However, there is no backend hosting manifest or deployment workflow, no verified staging environment configuration, no database or Storage connectivity evidence, no database readiness endpoint, and no tested backup/recovery process. The deployment has not occurred.

This assessment did not connect to a database or Supabase, run tests, apply migrations, deploy, inspect live secret values, or verify GitHub branch-protection settings. Source/configuration findings below are not evidence of live staging readiness.

## Readiness checklist

Status definitions: **PASS** means verified in repository source/configuration only; **PARTIAL** means some implementation or documentation exists but important configuration/evidence remains unverified; **BLOCKED** means a required artifact, policy, approval, or evidence is missing; **NOT TESTED** means deliberately not exercised in this read-only assessment.

| Area | Status | Assessment |
| :--- | :--- | :--- |
| Build and startup configuration | PASS | `backend/package.json` defines `npm run build` (`prisma generate && tsc`) and `npm start` (`node dist/server.js`). `tsconfig.json` compiles `src/` to `dist/`. Actual deployment build/start was not run. |
| Runtime and dependency installation | PARTIAL | Node.js `>=22` is declared; CI covers Node 22 and 24. CI uses `npm ci` and `backend/package-lock.json`. npm itself is not pinned. |
| Required staging environment | BLOCKED | Required variable names are documented, but staging values, secret-store population, target origins, and resource ownership were not verified. |
| Database connectivity | NOT TESTED | Prisma is configured for PostgreSQL with `DATABASE_URL` and `DIRECT_URL`; no connection was attempted. Startup and health endpoints do not check database connectivity. |
| Migration readiness | BLOCKED | Migration files exist, but target database migration status, migration application, and schema compatibility are unverified. CI does not apply migrations. |
| Supabase Storage availability/access | PARTIAL | Startup calls `listBuckets()` and checks configured bucket existence and the `public` flag. No live call, object upload/download, policy review, or staging verification was performed. |
| Health/readiness monitoring | BLOCKED | `/health` and `/api/v1/health` are liveness responses only; there is no dependency-aware readiness endpoint or ongoing DB/Storage health check. |
| CORS origin restrictions | PARTIAL | One `CORS_ORIGIN` URL is configured and passed to CORS middleware, with credentials enabled. The approved staging value was not verified; credential use is not conditional. |
| JWT secret quality | PARTIAL | Startup validation requires access and refresh secret values of at least 16 characters, but does not check randomness, strength, or distinctness. Actual values were not inspected. |
| Secret management | BLOCKED | `.env` is ignored and not tracked, and source uses the Supabase service-role key server-side. The staging secret manager, access policy, values, and rotation arrangements are unverified. |
| Backend/frontend communication | PARTIAL | Frontend configuration rewrites `/api/v1/*` using `BACKEND_URL`, with `NEXT_PUBLIC_API_URL` as a fallback. No deployed origins, cookie behavior, or live communication test was verified. |
| Swagger access | PARTIAL | `/api/docs` and `/api/docs.json` are mounted without application authentication or environment restriction. Production access policy is not implemented or independently verified. |
| CI configuration | PARTIAL | Workflow config includes install, Prisma, lint, type-check, unit/integration tests, and build for Node 22/24. This assessment did not inspect a release-candidate Actions result or branch protection rules. |
| Logging/error handling | PARTIAL | Application errors return a generic 500 response and log a generic marker outside tests; Prisma logs warnings/errors in development and errors in other environments. Hosting log collection/alerting is unverified. |
| Deployment and rollback process | BLOCKED | The repository has documentation but no backend hosting manifest, deployment workflow, verified target platform settings, or rehearsed rollback. |
| Backup and recovery readiness | BLOCKED | Database restore evidence is absent; Storage backup owner, frequency, retention, recovery procedure, and recovery test are not defined/completed. |
| Staging deployment and approval | BLOCKED | No staging deployment evidence or explicit PM/Product Owner acceptance was inspected. |

## Verified configuration

### Build, runtime, and CI

- `backend/package.json` requires Node.js `>=22`; `.github/workflows/ci.yml` uses Node.js 22 and 24.
- `backend/package-lock.json` uses lockfile version 3. CI installs using `npm ci`; npm version is not independently pinned.
- The backend workflow runs on pushes to `main`, `development`, and `feature/**`; pull-request triggers target `main` and `development`.
- CI runs Prisma Client generation, Prisma schema validation, lint, type-check, `npm test`, and build. It does not deploy, migrate, seed, or run `test:db` / `test:storage`.
- The CI workflow grants `contents: read` and uses placeholder PostgreSQL URLs for Prisma steps; no actual DB or Supabase service credentials are present in the workflow.
- The workflow sets the placeholder database variables for standalone Prisma generation and validation. `npm run typecheck` and `npm run build` each invoke Prisma generation again without step-specific database variables; their behavior on a fresh runner should be confirmed from a successful Actions run.
- A GitHub Actions workflow definition does not prove that the current release candidate passed. Branch protection and required-check settings are not represented in the inspected repository files.

### Environment and database

`src/config/env.ts` requires `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`. The `.env.example` contains placeholders only. It also defines defaults for `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `SUPABASE_STORAGE_BUCKET`, and JWT expiry variables.

The Prisma datasource uses PostgreSQL, `DATABASE_URL`, and `DIRECT_URL`. `src/config/prisma.ts` constructs a Prisma client but does not perform an explicit connection check during initialization. No staging target, connection, migration status, or migration application was verified.

### Storage and authentication

- The Supabase client is created in `src/config/supabase.ts` from server environment variables. `SUPABASE_SERVICE_ROLE_KEY` is not needed in browser code and must remain backend-only.
- `server.ts` calls `verifyPrivateStorageBucket()` before opening the HTTP listener. It checks bucket listing, configured bucket existence, and that the bucket is not public. Startup exits if this verification fails.
- This startup check is not a storage upload/download test and does not establish future availability or backup coverage.
- `env.ts` enforces a minimum of 16 characters for each JWT secret but does not validate cryptographic entropy or ensure the access and refresh secrets differ.

### Endpoints, CORS, and API documentation

- `GET /health` and `GET /api/v1/health` return HTTP 200 with process/service metadata. They do not query Prisma or Supabase.
- `app.ts` configures CORS with the single `CORS_ORIGIN` value and `credentials: true`. `env.ts` validates it as a URL; the application does not verify that the configured URL is the approved staging frontend origin or conditionally enable credentials.
- `config/swagger.ts` registers Swagger UI at `/api/docs` and the OpenAPI JSON at `/api/docs.json` without authentication or environment-specific restriction.
- The frontend rewrite in `frontend/next.config.ts` maps `/api/v1/:path*` to `BACKEND_URL`, with `NEXT_PUBLIC_API_URL` as a fallback. This source configuration does not demonstrate that staging values are configured or that the deployed frontend can reach the backend.

## Missing evidence and explicit test status

The following were intentionally not tested: database connectivity; migration status/application; Supabase bucket access, uploads, downloads, backup, or restore; staging startup; live frontend/backend communication; and production/staging deployment. No database or Storage tests were run.

Many workflow/API tests use mocks. The repository documentation identifies DB integration tests and Supabase Storage integration/backup-retention checks as outstanding. No release-candidate CI result, staging deployment evidence, provider health-monitor configuration, or PM demonstration approval was established by this assessment.

## Security findings

1. **CORS:** Production/staging must set `CORS_ORIGIN` to the exact trusted frontend origin. The application allows credentials for its configured CORS origin globally. The deployed setting and whether credentials are required by the approved architecture remain unverified.
2. **JWT:** Generate access and refresh secrets independently using a cryptographically secure generator; use environment-specific values. The code only enforces presence and minimum length. Secret quality and storage are not validated or reviewed here.
3. **Supabase service-role key:** Keep it only in the backend environment's protected secret store. Do not commit it, expose it to frontend/browser code, or include it in logs/responses. Staging secret access controls were not verified.
4. **Swagger:** API documentation routes are public at application level. Apply hosting/network restrictions if required by the production security policy.
5. **Error handling:** Unexpected responses are generic, but server logging is also generic and may not provide sufficient diagnostics. Verify hosting observability and alerting without exposing sensitive data.
6. **Health endpoint:** It reports liveness, not dependency readiness. A 200 response must not be used as evidence that PostgreSQL or Storage is available.

## Deployment blockers

- No backend deployment manifest or deployment workflow exists in the inspected repository.
- No staging environment, provider configuration, secret-store mapping, or approved CORS origin was verified.
- Database connectivity, migration status, and migration execution against the intended staging target are unverified.
- Supabase Storage availability and private-bucket policy have not been verified in the target environment.
- No readiness monitoring checks PostgreSQL or ongoing Storage availability.
- No verified database restore procedure or defined/tested Storage backup and retention process exists.
- Deployed frontend/backend communication and browser-cookie behavior have not been verified.
- No evidence confirms current CI success or required branch protection checks.
- Explicit security readiness and PM/Product Owner demonstration approval remain required before release acceptance.

## Recommended next steps

1. Select and document the backend hosting platform and deployment method; add the necessary approved configuration in a separate implementation task.
2. Provision staging-only environment secrets and resources. Independently review the CORS origin, JWT key generation/rotation approach, database permissions, and backend-only service-role key access.
3. Verify CI on the release-candidate commit and ensure required checks/branch protections are configured. Confirm Prisma generation succeeds in every CI step that invokes it on a clean runner.
4. In a safe staging environment, verify database connectivity and migration status, then apply only reviewed migrations under the approved change process.
5. Verify the configured private Storage bucket and exercise authorized upload/download with fictional test data; keep this separate from production resources.
6. Define backup ownership, frequency, retention, and recovery for both PostgreSQL and Storage. Test restoration safely before claiming recovery readiness.
7. Configure platform liveness/readiness monitoring. Until dependency-aware readiness is implemented and verified, treat `/health` only as liveness.
8. Verify frontend proxy configuration and cookie-based authentication against staging, then complete acceptance testing and obtain explicit PM/Product Owner approval.

## Deployment statement

**Staging deployment has not occurred as part of this assessment.** No database, Storage, or deployment operations were performed.
