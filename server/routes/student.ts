import { Router } from 'express';
import multer from 'multer';
import { normalizeIndianMobile } from '../../src/schemas/enquirySchema';
import {
  studentProfileDraftSchema,
  studentProfileSchema,
} from '../../src/schemas/studentProfileSchema';
import { prisma } from '../db/prisma';
import {
  requireAuth,
  requireRole,
  requireSameOrigin,
} from '../middleware/auth';
import {
  calculateProfileCompletion,
  calculateProfileCompletionDetailed,
} from '../services/profileCompletionService';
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
  'image/webp': 'webp',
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
      idProofName: string | null;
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
      idProofName: doc.idProofName,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      url,
      downloadUrl,
      updatedAt: doc.updatedAt,
    };
  }

  const kinds = new Set(user.documents.map((d) => d.kind));
  const p = user.studentProfile;
  const completion = p
    ? calculateProfileCompletionDetailed({
        ...p,
        hasPhoto: kinds.has('PHOTO'),
        hasIdFront: kinds.has('ID_FRONT'),
        hasIdBack: kinds.has('ID_BACK'),
      })
    : calculateProfileCompletionDetailed({
        hasPhoto: kinds.has('PHOTO'),
        hasIdFront: kinds.has('ID_FRONT'),
        hasIdBack: kinds.has('ID_BACK'),
      });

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
    completion,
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
            : 'Identity document must be a valid JPG, JPEG, PNG, WebP, or PDF file (max 5 MB).',
      });
    }

    const idDetectionStatus =
      typeof req.body?.idDetectionStatus === 'string'
        ? req.body.idDetectionStatus.trim().toUpperCase()
        : '';
    if (kindRaw === 'ID_FRONT' && idDetectionStatus !== 'DETECTED') {
      return res.status(400).json({
        success: false,
        message:
          'Unable to verify document type. Please upload a clear and valid identity document.',
      });
    }
    if (
      kindRaw === 'ID_BACK' &&
      (idDetectionStatus === 'INVALID' || idDetectionStatus === 'UNREADABLE')
    ) {
      return res.status(400).json({
        success: false,
        message:
          'The uploaded document is not a supported identity proof. Please upload a valid identity document.',
      });
    }

    const idProofType =
      kindRaw !== 'PHOTO' && typeof req.body?.idProofType === 'string'
        ? stripControlChars(req.body.idProofType.trim()).slice(0, 80) || null
        : null;
    if (kindRaw === 'ID_FRONT' && !idProofType) {
      return res.status(400).json({
        success: false,
        message:
          'Please upload a valid identity document so its type can be confirmed before saving.',
      });
    }
    const idProofName =
      kindRaw !== 'PHOTO' && typeof req.body?.idProofName === 'string'
        ? stripControlChars(req.body.idProofName.trim()).slice(0, 120) || null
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
        idProofName,
        storageKey,
        originalName: stripControlChars(file.originalname).slice(0, 150),
        mimeType: file.mimetype,
        sizeBytes: file.size,
      },
      create: {
        userId,
        kind: kindRaw,
        idProofType,
        idProofName,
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
          'Please upload or capture your identity verification document before saving.',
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
          ...(data.idProofType ? { idProofType: data.idProofType } : {}),
          detectedIdProofType: data.detectedIdProofType
            ? stripControlChars(data.detectedIdProofType)
            : null,
          idProofName:
            data.idProofType === 'Other' && data.idProofName
              ? stripControlChars(data.idProofName)
              : null,
          idDetectionStatus: data.idDetectionStatus
            ? stripControlChars(data.idDetectionStatus)
            : null,
          idOcrStatus: data.idOcrStatus
            ? stripControlChars(data.idOcrStatus)
            : null,
          idConfirmedByStudent: Boolean(data.idConfirmedByStudent),
          preparingFor: data.preparingFor || '',
          preparingForOther: data.preparingForOther
            ? stripControlChars(data.preparingForOther)
            : null,
          highestEducation: data.highestEducation || '',
          highestEducationOther: data.highestEducationOther
            ? stripControlChars(data.highestEducationOther)
            : null,
          courseName: data.courseName
            ? stripControlChars(data.courseName)
            : null,
          institutionName: data.institutionName
            ? stripControlChars(data.institutionName)
            : null,
          educationOngoing: Boolean(data.educationOngoing),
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
          idProofType: data.idProofType || '',
          detectedIdProofType: data.detectedIdProofType
            ? stripControlChars(data.detectedIdProofType)
            : null,
          idProofName:
            data.idProofType === 'Other' && data.idProofName
              ? stripControlChars(data.idProofName)
              : null,
          idDetectionStatus: data.idDetectionStatus
            ? stripControlChars(data.idDetectionStatus)
            : null,
          idOcrStatus: data.idOcrStatus
            ? stripControlChars(data.idOcrStatus)
            : null,
          idConfirmedByStudent: Boolean(data.idConfirmedByStudent),
          preparingFor: data.preparingFor || '',
          preparingForOther: data.preparingForOther
            ? stripControlChars(data.preparingForOther)
            : null,
          highestEducation: data.highestEducation || '',
          highestEducationOther: data.highestEducationOther
            ? stripControlChars(data.highestEducationOther)
            : null,
          courseName: data.courseName
            ? stripControlChars(data.courseName)
            : null,
          institutionName: data.institutionName
            ? stripControlChars(data.institutionName)
            : null,
          educationOngoing: Boolean(data.educationOngoing),
          completionYear: data.completionYear || null,
          privacyAcknowledged: data.privacyAcknowledged,
          privacyAcknowledgedAt: new Date(),
          completionPercentage,
          isComplete,
        },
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

