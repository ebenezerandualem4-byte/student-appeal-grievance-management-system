import type {
  ApiErrorDetail,
  ApiErrorResponse,
  ApiSuccessResponse,
} from '@/types/auth';

const RAW_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const NORMALIZED_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '');
export const API_BASE_URL = NORMALIZED_BASE_URL.endsWith('/api/v1')
  ? NORMALIZED_BASE_URL.slice(0, -'/api/v1'.length)
  : NORMALIZED_BASE_URL;
export const API_V1_URL = `${API_BASE_URL}/api/v1`;

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /**
   * Maps backend `error.details` array to a field -> message dictionary for form inputs.
   */
  public getFieldErrors(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const detail of this.details) {
      if (detail.field && !map[detail.field]) {
        map[detail.field] = detail.message;
      }
    }
    return map;
  }
}

export interface ApiRequestOptions extends RequestInit {
  retryOnUnauthorized?: boolean;
}

let refreshInFlight: Promise<boolean> | null = null;

async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_V1_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

const SKIP_REFRESH_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
]);

/**
 * Shared fetch wrapper for all backend API requests.
 * Always includes `credentials: 'include'` so HTTP-only JWT cookies are sent.
 */
export async function apiClient<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccessResponse<T>> {
  const { retryOnUnauthorized = true, headers, body, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isFormData =
    typeof FormData !== 'undefined' && body instanceof FormData;

  const requestHeaders: HeadersInit = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };

  let response: Response;
  try {
    response = await fetch(`${API_V1_URL}${normalizedPath}`, {
      ...rest,
      body,
      credentials: 'include',
      headers: requestHeaders,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Please check your connection and try again.',
    );
  }

  if (
    response.status === 401 &&
    retryOnUnauthorized &&
    !SKIP_REFRESH_PATHS.has(normalizedPath)
  ) {
    const refreshed = await attemptTokenRefresh();
    if (refreshed) {
      return apiClient<T>(normalizedPath, {
        ...options,
        retryOnUnauthorized: false,
      });
    }
  }

  let parsed: ApiSuccessResponse<T> | ApiErrorResponse | null = null;
  try {
    parsed = (await response.json()) as
      | ApiSuccessResponse<T>
      | ApiErrorResponse;
  } catch {
    parsed = null;
  }

  if (!response.ok || !parsed || parsed.success === false) {
    const errorPayload =
      parsed && 'error' in parsed ? parsed.error : undefined;
    throw new ApiClientError(
      response.status,
      errorPayload?.code ?? 'REQUEST_FAILED',
      errorPayload?.message ??
        `Request failed with status ${response.status}`,
      errorPayload?.details ?? [],
    );
  }

  return parsed;
}
