import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma';
import { hashToken } from '../utils/crypto';

export const SESSION_COOKIE_NAME = 'sankalp_session';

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
    const session = await prisma.session.findUnique({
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
            mustChangePassword: true,
            studentRegId: true,
          },
        },
      },
    });

    if (!session || session.expiresAt < new Date() || !session.user.isActive) {
      if (session) {
        await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      }
      res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
      return res.status(401).json({
        success: false,
        message: !session?.user.isActive
          ? 'Your account has been deactivated.'
          : 'Your session has expired. Please sign in again.',
      });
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
    return res.status(500).json({
      success: false,
      message: 'Authentication check failed.',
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

  const allowed = [
    process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
    process.env.APP_URL || 'http://localhost:5173',
    ...(process.env.RAILWAY_PUBLIC_DOMAIN
      ? [`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`]
      : []),
    ...sameHostOrigins,
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3001',
  ];

  if (!allowed.includes(origin)) {
    return res.status(403).json({
      success: false,
      message: 'Cross-origin state-changing request rejected.',
    });
  }

  return next();
}
