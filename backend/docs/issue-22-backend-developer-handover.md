# Backend Developer Handover Guide

## 1. Purpose
This guide explains how to maintain, run, test, and hand over the SAGMS backend.

## 2. Technology
- Node.js 22 or later
- TypeScript and Express.js
- Prisma ORM and PostgreSQL
- Supabase Storage
- Vitest and ESLint
- GitHub Actions

## 3. Backend Structure
The backend uses an MVC-style structure under backend/src.

| Directory | Responsibility |
|---|---|
| config | Application configuration |
| controllers | HTTP request and response handling |
| middlewares | Authentication and authorization |
| models | Data model-related code |
| routes | API route definitions |
| services | Business logic |
| types | TypeScript types |
| utils | Shared utilities |
| validators | Request validation |

## 4. Main API Modules
- auth.routes.ts: authentication
- case.routes.ts: case operations and tracking
- document.routes.ts: document operations
- notification.routes.ts: notifications
- iac-investigation.route.ts: IAC investigations
- decision.routes.ts: decisions
- court-referral.routes.ts: court referrals
- case-report.routes.ts: case reports
- admin.routes.ts: administration
- reference.routes.ts: reference data
- user.routes.ts: user operations

## 5. Local Installation
From the backend directory, run npm ci, npm run prisma:generate, and npm run dev.

Configure environment variables privately in backend/.env. Never commit or share database passwords, JWT secrets, or Supabase service-role keys.

## 6. API Access
- API base: http://localhost:5000/api/v1
- Health: http://localhost:5000/health
- Versioned health: http://localhost:5000/api/v1/health
- Swagger: http://localhost:5000/api/docs
- OpenAPI JSON: http://localhost:5000/api/docs.json

Health endpoints provide liveness information, not full database and storage readiness verification.

## 7. Testing
Run from backend:

- npm test
- npm run lint
- npx tsc --noEmit
- npm run build
- npm run prisma:validate

Unit tests are in tests/unit, API integration tests in tests/integration, and database/storage tests in tests/db.

Database and storage tests must only use dedicated disposable test resources. Never run them against production.

## 8. Prisma and Database Safety
The Prisma schema is backend/prisma/schema.prisma. Migration files are in backend/prisma/migrations.

Migration commands can change database structure. Obtain approval and verify backups before applying migrations to shared environments.

## 9. Private Document Storage
Case documents use the private Supabase Storage bucket named case-documents. Downloads require authorization and use short-lived signed URLs.

Storage backup, retention, and recovery still require verification. Database backups alone do not preserve uploaded storage objects.

## 10. Continuous Integration
The workflow is .github/workflows/ci.yml.

It installs dependencies, generates Prisma Client, validates the schema, runs lint, type checking, tests, and build.

It does not apply database migrations, run the separate database/storage suites, or deploy the application.

## 11. Deployment Handover
Before deployment, verify environment configuration, secret management, CORS origin, database connectivity, private storage access, logging, monitoring, and recovery procedures.

Staging and production deployment must be performed and verified before being reported as complete. Obtain Product Owner or project-management approval before production release.

## 12. Outstanding Release Limitations
- The composed acceptance workflow uses test doubles rather than a fully persisted database workflow.
- Real PostgreSQL and Supabase Storage release checks remain outstanding.
- Database backup and recovery remain unverified.
- Storage backup and retention remain unverified.
- Production deployment and frontend/backend integration remain unverified.
- Final Product Owner acceptance remains outstanding.

See issue-22-api-acceptance-gap-analysis.md, issue-22-staging-readiness-assessment.md, and backend/README.md for further details.

## 13. Final Handover Checklist
- [ ] Clean dependency installation verified.
- [ ] Environment variables configured securely.
- [ ] Prisma schema validated.
- [ ] Lint and type checking pass.
- [ ] Automated tests pass.
- [ ] Backend build succeeds.
- [ ] API health and documentation endpoints checked.
- [ ] Database and storage integration tests completed using isolated resources.
- [ ] Backup and recovery procedures tested.
- [ ] Staging deployment verified.
- [ ] Frontend/backend integration verified.
- [ ] Product Owner acceptance recorded.

## 14. Handover Status
This document describes the current development workflow. It does not certify production readiness or claim that outstanding deployment, backup, recovery, or acceptance activities are complete.
