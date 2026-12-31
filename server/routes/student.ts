import { Router } from 'express';
import multer from 'multer';
import { normalizeIndianMobile } from '../../src/schemas/enquirySchema';
import {
  ID_PROOF_OPTIONS,
  ID_PROOF_REQUIRES_BACK,
  studentProfileSchema,
} from '../../src/schemas/studentProfileSchema';
import { prisma } from '../db/prisma';
import {
  requireAuth,
  requireRole,
  requireSameOrigin,
} from '../middleware/auth';
import { calculateProfileCompletion } from '../services/profileCompletionService';
import {
  deletePrivateObject,
  readPrivateObjectBuffer,
  storePrivateObject,
  validateMagicBytes,
} from '../services/storageService';
import { buildDocumentDownloadFilename } from '../utils/filename';
import { stripControlChars } from '../utils/sanitize';
import {
  createNotification,
  notifyActiveAdmins,
} from '../services/notificationService';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole('STUDENT'), requireSameOrigin);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file
  },
});

const PHOTO_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const DOC_MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

async function buildStudentProfileResponse(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      studentRegId: true,
      fullName: true,
      email: true,
      createdAt: true,
      updatedAt: true,
      studentProfile: true,
      documents: true,
    },
  });

  if (!user) return null;

  const docsMap: Record<
    string,
    {
      id: string;
      kind: string;
      idProofType: string | null;
      originalName: string;
      mimeType: string;
      sizeBytes: number;
      url: string;
      downloadUrl: string;
      updatedAt: Date;
    }
  > = {};

  for (const doc of user.documents) {
    const version = encodeURIComponent(String(doc.updatedAt.getTime()));
    const url =
      doc.kind === 'PHOTO'
        ? `/api/auth/me/photo?v=${version}`
        : `/api/student/documents/${doc.kind}/view?v=${version}`;
    const downloadUrl = `/api/student/documents/${doc.kind}/download?v=${version}`;
    docsMap[doc.kind] = {
      id: doc.id,
      kind: doc.kind,
      idProofType: doc.idProofType,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      url,
      downloadUrl,
      updatedAt: doc.updatedAt,
    };
  }

  return {
    user: {
      id: user.id,
      studentRegId: user.studentRegId,
      fullName: user.fullName,
      email: user.email,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    profile: user.studentProfile,
    documents: {
      photo: docsMap.PHOTO ?? null,
      idFront: docsMap.ID_FRONT ?? null,
      idBack: docsMap.ID_BACK ?? null,
    },
  };
}

studentRouter.get('/profile', async (req, res) => {
  try {
    const payload = await buildStudentProfileResponse(req.authUser!.id);
    if (!payload) {
      return res.status(404).json({
        success: false,
        message: 'Student account not found.',
      });
    }
    return res.json({ success: true, ...payload });
  } catch (err) {
    console.error('[Student Get Profile] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not load your student profile.',
    });
  }
});

