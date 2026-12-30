import type { NextFunction, Request, Response } from 'express';

interface RateLimiterOptions {
  windowMs: number;
  limit: number;
  message: { success: false; message: string };
}

/**
 * Workers-safe in-memory rate limiter that prunes expired entries lazily on
 * incoming requests instead of starting a global-scope setInterval timer.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }

    const clientIp =
      req.ip ||
      (typeof req.headers['cf-connecting-ip'] === 'string'
        ? req.headers['cf-connecting-ip']
        : undefined) ||
      'unknown';

    const existing = hits.get(clientIp);
    if (!existing || existing.resetAt <= now) {
      hits.set(clientIp, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (existing.count >= options.limit) {
      return res.status(429).json(options.message);
    }

    existing.count += 1;
    return next();
  };
}
