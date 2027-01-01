import { Router } from 'express';
import {
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  studentSignUpSchema,
} from '../../src/schemas/authSchema';
import { prisma } from '../db/prisma';
import {
  requireAuth,
  requireSameOrigin,
  SESSION_COOKIE_NAME,
} from '../middleware/auth';
import { sendPasswordResetEmail } from '../services/emailService';
import { generateStudentRegistrationId } from '../services/registrationIdService';
import {
  createNotification,
  notifyActiveAdmins,
} from '../services/notificationService';
import { readPrivateObjectBuffer } from '../services/storageService';
import { generateRandomToken, hashToken } from '../utils/crypto';
import { getPrimaryAppUrl } from '../utils/origins';
import { hashPassword, verifyPassword } from '../utils/password';
import { createRateLimiter } from '../utils/rateLimiter';

export const authRouter = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in a few minutes.',
  },
});

authRouter.post(
  '/register',
  requireSameOrigin,
  authRateLimiter,
  async (req, res) => {
    const parsed = studentSignUpSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Please check the registration fields and try again.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { fullName, email, password } = parsed.data;

    try {
      const existing = await prisma.user.findFirst({
        where: { email, deletedAt: null },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message:
            'An account with this email address already exists. Please sign in instead.',
        });
      }

      const passwordHash = await hashPassword(password);
      const studentRegId = await generateStudentRegistrationId();

      const user = await prisma.user.create({
        data: {
          fullName,
          email,
          passwordHash,
          role: 'STUDENT',
          studentRegId,
        },
        select: {
          id: true,
          studentRegId: true,
          fullName: true,
          email: true,
        },
      });

      await createNotification({
        userId: user.id,
        title: 'Registration Completed',
        message: `Welcome to Sankalp Library, ${user.fullName}! Your Student Registration ID is ${user.studentRegId}. Complete your profile to book a study seat.`,
        type: 'STUDENT_REGISTERED',
        linkUrl: '/student/profile',
        eventKey: `student-registered:${user.id}`,
      });

      await notifyActiveAdmins({
        title: 'New Student Registered',
        message: `${user.fullName} (${user.studentRegId}) has created a student account.`,
        type: 'NEW_STUDENT_REGISTERED',
        linkUrl: `/admin/students/${user.id}`,
        eventKey: `admin-student-registered:${user.id}`,
      });

      return res.status(201).json({
        success: true,
        message:
          'Account created successfully. Please sign in to complete your student profile.',
        user,
      });
    } catch (err) {
      console.error('[Auth Register] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Unable to create your account right now. Please try again.',
      });
    }
  },
);

authRouter.post(
  '/login',
  requireSameOrigin,
  authRateLimiter,
  async (req, res) => {
    const expectedRole =
      req.body?.role === 'ADMIN' ? 'ADMIN' : ('STUDENT' as const);

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address and password.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { email, password, rememberMe } = parsed.data;

    try {
      const user = await prisma.user.findFirst({
        where: { email, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });

      if (!user) {
        if (expectedRole === 'STUDENT') {
          const deletedStudent = await prisma.user.findFirst({
            where: { email, role: 'STUDENT', deletedAt: { not: null } },
            orderBy: { deletedAt: 'desc' },
          });
          if (
            deletedStudent &&
            (await verifyPassword(deletedStudent.passwordHash, password))
          ) {
            return res.status(403).json({
              success: false,
              code: 'ACCOUNT_DELETED',
              message:
                'Your account is no longer active. Please register again to continue.',
            });
          }
        }
        return res.status(401).json({
          success: false,
          message: 'Invalid email address or password.',
        });
      }

      if (user.role !== expectedRole) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email address or password.',
        });
      }

      if (!user.isActive) {
        return res.status(403).json({
          success: false,
          message: 'This account has been deactivated. Please contact the Primary Administrator.',
        });
      }

      const isValidPassword = await verifyPassword(user.passwordHash, password);
      if (!isValidPassword) {
        return res.status(401).json({
          success: false,
          message: 'Invalid email address or password.',
        });
      }

      const rawToken = generateRandomToken(32);
      const tokenHash = hashToken(rawToken);
      const ttlMs = rememberMe
        ? 30 * 24 * 60 * 60 * 1000
        : 24 * 60 * 60 * 1000;
      const expiresAt = new Date(Date.now() + ttlMs);

      await prisma.$transaction([
        prisma.session.create({
          data: {
            userId: user.id,
            tokenHash,
            expiresAt,
            userAgent: req.get('user-agent')?.slice(0, 250) ?? null,
            ipAddress: req.ip ?? null,
          },
        }),
        prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        }),
        ...(user.role === 'ADMIN'
          ? [
              prisma.auditLog.create({
                data: {
                  actorUserId: user.id,
                  targetUserId: user.id,
                  action: 'ADMIN_LOGIN',
                  resourceType: 'User',
                  resourceId: user.id,
                  ipAddress: req.ip ?? null,
                },
              }),
            ]
          : []),
      ]);

      res.setHeader('Cache-Control', 'private, no-store, max-age=0');
      res.cookie(SESSION_COOKIE_NAME, rawToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure:
          req.secure ||
          req.protocol === 'https' ||
          process.env.NODE_ENV === 'production',
        expires: expiresAt,
        path: '/',
      });

      return res.status(200).json({
        success: true,
        message: 'Signed in successfully.',
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          isPrimaryAdmin: user.isPrimaryAdmin,
          mustChangePassword: user.mustChangePassword,
          studentRegId: user.studentRegId,
        },
      });
    } catch (err) {
      console.error('[Auth Login] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Sign in failed. Please try again.',
      });
    }
  },
);

