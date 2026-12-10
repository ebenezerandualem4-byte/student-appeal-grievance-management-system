# Student Appeal & Grievance Management System

Student Appeal & Grievance Management System – A Debre Berhan University (College of Computing, Group 1) project for managing student appeals, complaints, grievances, investigations, escalations, and resolution processes.

## Architecture Overview

- **`backend/`**: Express.js + Prisma ORM + TypeScript (MVC Architecture)
- **`frontend/`**: Next.js (App Router) + TypeScript + Tailwind CSS (frontend-only)
- **`docs/architecture.md`**: Approved architecture decisions, auth/CORS conventions, and folder structure
- **`docs/openapi/openapi.yaml`**: OpenAPI 3.1 API specification

---

## Backend Setup (`backend/`)

### 1. Prerequisites
- Node.js 20+
- npm 10+
- Supabase project (PostgreSQL + private Storage bucket `case-documents`)

### 2. Environment Variables
Copy `backend/.env.example` to `backend/.env` and fill in your credentials (never commit `.env`):

```bash
cd backend
cp .env.example .env
```

### 3. Install Dependencies & Generate Prisma Client
```bash
cd backend
npm install
npm run prisma:generate
```

### 4. Run Locally
```bash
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