studentRouter.put('/profile/draft', async (req, res) => {
  const parsed = studentProfileDraftSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Please review the entered draft fields and try again.',
      errors: parsed.error.flatten().fieldErrors,
    });
  }

  const data = parsed.data;
  const userId = req.authUser!.id;

  try {
    const docs = await prisma.studentDocument.findMany({ where: { userId } });
    const kinds = new Set(docs.map((d) => d.kind));

    const effectiveEmail =
      data.email && data.email.includes('@')
        ? data.email
        : req.authUser!.email;

    const normalizedMobile =
      data.mobileNumber && /^[6-9]\d{9}$/.test(normalizeIndianMobile(data.mobileNumber))
        ? `+91 ${normalizeIndianMobile(data.mobileNumber)}`
        : data.mobileNumber || '';
    const rawWa = data.whatsappSameAsMobile
      ? data.mobileNumber || ''
      : data.whatsappNumber || '';
    const normalizedWhatsapp =
      rawWa && /^[6-9]\d{9}$/.test(normalizeIndianMobile(rawWa))
        ? `+91 ${normalizeIndianMobile(rawWa)}`
        : rawWa;

    const parsedDob =
      data.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth)
        ? new Date(`${data.dateOfBirth}T00:00:00.000Z`)
        : null;

    const completion = calculateProfileCompletion({
      fullName: data.fullName || req.authUser!.fullName,
      gender: data.gender || '',
      dateOfBirth: parsedDob,
      email: effectiveEmail,
      mobileNumber: normalizedMobile,
      whatsappNumber: normalizedWhatsapp,
      residentialAddress: data.residentialAddress || '',
      villageCity: data.villageCity || '',
      taluka: data.taluka || '',
      district: data.district || '',
      state: data.state || '',
      pinCode: data.pinCode || '',
      idProofType: data.idProofType || '',
      idProofName: data.idProofName || '',
      preparingFor: data.preparingFor || '',
      preparingForOther: data.preparingForOther || '',
      highestEducation: data.highestEducation || '',
      highestEducationOther: data.highestEducationOther || '',
      courseName: data.courseName || '',
      institutionName: data.institutionName || '',
      completionYear: data.completionYear || '',
      educationOngoing: Boolean(data.educationOngoing),
      privacyAcknowledged: Boolean(data.privacyAcknowledged),
      hasPhoto: kinds.has('PHOTO'),
      hasIdFront: kinds.has('ID_FRONT'),
      hasIdBack: kinds.has('ID_BACK'),
    });

    await prisma.studentProfile.upsert({
      where: { userId },
      update: {
        ...(data.fullName ? { fullName: stripControlChars(data.fullName) } : {}),
        ...(data.gender !== undefined ? { gender: data.gender } : {}),
        ...(parsedDob ? { dateOfBirth: parsedDob } : {}),
        ...(normalizedMobile ? { mobileNumber: normalizedMobile } : {}),
        whatsappSameAsMobile: Boolean(data.whatsappSameAsMobile),
        ...(normalizedWhatsapp ? { whatsappNumber: normalizedWhatsapp } : {}),
        ...(data.residentialAddress !== undefined
          ? { residentialAddress: stripControlChars(data.residentialAddress) }
          : {}),
        ...(data.villageCity !== undefined
          ? { villageCity: stripControlChars(data.villageCity) }
          : {}),
        ...(data.taluka !== undefined
          ? { taluka: stripControlChars(data.taluka) }
          : {}),
        ...(data.district !== undefined
          ? { district: stripControlChars(data.district) }
          : {}),
        ...(data.state !== undefined
          ? { state: stripControlChars(data.state) }
          : {}),
        ...(data.pinCode !== undefined ? { pinCode: data.pinCode } : {}),
        ...(data.idProofType !== undefined
          ? { idProofType: data.idProofType }
          : {}),
        detectedIdProofType: data.detectedIdProofType
          ? stripControlChars(data.detectedIdProofType)
          : null,
        idProofName:
          data.idProofType === 'Other' && data.idProofName
            ? stripControlChars(data.idProofName)
            : null,
        idDetectionStatus: data.idDetectionStatus
          ? stripControlChars(data.idDetectionStatus)
          : null,
        idOcrStatus: data.idOcrStatus
          ? stripControlChars(data.idOcrStatus)
          : null,
        idConfirmedByStudent: Boolean(data.idConfirmedByStudent),
        ...(data.preparingFor !== undefined
          ? { preparingFor: data.preparingFor }
          : {}),
        preparingForOther: data.preparingForOther
          ? stripControlChars(data.preparingForOther)
          : null,
        ...(data.highestEducation !== undefined
          ? { highestEducation: data.highestEducation }
          : {}),
        highestEducationOther: data.highestEducationOther
          ? stripControlChars(data.highestEducationOther)
          : null,
        courseName: data.courseName
          ? stripControlChars(data.courseName)
          : null,
        institutionName: data.institutionName
          ? stripControlChars(data.institutionName)
          : null,
        educationOngoing: Boolean(data.educationOngoing),
        completionYear: data.completionYear || null,
        privacyAcknowledged: Boolean(data.privacyAcknowledged),
        completionPercentage: completion.completionPercentage,
        isComplete: false, // Drafts are never marked as completed
      },
      create: {
        userId,
        fullName: stripControlChars(data.fullName || req.authUser!.fullName),
        gender: data.gender || '',
        dateOfBirth: parsedDob,
        email: effectiveEmail,
        mobileNumber: normalizedMobile,
        whatsappSameAsMobile: Boolean(data.whatsappSameAsMobile),
        whatsappNumber: normalizedWhatsapp,
        residentialAddress: stripControlChars(data.residentialAddress || ''),
        villageCity: stripControlChars(data.villageCity || ''),
        taluka: stripControlChars(data.taluka || ''),
        district: stripControlChars(data.district || ''),
        state: stripControlChars(data.state || ''),
        pinCode: data.pinCode || '',
        idProofType: data.idProofType || '',
        detectedIdProofType: data.detectedIdProofType
          ? stripControlChars(data.detectedIdProofType)
          : null,
        idProofName:
          data.idProofType === 'Other' && data.idProofName
            ? stripControlChars(data.idProofName)
            : null,
        idDetectionStatus: data.idDetectionStatus
          ? stripControlChars(data.idDetectionStatus)
          : null,
        idOcrStatus: data.idOcrStatus
          ? stripControlChars(data.idOcrStatus)
          : null,
        idConfirmedByStudent: Boolean(data.idConfirmedByStudent),
        preparingFor: data.preparingFor || '',
        preparingForOther: data.preparingForOther
          ? stripControlChars(data.preparingForOther)
          : null,
        highestEducation: data.highestEducation || '',
        highestEducationOther: data.highestEducationOther
          ? stripControlChars(data.highestEducationOther)
          : null,
        courseName: data.courseName
          ? stripControlChars(data.courseName)
          : null,
        institutionName: data.institutionName
          ? stripControlChars(data.institutionName)
          : null,
        educationOngoing: Boolean(data.educationOngoing),
        completionYear: data.completionYear || null,
        privacyAcknowledged: Boolean(data.privacyAcknowledged),
        completionPercentage: completion.completionPercentage,
        isComplete: false,
      },
    });

    const payload = await buildStudentProfileResponse(userId);
    return res.status(200).json({
      success: true,
      message: 'Draft saved. Complete all required fields to reach 100%.',
      ...payload,
    });
  } catch (err) {
    console.error('[Student Save Draft] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to save draft. Please try again.',
    });
  }
});
