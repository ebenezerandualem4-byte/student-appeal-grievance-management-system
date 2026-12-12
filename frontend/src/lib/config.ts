// Public, non-secret settings. Anything starting with NEXT_PUBLIC_ is copied into the
// browser bundle, so NEVER put a database password, JWT secret or Supabase service key
// in the frontend. Those belong only in backend/.env.

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1"
).replace(/\/+$/, "");

/** true = built-in mock auth (no backend). Set NEXT_PUBLIC_API_MOCK=false for the real API. */
export const USE_MOCK = process.env.NEXT_PUBLIC_API_MOCK === "true";

export const REQUEST_TIMEOUT_MS = 15_000;