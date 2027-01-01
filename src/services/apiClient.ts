export interface ApiError extends Error {
  status?: number;
  code?: string;
  errors?: Record<string, string[]>;
}

const DEFAULT_TIMEOUT_MS = 20_000;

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

  const controller = !options.signal ? new AbortController() : null;
  const timer = controller
    ? globalThis.setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)
    : null;

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
      signal: options.signal ?? controller?.signal,
    });
  } catch (networkErr) {
    if (timer !== null) globalThis.clearTimeout(timer);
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
