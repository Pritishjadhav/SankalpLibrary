import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { hashToken } from '../utils/crypto';
import { getAllowedOrigins } from '../utils/origins';

export const SESSION_COOKIE_NAME = 'sankalp_session';
const SESSION_RENEWAL_THRESHOLD_MS = 12 * 60 * 60 * 1000;
const SESSION_RENEWAL_EXTENSION_MS = 24 * 60 * 60 * 1000;

export function getSessionCookieOptions(req: Request, expires?: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure:
      req.secure ||
      req.protocol === 'https' ||
      process.env.NODE_ENV === 'production',
    path: '/',
    ...(expires ? { expires } : {}),
  };
}

async function findSessionWithRetry(tokenHash: string) {
  const delays = [40, 100];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await prisma.session.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              role: true,
              isPrimaryAdmin: true,
              isActive: true,
              deletedAt: true,
              mustChangePassword: true,
              studentRegId: true,
            },
          },
        },
      });
    } catch (err) {
      lastErr = err;
      if (attempt < delays.length) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }
  throw lastErr;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: 'STUDENT' | 'ADMIN';
  isPrimaryAdmin: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  studentRegId: string | null;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
    }

    const tokenHash = hashToken(rawToken);
    const session = await findSessionWithRetry(tokenHash);

    if (
      !session ||
      session.expiresAt < new Date() ||
      !session.user.isActive ||
      session.user.deletedAt !== null
    ) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      }
      res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions(req));
      return res.status(401).json({
        success: false,
        message:
          session?.user.deletedAt !== null
            ? 'Your account is no longer active. Please register again to continue.'
            : !session?.user.isActive
              ? 'Your account has been deactivated.'
              : 'Your session has expired. Please sign in again.',
      });
    }

    // Sliding session renewal when valid session has < 12h remaining
    const remainingMs = session.expiresAt.getTime() - Date.now();
    if (remainingMs > 0 && remainingMs < SESSION_RENEWAL_THRESHOLD_MS) {
      const renewedExpiresAt = new Date(
        Date.now() + SESSION_RENEWAL_EXTENSION_MS,
      );
      await prisma.session
        .update({
          where: { id: session.id },
          data: { expiresAt: renewedExpiresAt },
        })
        .catch(() => {});
      res.cookie(
        SESSION_COOKIE_NAME,
        rawToken,
        getSessionCookieOptions(req, renewedExpiresAt),
      );
    }

    req.authUser = {
      id: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: session.user.role,
      isPrimaryAdmin: session.user.isPrimaryAdmin,
      isActive: session.user.isActive,
      mustChangePassword: session.user.mustChangePassword,
      studentRegId: session.user.studentRegId,
      sessionId: session.id,
    };

    return next();
  } catch (err) {
    console.error('[Auth Middleware] Error:', err);
    return res.status(503).json({
      success: false,
      code: 'AUTH_TEMPORARILY_UNAVAILABLE',
      message:
        'Temporary connection issue while verifying your session. Please try again.',
    });
  }
}

export function requireRole(role: 'STUDENT' | 'ADMIN') {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }
    if (!req.authUser.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account is inactive.',
      });
    }
    if (req.authUser.role !== role) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this resource.',
      });
    }
    return next();
  };
}

export function requirePrimaryAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.authUser || req.authUser.role !== 'ADMIN' || !req.authUser.isActive) {
    return res.status(403).json({
      success: false,
      message: 'Administrator access required.',
    });
  }
  if (!req.authUser.isPrimaryAdmin) {
    return res.status(403).json({
      success: false,
      message: 'Only the Primary Administrator can perform this action.',
    });
  }
  return next();
}

export function requireSameOrigin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }

  const origin = req.get('origin');
  if (!origin) {
    return next();
  }

  const host = req.get('host');
  const sameHostOrigins = host
    ? [`https://${host}`, `http://${host}`]
    : [];

  const allowed = getAllowedOrigins(sameHostOrigins);

  if (!allowed.includes(origin)) {
    return res.status(403).json({
      success: false,
      message: 'Cross-origin state-changing request rejected.',
    });
  }

  return next();
}
