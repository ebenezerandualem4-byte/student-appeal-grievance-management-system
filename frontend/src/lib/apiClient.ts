import { API_BASE_URL, REQUEST_TIMEOUT_MS } from "@/lib/config";

// Single place that talks to the Express API.
//  - sends the HTTP-only auth cookie on every request (credentials: "include")
//  - understands the standard error body: { success:false, error:{ code, message, details[] } }
//  - turns network failures and timeouts into a readable ApiError

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public status: number, // 0 = no response (network error / timeout)
    public code: string,
    message: string,
    public details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

/** The AuthProvider registers this so an expired session can be handled in one place. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  onUnauthorized = handler;
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  /** Sent as a JSON body. */
  json?: unknown;
  /** Login, register and "who am I" must not trigger the "session expired" flow on 401. */
  skipUnauthorizedHandler?: boolean;
}

function toDetails(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): ApiErrorDetail[] => {
    if (typeof item === "string") return [{ message: item }];
    if (item && typeof item === "object" && typeof (item as { message?: unknown }).message === "string") {
      const { field, path, message } = item as { field?: unknown; path?: unknown; message: string };
      const name = typeof field === "string" ? field : Array.isArray(path) ? String(path[0]) : typeof path === "string" ? path : undefined;
      return [{ field: name, message }];
    }
    return [];
  });
}

export async function apiClient<T = unknown>(
  path: string,
  { json, skipUnauthorizedHandler, headers, ...init }: ApiRequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: "include", // send and receive the HTTP-only session cookie
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : undefined,
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "AbortError";
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      timedOut
        ? "The server took too long to respond. Please try again."
        : "We couldn't reach the server. Check your connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }

  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null);

  if (!response.ok) {
    const body = (payload ?? {}) as { error?: { code?: unknown; message?: unknown; details?: unknown } };
    const code = typeof body.error?.code === "string" ? body.error.code : `HTTP_${response.status}`;
    const message =
      typeof body.error?.message === "string"
        ? body.error.message
        : "Something went wrong. Please try again.";
    if (response.status === 401 && !skipUnauthorizedHandler) onUnauthorized?.();
    throw new ApiError(response.status, code, message, toDetails(body.error?.details));
  }

  // Success bodies look like { success: true, data: ... }; hand back just the data.
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}