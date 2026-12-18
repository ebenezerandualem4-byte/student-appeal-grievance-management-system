# System Architecture Decision & Technical Conventions

> **Project:** Student Appeal & Grievance Management System (Debre Berhan University — College of Computing, Group 1)  
> **Status:** Approved  
> **Traceability:** SRS Sections 6.2–6.3, NFR-10 (Maintainability), NFR-12 (Portability) · SDD Sections 2, 3, 5, 7, 8

---

## 1. Final Architecture Decision

The team has **officially approved a decoupled two-service architecture**:
* **`backend/` (Separate Backend Service):** **Express.js + TypeScript + Prisma ORM** following the **MVC (Model-View/JSON-Controller-Service)** pattern. All business logic, RBAC, workflow state transitions, database queries, and file storage operations live exclusively here.
* **`frontend/` (Frontend-Only Application):** **Next.js (App Router) + TypeScript + Tailwind CSS**. Handles UI rendering, client-side routing, form UX, and role-based route protection. It **never** connects directly to PostgreSQL or Supabase Storage.

---

## 2. API & Local Development Conventions

| Setting | Value | Notes |
| :--- | :--- | :--- |
| **API Base Path** | `/api/v1` | All REST endpoints are prefixed with `/api/v1` (e.g., `POST /api/v1/auth/login`). |
| **Frontend Local Port** | `http://localhost:3000` | Next.js dev server (`npm run dev` in `frontend/`). |
| **Backend Local Port** | `http://localhost:5000` | Express dev server (`npm run dev` in `backend/`). |
| **Swagger / OpenAPI UI** | `http://localhost:5000/api/docs` | Interactive API docs; raw JSON at `/api/docs.json`. |
| **Backend URL** | `BACKEND_URL=http://localhost:5000` | Used by the Next.js server-side rewrite to proxy `/api/v1/*` requests to Express. |
| **CORS Origin** | `CORS_ORIGIN=http://localhost:3000` | Configured in Express with `credentials: true` for direct API access; browser API traffic uses the same-origin frontend proxy. |

---

## 3. Authentication & Cookie Transport

* **Transport:** **HTTP-only, `Secure` (in production), `SameSite=Lax` cookies** managed by Express (`cookie-parser`). No tokens are stored in `localStorage` or `sessionStorage`. The frontend calls `/api/v1/*` on its own origin; a Next.js external rewrite proxies those requests to `BACKEND_URL` so browsers do not have to send authentication cookies cross-site.
* **Token Lifetimes:**
  * `accessToken` cookie: **15 minutes** (short-lived JWT signed with `JWT_ACCESS_SECRET`).
  * `refreshToken` cookie: **7 days** (signed with `JWT_REFRESH_SECRET`, rotated on `/api/v1/auth/refresh`).
* **Logout Behavior:** `POST /api/v1/auth/logout` clears both `accessToken` and `refreshToken` cookies (`res.clearCookie(...)` with matching cookie options).
* **Frontend Credentials:** Every request in `frontend/src/lib/apiClient.ts` MUST include `credentials: 'include'` so the browser sends HTTP-only cookies automatically to the same-origin proxy:
  ```ts
  fetch(`/api/v1${path}`, {
    ...options,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  ```

---

## 4. Database & File Storage Boundaries

* **PostgreSQL via Prisma (Server-Side Only):**
  * Hosted on **Supabase PostgreSQL**.
  * All database access goes **only** through `backend/src/config/prisma.ts` (`PrismaClient`).
  * `DATABASE_URL` (Supabase PgBouncer pooler, port `6543`) and `DIRECT_URL` (direct connection, port `5432` for `prisma migrate`) exist **only** in `backend/.env` and backend CI/CD secrets—never in `frontend/`.
  * **Record Retention & Workflow Boundaries:** Historical case records (`Document`, `InvestigationReport`, `Decision`, `CaseEscalation`, `CaseHistory`, `CourtReferral`) are protected with `onDelete: Restrict`. `Case.currentLevel` uses `CaseStage` (`INITIAL_APPEAL_COMMITTEE` through `COURT` and `CLOSED`), while `AuthorityLevel` is restricted to internal formal decision/escalation authorities (`DEPARTMENT`, `COLLEGE`, `ACADEMIC_VICE_PRESIDENT`, `PRESIDENT`). Court is an external authority (not an internal role), IAC forwarding is a workflow activity rather than a formal escalation, and recording a court outcome (`COURT_OUTCOME_RECORDED`) does not automatically close a case—only explicit closure sets `CaseStage.CLOSED` and populates `closedAt`.
  * **Reference Data & Student Profile Boundaries:** `Department` and `GrievanceCategory` include `isActive` (default `true`). `GET /api/v1/departments` is public (active departments only), `GET /api/v1/categories` requires authentication (active categories only), and `GET`/`PATCH /api/v1/users/profile` are restricted to `STUDENT` with strict allowlisted updates (`fullName`, active `departmentId`).
