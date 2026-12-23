import { Router } from 'express';
import { prisma } from '../db/prisma';
import { requireAuth, requireSameOrigin } from '../middleware/auth';
import {
  pushSseEvent,
  registerSseClient,
} from '../services/notificationService';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth, requireSameOrigin);

notificationsRouter.get('/', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const filter = req.query.filter === 'unread' ? 'unread' : 'all';
    const limitRaw = Number(req.query.limit ?? 50);
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 100)
      : 50;

    const [unreadCount, notifications] = await Promise.all([
      prisma.notification.count({ where: { userId, isRead: false } }),
      prisma.notification.findMany({
        where: {
          userId,
          ...(filter === 'unread' ? { isRead: false } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    ]);

    return res.json({ success: true, unreadCount, notifications });
  } catch (err) {
    console.error('[Notifications Get] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load notifications.',
    });
  }
});

notificationsRouter.get('/stream', async (req, res) => {
  const userId = req.authUser!.id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const unregister = registerSseClient(userId, res);

  try {
    const unreadCount = await prisma.notification.count({
      where: { userId, isRead: false },
    });
    res.write(
      `event: init\ndata: ${JSON.stringify({ unreadCount })}\n\n`,
    );
  } catch {
    // ignore initial count failure
  }

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
      unregister();
    }
  }, 25_000);

  req.on('close', () => {
    clearInterval(keepAlive);
    unregister();
  });
});

notificationsRouter.post('/mark-read', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const rawId = req.body?.id ?? req.body?.notificationId;
    const id = typeof rawId === 'string' && rawId ? rawId : null;
    const now = new Date();

    if (id) {
      await prisma.notification.updateMany({
        where: { id, userId, isRead: false },
        data: { isRead: true, readAt: now },
      });
    } else {
      await prisma.notification.updateMany({
        where: { userId, isRead: false },
        data: { isRead: true, readAt: now },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    pushSseEvent(userId, 'sync', { unreadCount });

    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('[Notifications Mark Read] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to update notifications.',
    });
  }
});

notificationsRouter.delete('/clear-all', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    await prisma.notification.deleteMany({
      where: { userId },
    });

    pushSseEvent(userId, 'sync', { unreadCount: 0, cleared: true });

    return res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('[Notifications Clear All] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to clear notifications.',
    });
  }
});

notificationsRouter.delete('/:id', async (req, res) => {
  try {
    const userId = req.authUser!.id;
    const id = String(req.params.id);
    await prisma.notification.deleteMany({
      where: { id, userId },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    pushSseEvent(userId, 'sync', { unreadCount, deletedId: id });

    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error('[Notifications Delete] Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to delete notification.',
    });
  }
});
