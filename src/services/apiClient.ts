export interface ApiError extends Error {
  status?: number;
  errors?: Record<string, string[]>;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: HeadersInit = isFormData
    ? options.headers ?? {}
    : {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(options.headers ?? {}),
      };

  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  let data: (T & { success?: boolean; message?: string; errors?: Record<string, string[]> }) | null =
    null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const err = new Error(
      data?.message || 'Request could not be completed. Please try again.',
    ) as ApiError;
    err.status = response.status;
    err.errors = data?.errors;
    throw err;
  }

  return (data ?? {}) as T;
}
