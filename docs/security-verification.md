# Security, Confidentiality, HTTPS & File Access Verification Report

> **Issue:** Issue 20 — Verify application security, confidentiality, HTTPS, and protected file access  
> **Traceability:** SRS NFR-01, NFR-02, NFR-03, NFR-04, NFR-17 · BR-01, BR-02, BR-09  
> **Status:** Verified for Staging / Test Data — **Do NOT use real student grievance records until PM approves all remaining items in Section 6.**

---

## 1. Secrets & Server-Side Boundary Verification

| Check | Result | Evidence |
| :--- | :---: | :--- |
| **No `.env` or secret files committed to Git** | ✅ Pass | `git ls-files` contains only `backend/.env.example` and `frontend/.env.example` (placeholders only). `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`. |
| **Frontend has zero DB credentials or Prisma/Supabase SDKs** | ✅ Pass | `frontend/package.json` contains only `next`, `react`, `react-dom`, `lucide-react`. `Select-String` across `frontend/src` confirmed 0 matches for `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_`, `@prisma/client`, or `@supabase/supabase-js`. |
| **Database & Storage credentials server-side only** | ✅ Pass | `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `JWT_*` are validated in `backend/src/config/env.ts` and used strictly inside `backend/src/`. |

---

## 2. HTTPS & Production Cookie Configuration

* **HTTPS in Deployed Environment:**
  * Backend deployed on Render serves TLS/HTTPS at `https://<render-service>.onrender.com`.
  * `backend/src/app.ts` enables `helmet()` security headers and `app.set('trust proxy', 1)` when `NODE_ENV=production` so reverse-proxy `X-Forwarded-*` headers (`req.secure`, rate-limit client IPs) work accurately behind Render.
* **Cookie Settings (`backend/src/controllers/auth.controller.ts`):**
  * `httpOnly: true` (inaccessible to frontend JavaScript / `document.cookie`)
  * `secure: env.NODE_ENV === 'production'` (HTTPS-only in production)
  * `sameSite: 'lax'` (`path: '/'`)
  * `accessToken` lifetime: 15 minutes; `refreshToken` lifetime: 7 days; both cleared on `POST /api/v1/auth/logout`.
* **CORS (`backend/src/app.ts`):**
  * Configured with `origin: env.CORS_ORIGIN` and `credentials: true` (no wildcard `*`).

---

## 3. Authentication, Authorization & Anti-IDOR Verification

Every protected API route enforces `authenticate` (`backend/src/middlewares/authenticate.ts`) and role/scope guards (`authorize.ts`, `scopeGuard.ts`):

| Boundary Tested | Enforcement | Automated Test Coverage |
| :--- | :--- | :--- |
| **Missing / Invalid / Expired JWT** | `401 UNAUTHORIZED` / `INVALID_TOKEN` | `auth.test.ts` |
| **Student-to-Student Case Access (IDOR)** | `403 FORBIDDEN` (`authorizeCaseAccess`) | `authorization.test.ts`, `security.test.ts` |
| **Cross-Department Access** | `403 FORBIDDEN` (`departmentId` + forwarded check) | `authorization.test.ts`, `security.test.ts` |
| **Stage Isolation (IAC / College / AVP / President)** | `403 FORBIDDEN` outside assigned `currentLevel` | `authorization.test.ts` |
| **Investigation Reports & Decisions Access** | Students blocked (`403`) from `/investigation-reports` and internal report downloads | `security.test.ts`, `document.test.ts` |
| **Role Escalation & Tampered Payloads** | `registerSchema.strict()` rejects `role`/`roleId` (`400`); `/admin/*` locked to `SYSTEM_ADMIN` (`403`) | `auth.test.ts`, `admin.test.ts`, `security.test.ts` |
| **Password & Storage Path Redaction** | `passwordHash` omitted from auth/admin responses; `storagePath` omitted from document responses | `auth.test.ts`, `admin.test.ts`, `document.test.ts` |

---

## 4. Private Storage & Short-Lived Signed Downloads

* **Private Bucket:** Evidence and investigation reports are stored in the private Supabase Storage bucket `case-documents` (`backend/src/config/supabase.ts`, `storage.service.ts`). Public URLs are never used.
* **Upload Validation:** `backend/src/middlewares/upload.ts` and `document.validator.ts` enforce size limits (10 MB) and MIME/content checks before uploading via `supabaseAdmin`.
* **Authorized Signed URLs:** `GET /api/v1/documents/:docId/download` runs `authenticate` + `authorizeDocumentAccess('docId')` **before** calling `storageService.createSignedDownloadUrl()`, which issues a **60-second** signed URL (`SIGNED_URL_EXPIRY_SECONDS = 60`). Unauthorized callers receive `403` and no signed URL is generated (`document.test.ts`, `security.test.ts`).

---

## 5. Logs & Notifications Confidentiality

* **Notifications (`backend/src/services/notification.service.ts`):** Notifications only include the case number (`DBU-COC-...`) and status summary—never grievance descriptions, evidence filenames, or investigation findings.
* **Error & Audit Logs (`errorHandler.ts`, `adminAudit.service.ts`, `storage.service.ts`):** Logs record error messages/codes and `[ADMIN_AUDIT]` action metadata without printing JWTs, passwords, `DATABASE_URL`, or case body contents.

---

## 6. Known Security Limitations & Remaining Work Before Real Student Data

1. **Supabase RLS Disabled (Architectural Dependency):**
   * Supabase Row Level Security (RLS) is **not enabled** on PostgreSQL tables. Security relies 100% on server-side Express + Prisma authorization (`authenticate`, `authorize`, `scopeGuard`).
   * **Mitigation:** Never expose `DATABASE_URL`, `DIRECT_URL`, or `SUPABASE_SERVICE_ROLE_KEY` to `frontend/` or any client-side code. Rotate keys immediately if ever exposed.
2. **Cross-Origin Cookie Setting in Production (`SameSite=Lax` vs. `None`):**
   * If `frontend` and `backend` are deployed on **different domains** (e.g., `vercel.app` and `onrender.com`), browsers may block `SameSite=Lax` cookies on cross-site `fetch` requests. Either serve both under the same parent domain/proxy or update `sameSite: 'none'` (with `secure: true`) in `auth.controller.ts` + set `CORS_ORIGIN` to the exact production frontend URL.
3. **Pre-existing `file-type` ESM Issue in Document Module:**
   * `backend/src/services/document.service.ts` and `document.validator.ts` currently fail `tsc --noEmit` and `document.validator.test.ts` due to `file-type@22.3.0` ESM `fromBuffer` import. Must be fixed by the Document squad before production release.
4. **Investigation Reports Route Scope Check:**
   * `backend/src/routes/iac-investigation.route.ts` applies `authenticate` and `authorize(...)` on `GET /cases/:id/investigation-reports`; verify `authorizeCaseAccess('id')` is also enforced for department/stage boundaries.
5. **Pre-Production Hardening Checklist (Requires PM Approval):**
   * [ ] Fix `file-type` import so `npm run typecheck` and all `document.*` tests pass in CI.
   * [ ] Configure production `CORS_ORIGIN` to the deployed HTTPS frontend origin (not `http://localhost:3000`).
   * [ ] Verify Supabase Storage bucket `case-documents` has **Public = OFF** in production Supabase project.
   * [ ] Enable automated Supabase daily database backups (`NFR-13`) and define data retention schedule (`NFR-19`).
   * [ ] PM sign-off before entering any real student grievance data.
