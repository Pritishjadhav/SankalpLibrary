import { prisma } from '../db/prisma';
import { getKolkataTodayIso, parseCalendarDate } from '../utils/bookingDates';
import {
  createNotification,
  notifyActiveAdmins,
} from './notificationService';

/**
 * Idempotent background maintenance job:
 * 1. Releases expired checkout holds.
 * 2. Activates upcoming memberships whose startDate <= today.
 * 3. Flags memberships expiring within configured reminder days.
 * 4. Marks past-due memberships EXPIRED and completes bookings.
 */
export async function runBookingMaintenancePass(): Promise<void> {
  const now = new Date();
  const today = parseCalendarDate(getKolkataTodayIso());

  try {
    // 1. Expire checkout holds
    const expiredBookings = await prisma.booking.findMany({
      where: {
        bookingStatus: 'CHECKOUT_HOLD',
        holdExpiresAt: { lt: now },
      },
      include: {
        hall: { select: { name: true } },
        seat: { select: { seatNumber: true } },
        student: { select: { fullName: true } },
      },
    });

    for (const b of expiredBookings) {
      let didExpire = false;
      await prisma.$transaction(async (tx) => {
        const updated = await tx.booking.updateMany({
          where: { id: b.id, bookingStatus: 'CHECKOUT_HOLD' },
          data: { bookingStatus: 'EXPIRED' },
        });
        if (updated.count > 0) {
          didExpire = true;
          await tx.seatReservation.updateMany({
            where: { bookingId: b.id, status: 'ACTIVE' },
            data: { status: 'EXPIRED', releasedAt: now },
          });
        }
      });

      if (didExpire) {
        await createNotification({
          userId: b.studentId,
          title: 'Temporary Seat Hold Expired',
          message: `Your hold for ${b.hall.name}, Seat ${b.seat.seatNumber} (${b.bookingCode}) expired. If you already paid, submit proof from My Bookings.`,
          type: 'CHECKOUT_EXPIRED',
          linkUrl: '/student/bookings',
          bookingId: b.id,
          eventKey: `expired-hold:${b.id}`,
        });

        await notifyActiveAdmins({
          title: 'Temporary Reservation Expired',
          message: `Checkout hold for ${b.student.fullName} — ${b.hall.name}, Seat ${b.seat.seatNumber} (${b.bookingCode}) expired and seat was released.`,
          type: 'RESERVATION_EXPIRED',
          linkUrl: `/admin/bookings/${b.id}`,
          bookingId: b.id,
          eventKey: `admin-expired-hold:${b.id}`,
          requiredPermission: 'manageBookings',
        });
      }
    }

    // 2. Activate upcoming memberships on their startDate
    await prisma.membership.updateMany({
      where: {
        status: 'UPCOMING',
        startDate: { lte: today },
        endDate: { gte: today },
      },
      data: { status: 'ACTIVE' },
    });

    // 3. Mark expired memberships & complete bookings
    const pastDueMemberships = await prisma.membership.findMany({
      where: {
        status: { in: ['ACTIVE', 'EXPIRING_SOON', 'UPCOMING'] },
        endDate: { lt: today },
      },
      select: {
        id: true,
        userId: true,
        bookingId: true,
        user: { select: { fullName: true } },
        hall: { select: { name: true } },
        seat: { select: { seatNumber: true } },
      },
    });

    for (const m of pastDueMemberships) {
      await prisma.$transaction(async (tx) => {
        await tx.membership.update({
          where: { id: m.id },
          data: { status: 'EXPIRED' },
        });
        await tx.booking.update({
          where: { id: m.bookingId },
          data: { bookingStatus: 'COMPLETED' },
        });
        await tx.seatReservation.updateMany({
          where: { bookingId: m.bookingId, status: 'ACTIVE' },
          data: { status: 'RELEASED', releasedAt: now },
        });
      });

      await createNotification({
        userId: m.userId,
        recipientRole: 'STUDENT',
        title: 'Membership Expired',
        message:
          'Your Sankalp Library membership period has ended. You can renew your membership from My Membership.',
        type: 'MEMBERSHIP_EXPIRED',
        linkUrl: '/student/membership',
        bookingId: m.bookingId,
        eventKey: `expired-mem:${m.id}`,
      });

      await notifyActiveAdmins({
        title: 'Membership Expired',
        message: `${m.user.fullName}'s membership for ${m.hall.name}, Seat ${m.seat.seatNumber} has expired and the cabin was released.`,
        type: 'ADMIN_MEMBERSHIP_EXPIRED',
        linkUrl: `/admin/bookings/${m.bookingId}`,
        bookingId: m.bookingId,
        eventKey: `admin-expired-mem:${m.id}`,
        requiredPermission: 'manageBookings',
      });
    }

    // 4. Flag memberships expiring within 7 days & send deduplicated IST reminders (7d, 3d, 1d, today)
    const sevenDaysAhead = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    const expiringSoon = await prisma.membership.findMany({
      where: {
        status: { in: ['ACTIVE', 'EXPIRING_SOON'] },
        endDate: { gte: today, lte: sevenDaysAhead },
      },
      include: {
        user: { select: { fullName: true } },
        hall: { select: { name: true } },
        seat: { select: { seatNumber: true } },
      },
    });

    if (expiringSoon.length > 0) {
      await prisma.membership.updateMany({
        where: {
          id: {
            in: expiringSoon
              .filter((m) => m.status === 'ACTIVE')
              .map((m) => m.id),
          },
        },
        data: { status: 'EXPIRING_SOON' },
      });

      for (const m of expiringSoon) {
        const endStr = m.endDate.toISOString().slice(0, 10);
        const daysLeft = Math.round(
          (m.endDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000),
        );

        let milestone: { key: string; title: string; label: string } | null =
          null;
        if (daysLeft === 0) {
          milestone = {
            key: 'today',
            title: 'Membership Expires Today',
            label: 'expires today',
          };
        } else if (daysLeft === 1) {
          milestone = {
            key: '1d',
            title: 'Membership Expires Tomorrow',
            label: 'expires tomorrow',
          };
        } else if (daysLeft <= 3) {
          milestone = {
            key: '3d',
            title: 'Membership Expires in 3 Days',
            label: `expires in ${daysLeft} days`,
          };
        } else if (daysLeft <= 7) {
          milestone = {
            key: '7d',
            title: 'Membership Expires in 7 Days',
            label: `expires in ${daysLeft} days`,
          };
        }

        if (milestone) {
          await createNotification({
            userId: m.userId,
            title: milestone.title,
            message: `Your membership for ${m.hall.name}, Seat ${m.seat.seatNumber} ${milestone.label} (${endStr}). Renew early to retain your cabin.`,
            type: 'MEMBERSHIP_EXPIRING_SOON',
            linkUrl: '/student/renew',
            bookingId: m.bookingId,
            eventKey: `expiring-${milestone.key}:${m.id}`,
          });

          if (milestone.key === '7d' || milestone.key === 'today') {
            await notifyActiveAdmins({
              title: milestone.title,
              message: `${m.user.fullName}'s membership for ${m.hall.name}, Seat ${m.seat.seatNumber} ${milestone.label} (${endStr}).`,
              type: 'ADMIN_MEMBERSHIP_EXPIRING',
              linkUrl: `/admin/bookings/${m.bookingId}`,
              bookingId: m.bookingId,
              eventKey: `admin-expiring-${milestone.key}:${m.id}`,
              requiredPermission: 'manageBookings',
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('[Scheduler] Maintenance pass error:', err);
  }
}

let schedulerInterval: NodeJS.Timeout | null = null;

export function startBookingScheduler() {
  if (schedulerInterval) return;
  void runBookingMaintenancePass();
  schedulerInterval = setInterval(() => {
    void runBookingMaintenancePass();
  }, 60 * 1000);
}
