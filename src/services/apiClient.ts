export interface ApiError extends Error {
  status?: number;
  code?: string;
  errors?: Record<string, string[]>;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const RETRYABLE_STATUS_CODES = new Set([502, 503, 504]);
const GET_RETRY_DELAYS_MS = [200, 500];

function isIdempotentMethod(method?: string): boolean {
  const upper = (method || 'GET').toUpperCase();
  return upper === 'GET' || upper === 'HEAD';
}

async function fetchOnce(
  url: string,
  options: RequestInit,
  headers: HeadersInit,
): Promise<Response> {
  const controller = !options.signal ? new AbortController() : null;
  const timer = controller
    ? globalThis.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)
    : null;

  try {
    return await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
      signal: options.signal ?? controller?.signal,
    });
  } catch (networkErr) {
    const isAbort =
      networkErr instanceof DOMException && networkErr.name === 'AbortError';
    const err = new Error(
      isAbort
        ? 'Request timed out. Please check your connection and try again.'
        : 'Network error: unable to reach the server. Please check your connection and try again.',
    ) as ApiError;
    err.status = 0;
    throw err;
  } finally {
    if (timer !== null) globalThis.clearTimeout(timer);
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = isFormData
    ? (options.headers ?? {})
    : {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(options.headers ?? {}),
      };

  const canRetry = !options.signal && isIdempotentMethod(options.method);
  const maxAttempts = canRetry ? GET_RETRY_DELAYS_MS.length + 1 : 1;

  let response: Response | null = null;
  let lastError: ApiError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      response = await fetchOnce(url, options, headers);
      if (
        canRetry &&
        RETRYABLE_STATUS_CODES.has(response.status) &&
        attempt < maxAttempts - 1
      ) {
        await new Promise((r) =>
          globalThis.setTimeout(r, GET_RETRY_DELAYS_MS[attempt]),
        );
        continue;
      }
      break;
    } catch (err) {
      lastError = err as ApiError;
      if (canRetry && attempt < maxAttempts - 1) {
        await new Promise((r) =>
          globalThis.setTimeout(r, GET_RETRY_DELAYS_MS[attempt]),
        );
        continue;
      }
      throw lastError;
    }
  }

  if (!response) {
    throw lastError ?? new Error('Unable to complete request.');
  }

  let data:
    | (T & {
        success?: boolean;
        message?: string;
        code?: string;
        errors?: Record<string, string[]>;
      })
    | null = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(
      data?.message ||
        (response.status >= 500
          ? 'Temporary server error. Please try again in a moment.'
          : 'Request could not be completed. Please try again.'),
    ) as ApiError;
    err.status = response.status;
    err.code = data?.code;
    err.errors = data?.errors;
    throw err;
  }

  return (data ?? {}) as T;
}
