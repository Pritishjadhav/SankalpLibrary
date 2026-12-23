import type { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { prisma } from '../db/prisma';

export type AdminNotificationPermission =
  | 'manageHalls'
  | 'manageSeats'
  | 'manageBookings'
  | 'managePlans'
  | 'verifyPayments'
  | 'configureQr'
  | 'applyDiscounts'
  | 'processRefunds'
  | 'viewReports'
  | 'accessDocuments';

const sseClients = new Map<string, Set<Response>>();

export function registerSseClient(userId: string, res: Response): () => void {
  let set = sseClients.get(userId);
  if (!set) {
    set = new Set();
    sseClients.set(userId, set);
  }
  set.add(res);

  return () => {
    const current = sseClients.get(userId);
    if (!current) return;
    current.delete(res);
    if (current.size === 0) {
      sseClients.delete(userId);
    }
  };
}

export function pushSseEvent(
  userId: string,
  event: string,
  payload: unknown,
): void {
  const clients = sseClients.get(userId);
  if (!clients || clients.size === 0) return;

  const serialized = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(serialized);
    } catch {
      clients.delete(res);
    }
  }
}

export async function createNotification(params: {
  userId: string;
  recipientRole?: 'STUDENT' | 'ADMIN';
  title: string;
  message: string;
  type: string;
  linkUrl?: string;
  bookingId?: string;
  paymentId?: string;
  relatedRecordId?: string;
  eventKey?: string;
  metadata?: Prisma.InputJsonValue;
}) {
  if (params.eventKey) {
    const existing = await prisma.notification.findUnique({
      where: {
        userId_eventKey: {
          userId: params.userId,
          eventKey: params.eventKey,
        },
      },
    });
    if (existing) {
      return existing;
    }
  }

  let resolvedRole = params.recipientRole;
  if (!resolvedRole) {
    const recipient = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { role: true },
    });
    resolvedRole = recipient?.role;
  }

  const created = await prisma.notification.create({
    data: {
      userId: params.userId,
      recipientRole: resolvedRole ?? null,
      title: params.title,
      message: params.message,
      type: params.type,
      linkUrl: params.linkUrl ?? null,
      bookingId: params.bookingId ?? null,
      paymentId: params.paymentId ?? null,
      relatedRecordId:
        params.relatedRecordId ?? params.bookingId ?? params.paymentId ?? null,
      eventKey: params.eventKey ?? null,
      metadata: params.metadata ?? undefined,
    },
  });

  const unreadCount = await prisma.notification.count({
    where: { userId: params.userId, isRead: false },
  });

  pushSseEvent(params.userId, 'notification', {
    notification: created,
    unreadCount,
  });

  return created;
}

export async function notifyActiveAdmins(params: {
  title: string;
  message: string;
  type: string;
  linkUrl?: string;
  bookingId?: string;
  paymentId?: string;
  relatedRecordId?: string;
  eventKey?: string;
  requiredPermission?: AdminNotificationPermission;
  metadata?: Prisma.InputJsonValue;
}) {
  const admins = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: {
      id: true,
      isPrimaryAdmin: true,
      adminPermission: true,
    },
  });

  const eligibleAdmins = admins.filter((a) => {
    if (a.isPrimaryAdmin) return true;
    if (!params.requiredPermission) return true;
    return Boolean(a.adminPermission?.[params.requiredPermission]);
  });

  if (eligibleAdmins.length === 0) return;

  for (const admin of eligibleAdmins) {
    const perAdminEventKey = params.eventKey
      ? `${params.eventKey}:${admin.id}`
      : undefined;

    await createNotification({
      userId: admin.id,
      recipientRole: 'ADMIN',
      title: params.title,
      message: params.message,
      type: params.type,
      linkUrl: params.linkUrl,
      bookingId: params.bookingId,
      paymentId: params.paymentId,
      relatedRecordId: params.relatedRecordId,
      eventKey: perAdminEventKey,
      metadata: params.metadata,
    }).catch((err) => {
      console.error('[NotifyActiveAdmins] Error:', err);
    });
  }
}
