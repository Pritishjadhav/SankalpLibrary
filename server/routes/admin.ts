import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { strongPasswordSchema } from '../../src/schemas/authSchema';
import { prisma } from '../db/prisma';
import { calculateProfileCompletionDetailed } from '../services/profileCompletionService';
import {
  requireAuth,
  requirePrimaryAdmin,
  requireRole,
  requireSameOrigin,
} from '../middleware/auth';
import { notifyActiveAdmins } from '../services/notificationService';
import {
  deletePrivateObject,
  getSignedObjectUrl,
  readPrivateObjectBuffer,
  storePrivateObject,
  validateMagicBytes,
} from '../services/storageService';
import { generateRandomToken } from '../utils/crypto';
import { buildDocumentDownloadFilename } from '../utils/filename';
import { hashPassword, verifyPassword } from '../utils/password';

const adminPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const ADMIN_PHOTO_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const adminRouter = Router();

async function withD1Retry<T>(fn: () => Promise<T>): Promise<T> {
  const delays = [40, 100];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < delays.length) {
        await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
      }
    }
  }
  throw lastErr;
}

adminRouter.use(requireAuth, requireRole('ADMIN'), requireSameOrigin);

adminRouter.use((req, res, next) => {
  if (
    req.authUser?.mustChangePassword &&
    req.path !== '/profile' &&
    req.path !== '/change-password'
  ) {
    return res.status(403).json({
      success: false,
      code: 'MUST_CHANGE_PASSWORD',
      message:
        'You must change your initial password before accessing the Admin Dashboard.',
    });
  }
  return next();
});

adminRouter.get('/profile', async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.authUser!.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isPrimaryAdmin: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const auditCount = await prisma.auditLog.count({
      where: { actorUserId: req.authUser!.id },
    });
    return res.json({ success: true, admin: user, auditCount });
  } catch (err) {
    console.error('[Admin Profile] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not load administrator profile.',
    });
  }
});

adminRouter.post(
  '/profile/photo',
  adminPhotoUpload.single('file'),
  async (req, res) => {
    const file = req.file;
    if (!file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a profile photograph to upload.',
      });
    }

    const ext = ADMIN_PHOTO_MIME_EXT[file.mimetype];
    if (!ext || !validateMagicBytes(file.buffer, file.mimetype)) {
      return res.status(400).json({
        success: false,
        message:
          'Profile photo must be a valid JPG, JPEG, PNG, or WebP image (max 5 MB).',
      });
    }

    const userId = req.authUser!.id;
    try {
      const existing = await prisma.studentDocument.findUnique({
        where: { userId_kind: { userId, kind: 'PHOTO' } },
      });

      const storageKey = await storePrivateObject({
        userId,
        kind: 'PHOTO',
        extension: ext,
        buffer: file.buffer,
        mimeType: file.mimetype,
      });

      const doc = await prisma.studentDocument.upsert({
        where: { userId_kind: { userId, kind: 'PHOTO' } },
        update: {
          storageKey,
          originalName: file.originalname.slice(0, 180),
          mimeType: file.mimetype,
          sizeBytes: file.size,
        },
        create: {
          userId,
          kind: 'PHOTO',
          storageKey,
          originalName: file.originalname.slice(0, 180),
          mimeType: file.mimetype,
          sizeBytes: file.size,
        },
      });

      if (existing && existing.storageKey !== storageKey) {
        await deletePrivateObject(existing.storageKey);
      }

      const photoUrl = `/api/auth/me/photo?v=${encodeURIComponent(String(doc.updatedAt.getTime()))}`;
      return res.status(200).json({
        success: true,
        message: 'Profile photograph updated successfully.',
        photoUrl,
      });
    } catch (err) {
      console.error('[Admin Photo Upload] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to upload profile photograph.',
      });
    }
  },
);

