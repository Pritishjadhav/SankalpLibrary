/**
 * Builds the list of allowed origins for CORS and same-origin CSRF checks,
 * supporting comma-separated values in `ALLOWED_ORIGIN` and `APP_URL`.
 * Localhost origins are only permitted outside production.
 */
export function getAllowedOrigins(extraOrigins: string[] = []): string[] {
  const isProduction = process.env.NODE_ENV === 'production';
  const rawList = [
    ...(process.env.ALLOWED_ORIGIN || '').split(','),
    ...(process.env.APP_URL || '').split(','),
    ...(process.env.RAILWAY_PUBLIC_DOMAIN
      ? [`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`]
      : []),
    ...(!isProduction
      ? [
          'http://localhost:5173',
          'http://localhost:5174',
          'http://localhost:3001',
          ...extraOrigins,
        ]
      : []),
  ];

  const normalized = new Set<string>();
  for (const item of rawList) {
    const trimmed = item.trim().replace(/\/+$/, '');
    if (trimmed) {
      normalized.add(trimmed);
    }
  }
  return Array.from(normalized);
}

/**
 * Resolves the primary public base URL for links such as password resets.
 */
export function getPrimaryAppUrl(): string {
  const fromAppUrl = process.env.APP_URL?.trim();
  if (fromAppUrl) {
    return fromAppUrl.replace(/\/+$/, '');
  }
  const firstAllowed = process.env.ALLOWED_ORIGIN?.split(',')[0]?.trim();
  if (firstAllowed) {
    return firstAllowed.replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
}