studentRouter.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const kindRaw = String(req.body?.kind || '').toUpperCase();
    if (kindRaw !== 'PHOTO' && kindRaw !== 'ID_FRONT' && kindRaw !== 'ID_BACK') {
      return res.status(400).json({
        success: false,
        message: 'Invalid document kind.',
      });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({
        success: false,
        message: 'Please select a file to upload.',
      });
    }

    const allowedMap = kindRaw === 'PHOTO' ? PHOTO_MIME_EXT : DOC_MIME_EXT;
    const ext = allowedMap[file.mimetype];
    if (!ext || !validateMagicBytes(file.buffer, file.mimetype)) {
      return res.status(400).json({
        success: false,
        message:
          kindRaw === 'PHOTO'
            ? 'Profile photo must be a valid JPG, JPEG, PNG, or WebP image (max 5 MB).'
            : 'Identity document must be a valid JPG, JPEG, PNG, or PDF file (max 5 MB).',
      });
    }

    const idProofType =
      kindRaw !== 'PHOTO' && typeof req.body?.idProofType === 'string'
        ? req.body.idProofType.trim()
        : null;

    const userId = req.authUser!.id;

    const existingDoc = await prisma.studentDocument.findUnique({
      where: { userId_kind: { userId, kind: kindRaw } },
    });

    const storageKey = await storePrivateObject({
      userId,
      kind: kindRaw,
      buffer: file.buffer,
      mimeType: file.mimetype,
      extension: ext,
    });

    if (existingDoc) {
      await deletePrivateObject(existingDoc.storageKey).catch(() => {});
    }

    const savedDoc = await prisma.studentDocument.upsert({
      where: { userId_kind: { userId, kind: kindRaw } },
      update: {
        idProofType,
        storageKey,
        originalName: stripControlChars(file.originalname).slice(0, 150),
        mimeType: file.mimetype,
        sizeBytes: file.size,
      },
      create: {
        userId,
        kind: kindRaw,
        idProofType,
        storageKey,
        originalName: stripControlChars(file.originalname).slice(0, 150),
        mimeType: file.mimetype,
        sizeBytes: file.size,
      },
    });

    // Recalculate profile completion if profile already exists
    const existingProfile = await prisma.studentProfile.findUnique({
      where: { userId },
    });
    if (existingProfile) {
      const docs = await prisma.studentDocument.findMany({ where: { userId } });
      const kinds = new Set(docs.map((d) => d.kind));
      const { completionPercentage, isComplete } = calculateProfileCompletion({
        ...existingProfile,
        hasPhoto: kinds.has('PHOTO'),
        hasIdFront: kinds.has('ID_FRONT'),
        hasIdBack: kinds.has('ID_BACK'),
      });
      await prisma.studentProfile.update({
        where: { userId },
        data: { completionPercentage, isComplete },
      });
    }

    const version = encodeURIComponent(String(savedDoc.updatedAt.getTime()));
    const url =
      savedDoc.kind === 'PHOTO'
        ? `/api/auth/me/photo?v=${version}`
        : `/api/student/documents/${savedDoc.kind}/view?v=${version}`;
    const downloadUrl = `/api/student/documents/${savedDoc.kind}/download?v=${version}`;

    return res.status(200).json({
      success: true,
      document: {
        id: savedDoc.id,
        kind: savedDoc.kind,
        idProofType: savedDoc.idProofType,
        originalName: savedDoc.originalName,
        mimeType: savedDoc.mimeType,
        sizeBytes: savedDoc.sizeBytes,
        url,
        downloadUrl,
        updatedAt: savedDoc.updatedAt,
      },
    });
  } catch (err) {
    console.error('[Student Upload] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to upload file. Please try again.',
    });
  }
});

studentRouter.get('/documents/:kind/:action', async (req, res) => {
  try {
    const kindRaw = String(req.params.kind || '').toUpperCase();
    const action = String(req.params.action || '').toLowerCase();
    if (
      (kindRaw !== 'PHOTO' &&
        kindRaw !== 'ID_FRONT' &&
        kindRaw !== 'ID_BACK') ||
      (action !== 'view' && action !== 'download')
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid document request.',
      });
    }

    const doc = await prisma.studentDocument.findUnique({
      where: {
        userId_kind: {
          userId: req.authUser!.id,
          kind: kindRaw,
        },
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
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (action === 'download') {
      const filename = buildDocumentDownloadFilename({
        studentName: doc.user.studentProfile?.fullName || doc.user.fullName,
        kind: doc.kind,
        idProofType:
          doc.user.studentProfile?.idProofType ?? doc.idProofType ?? null,
        mimeType: doc.mimeType,
        originalName: doc.originalName,
      });
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filename}"`,
      );
    } else {
      res.setHeader('Content-Disposition', 'inline');
    }

    return res.send(buffer);
  } catch (err) {
    console.error('[Student Document Retrieval] Error:', err);
    return res.status(404).json({
      success: false,
      message: 'Document file is unavailable in storage. Please re-upload.',
    });
  }
});