adminRouter.delete('/profile/photo', async (req, res) => {
  const userId = req.authUser!.id;
  try {
    const existing = await prisma.studentDocument.findUnique({
      where: { userId_kind: { userId, kind: 'PHOTO' } },
    });
    if (existing) {
      await prisma.studentDocument.delete({ where: { id: existing.id } });
      await deletePrivateObject(existing.storageKey);
    }
    return res.json({
      success: true,
      message: 'Profile photograph removed.',
    });
  } catch (err) {
    console.error('[Admin Photo Delete] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to remove profile photograph.',
    });
  }
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Please enter your current password.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

adminRouter.post('/change-password', async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Please check the password fields and try again.',
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { currentPassword, newPassword } = parsed.data;
  try {
    const admin = await prisma.user.findUnique({
      where: { id: req.authUser!.id },
    });
    if (!admin) {
      return res.status(404).json({
        success: false,
        message: 'Administrator account not found.',
      });
    }

    const valid = await verifyPassword(admin.passwordHash, currentPassword);
    if (!valid) {
      return res.status(400).json({
        success: false,
        message: 'Current password is incorrect.',
      });
    }

    const passwordHash = await hashPassword(newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: admin.id },
        data: { passwordHash, mustChangePassword: false },
      }),
      prisma.session.deleteMany({
        where: {
          userId: admin.id,
          id: { not: req.authUser!.sessionId },
        },
      }),
      prisma.auditLog.create({
        data: {
          actorUserId: admin.id,
          targetUserId: admin.id,
          action: 'ADMIN_PASSWORD_CHANGED',
          resourceType: 'User',
          resourceId: admin.id,
          ipAddress: req.ip ?? null,
        },
      }),
    ]);

    return res.json({
      success: true,
      message: 'Administrator password updated successfully.',
    });
  } catch (err) {
    console.error('[Admin Change Password] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to update password right now.',
    });
  }
});

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'Administrator';
  const parts = local
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Administrator';
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
}

const addAdminSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Please enter an email address.')
    .email('Please enter a valid email address.')
    .max(150),
});

adminRouter.get('/admins', async (req, res) => {
  try {
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Record<string, unknown> = {
      role: 'ADMIN',
    };

    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { email: { contains: search } },
      ];
    }

    const admins = await prisma.user.findMany({
      where,
      orderBy: [{ isPrimaryAdmin: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isPrimaryAdmin: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });

    return res.json({ success: true, admins });
  } catch (err) {
    console.error('[Admin List Admins] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load administrator accounts.',
    });
  }
});

adminRouter.post('/admins', requirePrimaryAdmin, async (req, res) => {
  const parsed = addAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Please enter a valid email address.',
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const { email } = parsed.data;

  try {
    const existing = await prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: { id: true, role: true },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message:
          existing.role === 'STUDENT'
            ? 'This email belongs to an existing student account and cannot be converted into an administrator.'
            : 'An administrator account with this email address already exists.',
      });
    }

    // In local development, initial password matches the email for testing;
    // in production, generate a high-entropy random temporary password.
    const initialPassword =
      process.env.NODE_ENV === 'production'
        ? generateRandomToken(16)
        : email;

    const passwordHash = await hashPassword(initialPassword);

    const fullName = deriveNameFromEmail(email);

    const created = await prisma.$transaction(async (tx) => {
      const admin = await tx.user.create({
        data: {
          email,
          fullName,
          passwordHash,
          role: 'ADMIN',
          isPrimaryAdmin: false,
          isActive: true,
          mustChangePassword: true,
          createdById: req.authUser!.id,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          isPrimaryAdmin: true,
          isActive: true,
          mustChangePassword: true,
          lastLoginAt: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          targetUserId: admin.id,
          action: 'CREATE_ADMIN',
          resourceType: 'User',
          resourceId: admin.id,
          metadata: { email: admin.email },
          ipAddress: req.ip ?? null,
        },
      });

      return admin;
    });

    await notifyActiveAdmins({
      title: 'New Administrator Added',
      message: `${created.fullName} (${created.email}) was added as an administrator.`,
      type: 'ADMIN_ADDED',
      linkUrl: '/admin/admins',
      relatedRecordId: created.id,
      eventKey: `admin-added:${created.id}`,
    });

    return res.status(201).json({
      success: true,
      message: `Administrator account created for ${created.email}.`,
      admin: created,
    });
  } catch (err) {
    console.error('[Admin Create Admin] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to create administrator account.',
    });
  }
});