* **Private Supabase Storage Bucket:**
  * All student evidence and committee investigation reports are stored in a **private** Supabase Storage bucket (`case-documents`).
  * `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are **server-side only** (`backend/`).
  * Uploads go through Express (`multer` memory storage → MIME/size validation → Supabase Storage SDK).
  * Downloads use **60-second signed URLs** generated by Express (`GET /api/v1/documents/:docId/download`) only after verifying the user's RBAC permissions on the parent `Case`.

---

## 5. Standard API Response, Error & Pagination Formats

### 5.1 Success Response
```json
{
  "success": true,
  "message": "Case submitted successfully",
  "data": { "id": "...", "caseNumber": "DBU-COC-2026-0001" }
}
```

### 5.2 Validation & Error Response (NFR-18)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request payload",
    "details": [
      { "field": "departmentId", "message": "Department is required" }
    ]
  }
}
```

Validation failures, malformed JSON, and malformed resource identifiers return
`400` with the field-specific `details` array when available. Authentication and
authorization failures return `401` and `403`; missing resources return `404`;
conflicts return `409`. JSON request bodies are limited to 1 MB, and uploaded
files are limited to 10 MB (`413`). Unsupported or mismatched upload types return
`415`. Unexpected server errors return a generic `500` response; exception
messages, stack traces, credentials, and internal paths are not returned to
clients or written to application error logs.

### 5.3 Pagination Format (`GET` list endpoints)
Query parameters: `?page=1&limit=10` (defaults: `page=1`, `limit=10`, max `limit=50`).
```json
{
  "success": true,
  "data": [ ... ],
  "meta": {
    "page": 1,
    "limit": 10,
    "totalItems": 42,
    "totalPages": 5
  }
}
```

---

## 6. OpenAPI Specification Ownership

* **File:** `docs/openapi/openapi.yaml`
* **Maintainer:** Assigned OpenAPI & API Contract Maintainer (issue assignee), in coordination with each backend endpoint author.
* **Workflow:** Every PR that adds or modifies an Express route/validator must update `docs/openapi/openapi.yaml` (and keep `/api/docs` in sync).

---

## 7. Approved Repository Structure (`backend/` + `frontend/` MVC)

```text
student-appeal-grievance-management-system/
├── .github/workflows/                 # ci.yml, cd-staging.yml, cd-prod.yml
├── docs/
│   ├── architecture.md                # This approved architecture decision doc
│   ├── openapi/openapi.yaml           # Maintained OpenAPI 3.1 contract
│   └── ... (SRS & SDD PDFs)
├── backend/                           # Express.js + Prisma + TypeScript (MVC)
│   ├── prisma/                        # schema.prisma, seed.ts, migrations/
│   └── src/
│       ├── config/                    # env.ts, prisma.ts, supabase.ts, swagger.ts
│       ├── models/                    # Data access wrappers around Prisma
│       ├── controllers/               # MVC request/response handlers
│       ├── services/                  # Business logic & CaseWorkflowEngine
│       ├── routes/                    # /api/v1/* Express routers
│       ├── middlewares/               # authenticate, authorize, validate, upload, errorHandler
│       ├── validators/                # Zod schemas
│       └── utils/                     # caseNumber, jwt, password, apiError
├── frontend/                          # Next.js (App Router, TypeScript, Tailwind)
│   └── src/
│       ├── middleware.ts              # Route protection & role redirects
│       ├── app/                       # (auth), (student), (staff), (admin)
│       ├── components/                # ui/, layout/, cases/, forms/
│       ├── lib/                       # apiClient.ts (credentials: 'include'), auth.ts
│       ├── hooks/                     # useAuth.ts, useNotifications.ts
│       └── types/                     # Shared frontend TypeScript types
└── README.md
```