studentRouter.delete('/upload/:kind', async (req, res) => {
  try {
    const kindRaw = String(req.params.kind || '').toUpperCase();
    if (kindRaw !== 'PHOTO' && kindRaw !== 'ID_FRONT' && kindRaw !== 'ID_BACK') {
      return res.status(400).json({
        success: false,
        message: 'Invalid document kind.',
      });
    }

    const userId = req.authUser!.id;
    const existing = await prisma.studentDocument.findUnique({
      where: { userId_kind: { userId, kind: kindRaw } },
    });

    if (existing) {
      await deletePrivateObject(existing.storageKey).catch(() => {});
      await prisma.studentDocument.delete({ where: { id: existing.id } });
    }

    const existingProfile = await prisma.studentProfile.findUnique({
      where: { userId },
    });
    if (existingProfile) {
      const docs = await prisma.studentDocument.findMany({ where: { userId } });
      const kinds = new Set(docs.map((d) => d.kind));
      const { completionPercentage, isComplete } = calculateProfileCompletion({
        ...existingProfile,
        hasPhoto: kinds.has('PHOTO'),
        hasIdFront: kinds.has('ID_FRONT'),
        hasIdBack: kinds.has('ID_BACK'),
      });
      await prisma.studentProfile.update({
        where: { userId },
        data: { completionPercentage, isComplete },
      });
    }

    return res.json({ success: true, message: 'Document removed.' });
  } catch (err) {
    console.error('[Student Delete Upload] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not remove document.',
    });
  }
});