adminRouter.delete(
  '/admins/:adminId',
  requirePrimaryAdmin,
  async (req, res) => {
    const targetId = String(req.params.adminId);
    try {
      const target = await prisma.user.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          email: true,
          role: true,
          isPrimaryAdmin: true,
          isActive: true,
        },
      });

      if (!target || target.role !== 'ADMIN') {
        return res.status(404).json({
          success: false,
          message: 'Administrator account not found.',
        });
      }

      if (target.isPrimaryAdmin || target.id === req.authUser!.id) {
        return res.status(403).json({
          success: false,
          message: 'The Primary Administrator account cannot be removed.',
        });
      }

      if (!target.isActive) {
        return res.status(400).json({
          success: false,
          message: 'This administrator account is already inactive.',
        });
      }

      await prisma.$transaction([
        prisma.user.update({
          where: { id: target.id },
          data: { isActive: false },
        }),
        prisma.session.deleteMany({
          where: { userId: target.id },
        }),
        prisma.auditLog.create({
          data: {
            actorUserId: req.authUser!.id,
            targetUserId: target.id,
            action: 'REMOVE_ADMIN',
            resourceType: 'User',
            resourceId: target.id,
            metadata: { email: target.email },
            ipAddress: req.ip ?? null,
          },
        }),
      ]);

      await notifyActiveAdmins({
        title: 'Administrator Removed',
        message: `Administrator access for ${target.email} was revoked.`,
        type: 'ADMIN_REMOVED',
        linkUrl: '/admin/admins',
        relatedRecordId: target.id,
        eventKey: `admin-removed:${target.id}`,
      });

      return res.json({
        success: true,
        message: `Administrator access has been revoked for ${target.email}.`,
      });
    } catch (err) {
      console.error('[Admin Remove Admin] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Unable to remove administrator account.',
      });
    }
  },
);

adminRouter.get('/stats', async (_req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      totalStudents,
      completedProfiles,
      maleStudents,
      femaleStudents,
      otherGenderStudents,
      newRegistrationsThisMonth,
      recentUsers,
    ] = await Promise.all([
      prisma.user.count({ where: { role: 'STUDENT', deletedAt: null } }),
      prisma.studentProfile.count({
        where: { isComplete: true, user: { deletedAt: null } },
      }),
      prisma.studentProfile.count({
        where: { gender: 'Male', user: { deletedAt: null } },
      }),
      prisma.studentProfile.count({
        where: { gender: 'Female', user: { deletedAt: null } },
      }),
      prisma.studentProfile.count({
        where: {
          gender: { in: ['Other', 'Prefer not to say'] },
          user: { deletedAt: null },
        },
      }),
      prisma.user.count({
        where: {
          role: 'STUDENT',
          deletedAt: null,
          createdAt: { gte: startOfMonth },
        },
      }),
      prisma.user.findMany({
        where: { role: 'STUDENT', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          studentRegId: true,
          fullName: true,
          email: true,
          createdAt: true,
          studentProfile: {
            select: {
              gender: true,
              preparingFor: true,
              highestEducation: true,
              isComplete: true,
              completionPercentage: true,
            },
          },
          documents: {
            where: { kind: 'PHOTO' },
            select: {
              storageKey: true,
              mimeType: true,
            },
          },
        },
      }),
    ]);

    const incompleteProfiles = Math.max(0, totalStudents - completedProfiles);

    const recentRegistrations = await Promise.all(
      recentUsers.map(async (u) => {
        const photo = u.documents[0];
        const photoUrl = photo
          ? await getSignedObjectUrl(photo.storageKey, photo.mimeType, 300)
          : null;
        return {
          id: u.id,
          studentRegId: u.studentRegId,
          fullName: u.fullName,
          email: u.email,
          createdAt: u.createdAt,
          photoUrl,
          gender: u.studentProfile?.gender ?? null,
          preparingFor: u.studentProfile?.preparingFor ?? null,
          highestEducation: u.studentProfile?.highestEducation ?? null,
          isComplete: u.studentProfile?.isComplete ?? false,
          completionPercentage: u.studentProfile?.completionPercentage ?? 0,
        };
      }),
    );

    return res.json({
      success: true,
      stats: {
        totalStudents,
        completedProfiles,
        incompleteProfiles,
        maleStudents,
        femaleStudents,
        otherGenderStudents,
        newRegistrationsThisMonth,
      },
      recentRegistrations,
    });
  } catch (err) {
    console.error('[Admin Stats] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load dashboard statistics.',
    });
  }
});