authRouter.post('/logout', requireSameOrigin, async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (rawToken && typeof rawToken === 'string') {
      await prisma.session
        .deleteMany({ where: { tokenHash: hashToken(rawToken) } })
        .catch(() => {});
    }
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    console.error('[Auth Logout] Error:', err);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return res.json({ success: true, message: 'Logged out.' });
  }
});

authRouter.get('/me', requireAuth, async (req, res) => {
  try {
    const authUser = req.authUser!;
    const user = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: {
        id: true,
        studentRegId: true,
        fullName: true,
        email: true,
        role: true,
        isPrimaryAdmin: true,
        mustChangePassword: true,
        createdAt: true,
        studentProfile: {
          select: {
            completionPercentage: true,
            isComplete: true,
            preparingFor: true,
            highestEducation: true,
            mobileNumber: true,
            updatedAt: true,
          },
        },
        documents: {
          where: { kind: 'PHOTO' },
          select: {
            storageKey: true,
            mimeType: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Account not found.',
      });
    }

    const photoDoc = user.documents[0];
    const photoUrl = photoDoc
      ? `/api/auth/me/photo?v=${encodeURIComponent(String(photoDoc.updatedAt.getTime()))}`
      : null;

    return res.json({
      success: true,
      user: {
        id: user.id,
        studentRegId: user.studentRegId,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        isPrimaryAdmin: user.isPrimaryAdmin,
        mustChangePassword: user.mustChangePassword,
        createdAt: user.createdAt,
        photoUrl,
        profileSummary: user.studentProfile,
      },
    });
  } catch (err) {
    console.error('[Auth Me] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not load account information.',
    });
  }
});

authRouter.get('/me/photo', requireAuth, async (req, res) => {
  try {
    const doc = await prisma.studentDocument.findFirst({
      where: { userId: req.authUser!.id, kind: 'PHOTO' },
      select: { storageKey: true, mimeType: true },
    });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Profile photograph not found.',
      });
    }

    const buffer = await readPrivateObjectBuffer(doc.storageKey);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch {
    return res.status(404).json({
      success: false,
      message: 'Profile photograph unavailable.',
    });
  }
});

authRouter.post(
  '/forgot-password',
  requireSameOrigin,
  authRateLimiter,
  async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid email address.',
      });
    }

    const { email } = parsed.data;
    const genericMessage =
      'If an account exists for that email address, a password reset link has been sent.';

    try {
      const user = await prisma.user.findFirst({
        where: { email, deletedAt: null, isActive: true },
      });
      if (!user) {
        return res.status(200).json({
          success: true,
          message: genericMessage,
        });
      }

      const rawToken = generateRandomToken(32);
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      const appUrl = getPrimaryAppUrl();
      const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

      try {
        await sendPasswordResetEmail({
          toEmail: user.email,
          fullName: user.fullName,
          resetUrl,
        });
      } catch (mailErr) {
        console.error('[Password Reset Email] Delivery failed:', mailErr);
        return res.status(503).json({
          success: false,
          message:
            'Email delivery is not configured on this server. Please configure SMTP credentials in .env to send password reset emails.',
        });
      }

      return res.status(200).json({
        success: true,
        message: genericMessage,
      });
    } catch (err) {
      console.error('[Forgot Password] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Unable to process password reset request.',
      });
    }
  },
);

authRouter.post(
  '/reset-password',
  requireSameOrigin,
  authRateLimiter,
  async (req, res) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Please check your new password and try again.',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { token, password } = parsed.data;

    try {
      const tokenHash = hashToken(token);
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            select: { deletedAt: true, isActive: true },
          },
        },
      });

      if (
        !record ||
        record.usedAt ||
        record.expiresAt < new Date() ||
        record.user.deletedAt !== null ||
        !record.user.isActive
      ) {
        return res.status(400).json({
          success: false,
          message:
            'This password reset link is invalid or has expired. Please request a new one.',
        });
      }

      const passwordHash = await hashPassword(password);

      await prisma.$transaction([
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash },
        }),
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
        prisma.session.deleteMany({
          where: { userId: record.userId },
        }),
      ]);

      return res.status(200).json({
        success: true,
        message:
          'Your password has been updated. You can now sign in with your new password.',
      });
    } catch (err) {
      console.error('[Reset Password] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Unable to reset password right now.',
      });
    }
  },
);