studentRouter.put('/profile', async (req, res) => {
  const parsed = studentProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Please review the highlighted profile fields and try again.',
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const data = parsed.data;
  const userId = req.authUser!.id;

  try {
    const docs = await prisma.studentDocument.findMany({ where: { userId } });
    const kinds = new Set(docs.map((d) => d.kind));

    if (!kinds.has('PHOTO')) {
      return res.status(400).json({
        success: false,
        message: 'Please upload your profile photograph before saving.',
      });
    }

    if (!kinds.has('ID_FRONT')) {
      return res.status(400).json({
        success: false,
        message:
          'Please upload the front side of your selected identity document.',
      });
    }

    const requiresBack =
      ID_PROOF_REQUIRES_BACK[
        data.idProofType as (typeof ID_PROOF_OPTIONS)[number]
      ] ?? true;

    if (requiresBack && !kinds.has('ID_BACK')) {
      return res.status(400).json({
        success: false,
        message: `Please upload the back side of your ${data.idProofType}.`,
      });
    }

    // Check duplicate email if email is being updated
    if (data.email !== req.authUser!.email) {
      const emailOwner = await prisma.user.findFirst({
        where: { email: data.email, deletedAt: null },
      });
      if (emailOwner && emailOwner.id !== userId) {
        return res.status(409).json({
          success: false,
          message:
            'This email address is already registered to another account.',
        });
      }
    }

    const normalizedMobile = `+91 ${normalizeIndianMobile(data.mobileNumber)}`;
    const normalizedWhatsapp = `+91 ${normalizeIndianMobile(
      data.whatsappSameAsMobile ? data.mobileNumber : data.whatsappNumber,
    )}`;

    const { completionPercentage, isComplete } = calculateProfileCompletion({
      ...data,
      mobileNumber: normalizedMobile,
      whatsappNumber: normalizedWhatsapp,
      hasPhoto: kinds.has('PHOTO'),
      hasIdFront: kinds.has('ID_FRONT'),
      hasIdBack: kinds.has('ID_BACK'),
    });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          fullName: stripControlChars(data.fullName),
          email: data.email,
        },
      });

      await tx.studentProfile.upsert({
        where: { userId },
        update: {
          fullName: stripControlChars(data.fullName),
          gender: data.gender,
          dateOfBirth: new Date(`${data.dateOfBirth}T00:00:00.000Z`),
          email: data.email,
          mobileNumber: normalizedMobile,
          whatsappSameAsMobile: data.whatsappSameAsMobile,
          whatsappNumber: normalizedWhatsapp,
          residentialAddress: stripControlChars(data.residentialAddress),
          villageCity: stripControlChars(data.villageCity),
          taluka: stripControlChars(data.taluka),
          district: stripControlChars(data.district),
          state: stripControlChars(data.state),
          pinCode: data.pinCode,
          idProofType: data.idProofType,
          preparingFor: data.preparingFor,
          preparingForOther: data.preparingForOther
            ? stripControlChars(data.preparingForOther)
            : null,
          highestEducation: data.highestEducation,
          highestEducationOther: data.highestEducationOther
            ? stripControlChars(data.highestEducationOther)
            : null,
          courseName: data.courseName
            ? stripControlChars(data.courseName)
            : null,
          institutionName: data.institutionName
            ? stripControlChars(data.institutionName)
            : null,
          completionYear: data.completionYear || null,
          privacyAcknowledged: data.privacyAcknowledged,
          privacyAcknowledgedAt: new Date(),
          completionPercentage,
          isComplete,
        },
        create: {
          userId,
          fullName: stripControlChars(data.fullName),
          gender: data.gender,
          dateOfBirth: new Date(`${data.dateOfBirth}T00:00:00.000Z`),
          email: data.email,
          mobileNumber: normalizedMobile,
          whatsappSameAsMobile: data.whatsappSameAsMobile,
          whatsappNumber: normalizedWhatsapp,
          residentialAddress: stripControlChars(data.residentialAddress),
          villageCity: stripControlChars(data.villageCity),
          taluka: stripControlChars(data.taluka),
          district: stripControlChars(data.district),
          state: stripControlChars(data.state),
          pinCode: data.pinCode,
          idProofType: data.idProofType,
          preparingFor: data.preparingFor,
          preparingForOther: data.preparingForOther
            ? stripControlChars(data.preparingForOther)
            : null,
          highestEducation: data.highestEducation,
          highestEducationOther: data.highestEducationOther
            ? stripControlChars(data.highestEducationOther)
            : null,
          courseName: data.courseName
            ? stripControlChars(data.courseName)
            : null,
          institutionName: data.institutionName
            ? stripControlChars(data.institutionName)
            : null,
          completionYear: data.completionYear || null,
          privacyAcknowledged: data.privacyAcknowledged,
          privacyAcknowledgedAt: new Date(),
          completionPercentage,
          isComplete,
        },
      });

      await tx.studentDocument.updateMany({
        where: { userId, kind: { in: ['ID_FRONT', 'ID_BACK'] } },
        data: { idProofType: data.idProofType },
      });
    });

    await createNotification({
      userId,
      title: isComplete ? 'Profile Completed & Saved' : 'Profile Updated',
      message: isComplete
        ? 'Your student profile is 100% complete. You can now book a study hall seat.'
        : `Your student profile has been saved (${completionPercentage}% complete).`,
      type: 'PROFILE_SAVED',
      linkUrl: '/student/profile',
    });

    if (isComplete) {
      await notifyActiveAdmins({
        title: 'Student Profile Completed',
        message: `${stripControlChars(data.fullName)} (${req.authUser!.studentRegId || 'Student'}) completed their student profile.`,
        type: 'STUDENT_PROFILE_COMPLETED',
        linkUrl: `/admin/students/${userId}`,
        relatedRecordId: userId,
        requiredPermission: 'accessDocuments',
      });
    } else {
      await notifyActiveAdmins({
        title: 'Student Profile Updated',
        message: `${stripControlChars(data.fullName)} (${req.authUser!.studentRegId || 'Student'}) updated their profile (${completionPercentage}% complete).`,
        type: 'STUDENT_PROFILE_UPDATED',
        linkUrl: `/admin/students/${userId}`,
        relatedRecordId: userId,
        requiredPermission: 'accessDocuments',
      });
    }

    const payload = await buildStudentProfileResponse(userId);
    return res.status(200).json({
      success: true,
      message: 'Your student profile has been saved successfully.',
      ...payload,
    });
  } catch (err) {
    console.error('[Student Save Profile] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to save your profile. Please try again.',
    });
  }
});