adminRouter.get('/students', async (req, res) => {
  try {
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const gender =
      typeof req.query.gender === 'string' ? req.query.gender.trim() : '';
    const preparingFor =
      typeof req.query.preparingFor === 'string'
        ? req.query.preparingFor.trim()
        : '';
    const highestEducation =
      typeof req.query.highestEducation === 'string'
        ? req.query.highestEducation.trim()
        : '';
    const status =
      typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const fromDate =
      typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : '';
    const toDate =
      typeof req.query.toDate === 'string' ? req.query.toDate.trim() : '';

    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 10)));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      role: 'STUDENT',
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { email: { contains: search } },
        { studentRegId: { contains: search } },
        {
          studentProfile: {
            mobileNumber: { contains: search },
          },
        },
      ];
    }

    if (fromDate || toDate) {
      const createdAt: Record<string, Date> = {};
      if (fromDate) {
        const d = new Date(`${fromDate}T00:00:00.000Z`);
        if (!Number.isNaN(d.getTime())) createdAt.gte = d;
      }
      if (toDate) {
        const d = new Date(`${toDate}T23:59:59.999Z`);
        if (!Number.isNaN(d.getTime())) createdAt.lte = d;
      }
      if (Object.keys(createdAt).length > 0) {
        where.createdAt = createdAt;
      }
    }

    const andConditions: Record<string, unknown>[] = [];
    const profileFilters: Record<string, unknown> = {};
    if (gender) profileFilters.gender = gender;
    if (preparingFor) profileFilters.preparingFor = preparingFor;
    if (highestEducation) profileFilters.highestEducation = highestEducation;

    if (status === 'complete') {
      profileFilters.isComplete = true;
    } else if (status === 'incomplete') {
      andConditions.push({
        OR: [
          { studentProfile: { is: null } },
          { studentProfile: { is: { isComplete: false } } },
        ],
      });
    }

    if (Object.keys(profileFilters).length > 0) {
      andConditions.push({ studentProfile: { is: profileFilters } });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const total = await withD1Retry(() => prisma.user.count({ where }));
    const users = await withD1Retry(() =>
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          studentRegId: true,
          fullName: true,
          email: true,
          createdAt: true,
          studentProfile: {
            select: {
              gender: true,
              mobileNumber: true,
              preparingFor: true,
              preparingForOther: true,
              highestEducation: true,
              highestEducationOther: true,
              isComplete: true,
              completionPercentage: true,
            },
          },
          documents: {
            where: { kind: 'PHOTO' },
            select: {
              storageKey: true,
              mimeType: true,
            },
            take: 1,
          },
        },
      }),
    );

    const students = await Promise.all(
      users.map(async (u) => {
        const photo = u.documents[0];
        let photoUrl: string | null = null;
        if (photo?.storageKey && photo?.mimeType) {
          try {
            photoUrl = await getSignedObjectUrl(
              photo.storageKey,
              photo.mimeType,
              300,
            );
          } catch (photoErr) {
            console.warn(
              `[Admin List Students] Photo URL skipped for ${u.id}:`,
              photoErr,
            );
            photoUrl = null;
          }
        }
        return {
          id: u.id,
          studentRegId: u.studentRegId,
          fullName: u.fullName,
          email: u.email,
          createdAt: u.createdAt,
          photoUrl,
          gender: u.studentProfile?.gender ?? '—',
          mobileNumber: u.studentProfile?.mobileNumber ?? '—',
          preparingFor:
            u.studentProfile?.preparingForOther ||
            u.studentProfile?.preparingFor ||
            '—',
          education:
            u.studentProfile?.highestEducationOther ||
            u.studentProfile?.highestEducation ||
            '—',
          isComplete: u.studentProfile?.isComplete ?? false,
          completionPercentage: u.studentProfile?.completionPercentage ?? 0,
        };
      }),
    );

    return res.json({
      success: true,
      students,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    console.error('[Admin List Students] Error:', err);
    return res.status(503).json({
      success: false,
      message: 'Unable to load student records. Please try again.',
    });
  }
});

adminRouter.get('/students/:id', async (req, res) => {
  try {
    const student = await prisma.user.findFirst({
      where: { id: req.params.id, role: 'STUDENT' },
      select: {
        id: true,
        studentRegId: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        studentProfile: true,
        documents: {
          select: {
            id: true,
            kind: true,
            idProofType: true,
            idProofName: true,
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            storageKey: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        bookings: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            bookingCode: true,
            bookingStatus: true,
            paymentStatus: true,
            startDate: true,
            endDate: true,
            confirmedAt: true,
            hall: { select: { id: true, code: true, name: true } },
            seat: { select: { id: true, seatNumber: true, rowIndex: true } },
            timeSlot: { select: { name: true } },
            plan: { select: { name: true } },
          },
        },
        memberships: {
          orderBy: { startDate: 'desc' },
          take: 5,
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            hall: { select: { code: true, name: true } },
            seat: { select: { seatNumber: true } },
            plan: { select: { name: true } },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 15,
          select: {
            id: true,
            method: true,
            status: true,
            amountPaise: true,
            receiptNumber: true,
            transactionRef: true,
            cashReceiptNo: true,
            createdAt: true,
            verifiedAt: true,
            booking: { select: { bookingCode: true } },
          },
        },
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found.',
      });
    }

    const photoDoc = student.documents.find((d) => d.kind === 'PHOTO');
    const photoUrl = photoDoc
      ? await getSignedObjectUrl(photoDoc.storageKey, photoDoc.mimeType, 300)
      : null;

    const idFrontDoc = student.documents.find((d) => d.kind === 'ID_FRONT');
    const idBackDoc = student.documents.find((d) => d.kind === 'ID_BACK');
    const resolvedIdProofType =
      student.studentProfile?.idProofType ?? idFrontDoc?.idProofType ?? null;
    const isPanCard = resolvedIdProofType === 'PAN Card';
    const kinds = new Set(student.documents.map((d) => d.kind));
    const completion = student.studentProfile
      ? calculateProfileCompletionDetailed({
          ...student.studentProfile,
          hasPhoto: kinds.has('PHOTO'),
          hasIdFront: kinds.has('ID_FRONT'),
          hasIdBack: kinds.has('ID_BACK'),
        })
      : calculateProfileCompletionDetailed({
          hasPhoto: kinds.has('PHOTO'),
          hasIdFront: kinds.has('ID_FRONT'),
          hasIdBack: kinds.has('ID_BACK'),
        });

    return res.json({
      success: true,
      student: {
        id: student.id,
        studentRegId: student.studentRegId,
        fullName: student.fullName,
        email: student.email,
        isActive: student.isActive,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt,
        bookings: student.bookings,
        memberships: student.memberships,
        payments: student.payments,
        photoUrl,
        photoDoc: photoDoc
          ? {
              id: photoDoc.id,
              originalName: photoDoc.originalName,
              mimeType: photoDoc.mimeType,
              sizeBytes: photoDoc.sizeBytes,
              updatedAt: photoDoc.updatedAt,
            }
          : null,
        profile: student.studentProfile,
        completion,
        identityDocuments: {
          idProofType: resolvedIdProofType,
          detectedIdProofType: student.studentProfile?.detectedIdProofType ?? null,
          idProofName:
            student.studentProfile?.idProofName ?? idFrontDoc?.idProofName ?? null,
          idDetectionStatus: student.studentProfile?.idDetectionStatus ?? null,
          idOcrStatus: student.studentProfile?.idOcrStatus ?? null,
          idConfirmedByStudent: Boolean(
            student.studentProfile?.idConfirmedByStudent,
          ),
          front: idFrontDoc
            ? {
                id: idFrontDoc.id,
                originalName: idFrontDoc.originalName,
                mimeType: idFrontDoc.mimeType,
                sizeBytes: idFrontDoc.sizeBytes,
                updatedAt: idFrontDoc.updatedAt,
              }
            : null,
          back:
            !isPanCard && idBackDoc
              ? {
                  id: idBackDoc.id,
                  originalName: idBackDoc.originalName,
                  mimeType: idBackDoc.mimeType,
                  sizeBytes: idBackDoc.sizeBytes,
                  updatedAt: idBackDoc.updatedAt,
                }
              : null,
        },
      },
    });
  } catch (err) {
    console.error('[Admin View Student] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load student profile.',
    });
  }
});

adminRouter.post('/students/:id/documents/:docId/reveal', async (req, res) => {
  try {
    const doc = await prisma.studentDocument.findFirst({
      where: {
        id: req.params.docId,
        userId: req.params.id,
      },
      include: {
        user: {
          select: {
            fullName: true,
            studentProfile: { select: { fullName: true, idProofType: true } },
          },
        },
      },
    });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    await prisma.auditLog.create({
      data: {
        actorUserId: req.authUser!.id,
        targetUserId: req.params.id,
        action: 'VIEW_DOCUMENT',
        resourceType: 'StudentDocument',
        resourceId: doc.id,
        metadata: {
          kind: doc.kind,
          idProofType:
            doc.user.studentProfile?.idProofType ?? doc.idProofType ?? null,
        },
        ipAddress: req.ip ?? null,
      },
    });

    const version = encodeURIComponent(String(doc.updatedAt.getTime()));
    const viewUrl = `/api/admin/students/${req.params.id}/documents/${doc.id}/view?v=${version}`;

    const downloadFilename = buildDocumentDownloadFilename({
      studentName: doc.user.studentProfile?.fullName || doc.user.fullName,
      kind: doc.kind,
      idProofType:
        doc.user.studentProfile?.idProofType ?? doc.idProofType ?? null,
      mimeType: doc.mimeType,
      originalName: doc.originalName,
    });

    return res.json({
      success: true,
      url: viewUrl,
      mimeType: doc.mimeType,
      originalName: doc.originalName,
      downloadFilename,
    });
  } catch (err) {
    console.error('[Admin Reveal Document] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to generate secure document link.',
    });
  }
});

adminRouter.get('/students/:id/documents/:docId/view', async (req, res) => {
  try {
    const doc = await prisma.studentDocument.findFirst({
      where: {
        id: req.params.docId,
        userId: req.params.id,
      },
    });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    const buffer = await readPrivateObjectBuffer(doc.storageKey);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch (err) {
    console.error('[Admin View Document] Error:', err);
    return res.status(404).json({
      success: false,
      message: 'Document file unavailable in storage.',
    });
  }
});

adminRouter.get('/students/:id/documents/:docId/download', async (req, res) => {
  try {
    const doc = await prisma.studentDocument.findFirst({
      where: {
        id: req.params.docId,
        userId: req.params.id,
      },
      include: {
        user: {
          select: {
            fullName: true,
            studentProfile: { select: { fullName: true, idProofType: true } },
          },
        },
      },
    });

    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    const buffer = await readPrivateObjectBuffer(doc.storageKey);

    const filename = buildDocumentDownloadFilename({
      studentName: doc.user.studentProfile?.fullName || doc.user.fullName,
      kind: doc.kind,
      idProofType:
        doc.user.studentProfile?.idProofType ?? doc.idProofType ?? null,
      mimeType: doc.mimeType,
      originalName: doc.originalName,
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.authUser!.id,
        targetUserId: req.params.id,
        action: 'DOWNLOAD_DOCUMENT',
        resourceType: 'StudentDocument',
        resourceId: doc.id,
        metadata: {
          kind: doc.kind,
          idProofType:
            doc.user.studentProfile?.idProofType ?? doc.idProofType ?? null,
          filename,
        },
        ipAddress: req.ip ?? null,
      },
    });

    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch (err) {
    console.error('[Admin Download Document] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to download document right now.',
    });
  }
});

adminRouter.get('/students/:id/delete-preview', async (req, res) => {
  try {
    const student = await prisma.user.findFirst({
      where: { id: req.params.id, role: 'STUDENT', deletedAt: null },
      select: {
        id: true,
        studentRegId: true,
        fullName: true,
        email: true,
        documents: {
          where: { kind: 'PHOTO' },
          select: { storageKey: true, mimeType: true },
          take: 1,
        },
        bookings: {
          where: {
            bookingStatus: {
              in: [
                'CONFIRMED',
                'PAYMENT_UNDER_REVIEW',
                'CHECKOUT_HOLD',
                'ADDITIONAL_INFO_REQUIRED',
              ],
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            bookingCode: true,
            bookingStatus: true,
            hall: { select: { code: true, name: true } },
            seat: { select: { seatNumber: true } },
          },
        },
        memberships: {
          where: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] } },
          orderBy: { startDate: 'desc' },
          take: 1,
          select: { status: true, plan: { select: { name: true } } },
        },
        payments: {
          where: {
            status: { in: ['UNPAID', 'PROOF_SUBMITTED', 'UNDER_VERIFICATION'] },
          },
          select: { amountPaise: true },
        },
        depositTransactions: {
          where: { status: 'COLLECTED' },
          select: { amountPaise: true },
        },
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student account not found or already deleted.',
      });
    }

    const photo = student.documents[0];
    const photoUrl = photo
      ? await getSignedObjectUrl(photo.storageKey, photo.mimeType, 180)
      : null;

    const activeBooking = student.bookings[0] ?? null;
    const activeMembership = student.memberships[0] ?? null;
    const pendingPaymentsPaise = student.payments.reduce(
      (sum, p) => sum + p.amountPaise,
      0,
    );
    const heldDepositsPaise = student.depositTransactions.reduce(
      (sum, d) => sum + d.amountPaise,
      0,
    );

    const blockingReasons: string[] = [];
    if (activeMembership) {
      blockingReasons.push(
        `Active membership (${activeMembership.plan.name}) must be cancelled or completed first.`,
      );
    }
    if (student.payments.length > 0) {
      blockingReasons.push(
        `${student.payments.length} pending payment(s) must be resolved before deletion.`,
      );
    }
    if (heldDepositsPaise > 0) {
      blockingReasons.push(
        `Held refundable deposit of ₹${(heldDepositsPaise / 100).toLocaleString('en-IN')} must be refunded or settled first.`,
      );
    }

    return res.json({
      success: true,
      preview: {
        id: student.id,
        fullName: student.fullName,
        studentRegId: student.studentRegId,
        email: student.email,
        photoUrl,
        allocatedHall: activeBooking
          ? `${activeBooking.hall.code} — ${activeBooking.hall.name}`
          : null,
        allocatedCabin: activeBooking?.seat.seatNumber ?? null,
        bookingStatus: activeBooking?.bookingStatus ?? null,
        activeMembershipStatus: activeMembership
          ? `${activeMembership.status.replace(/_/g, ' ')} (${activeMembership.plan.name})`
          : 'None',
        pendingPaymentsCount: student.payments.length,
        pendingPaymentsPaise,
        heldDepositsPaise,
        canDelete: blockingReasons.length === 0,
        blockingReasons,
      },
    });
  } catch (err) {
    console.error('[Admin Delete Student Preview] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load student deletion summary.',
    });
  }
});

const deleteStudentSchema = z.object({
  confirmation: z.string().trim(),
  reason: z.string().trim().max(400).optional(),
});

adminRouter.delete('/students/:id', async (req, res) => {
  const parsed = deleteStudentSchema.safeParse(req.body ?? {});
  if (!parsed.success || parsed.data.confirmation !== 'DELETE') {
    return res.status(400).json({
      success: false,
      message: 'Please type DELETE to confirm student account deletion.',
    });
  }

  const targetId = String(req.params.id);
  const reason =
    parsed.data.reason && parsed.data.reason.length > 0
      ? parsed.data.reason
      : 'Deleted by Administrator';
  const now = new Date();

  try {
    const target = await prisma.user.findFirst({
      where: { id: targetId, role: 'STUDENT' },
      select: {
        id: true,
        fullName: true,
        email: true,
        studentRegId: true,
        deletedAt: true,
        memberships: {
          where: { status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] } },
          select: { id: true, status: true },
          take: 1,
        },
        payments: {
          where: {
            status: { in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'] },
          },
          select: { id: true },
          take: 1,
        },
        depositTransactions: {
          where: { status: 'COLLECTED' },
          select: { amountPaise: true },
        },
      },
    });

    if (!target || target.deletedAt) {
      return res.status(404).json({
        success: false,
        message: 'Student account not found or already deleted.',
      });
    }

    const heldDepositPaise = target.depositTransactions.reduce(
      (s, d) => s + d.amountPaise,
      0,
    );
    if (
      target.memberships.length > 0 ||
      target.payments.length > 0 ||
      heldDepositPaise > 0
    ) {
      return res.status(409).json({
        success: false,
        message:
          'Resolve active memberships, pending payment verifications, and held refundable deposits before deleting this student account.',
      });
    }

    const deletedAtIst = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(now);

    await prisma.$transaction(async (tx) => {
      // 1. Soft-delete user & revoke login access (preserving all historical financial records)
      await tx.user.update({
        where: { id: target.id },
        data: {
          isActive: false,
          deletedAt: now,
          deletedById: req.authUser!.id,
          deletionReason: reason,
        },
      });

      // 2. Invalidate all active sessions & password reset tokens
      await tx.session.deleteMany({
        where: { userId: target.id },
      });
      await tx.passwordResetToken.deleteMany({
        where: { userId: target.id },
      });

      // 3. Release any temporary unpaid checkout holds without cancelling historical paid records
      const holdBookings = await tx.booking.findMany({
        where: {
          studentId: target.id,
          bookingStatus: { in: ['DRAFT', 'CHECKOUT_HOLD'] },
        },
        select: { id: true },
      });
      const holdBookingIds = holdBookings.map((b) => b.id);
      if (holdBookingIds.length > 0) {
        await tx.booking.updateMany({
          where: { id: { in: holdBookingIds } },
          data: {
            bookingStatus: 'CANCELLED',
            cancelledAt: now,
            cancellationReason: `Student account deleted: ${reason}`,
          },
        });
        await tx.seatReservation.updateMany({
          where: { bookingId: { in: holdBookingIds }, status: 'ACTIVE' },
          data: { status: 'RELEASED', releasedAt: now },
        });
      }

      // 4. Record AuditLog with IST timestamp, membership, and deposit snapshot
      await tx.auditLog.create({
        data: {
          actorUserId: req.authUser!.id,
          targetUserId: target.id,
          action: 'DELETE_STUDENT',
          resourceType: 'User',
          resourceId: target.id,
          metadata: {
            deletedStudentName: target.fullName,
            studentRegId: target.studentRegId,
            email: target.email,
            reason,
            membershipStatusAtDeletion: 'NONE',
            depositBalancePaiseAtDeletion: heldDepositPaise,
            deletedAt: now.toISOString(),
            deletedAtIst,
          },
          ipAddress: req.ip ?? null,
        },
      });
    });

    await notifyActiveAdmins({
      title: 'Student Account Deleted',
      message: `${target.fullName} (${target.studentRegId || target.email}) was deleted and any allocated cabin has been released.`,
      type: 'STUDENT_DELETED',
      linkUrl: '/admin/students',
      relatedRecordId: target.id,
      eventKey: `student-deleted:${target.id}`,
    });

    return res.json({
      success: true,
      message: `${target.fullName}'s account has been deleted and any allocated cabin has been released.`,
    });
  } catch (err) {
    console.error('[Admin Delete Student] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete student account. Please try again.',
    });
  }
});
