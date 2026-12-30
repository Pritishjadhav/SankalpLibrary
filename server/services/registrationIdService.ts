import { prisma } from '../db/prisma';

/**
 * Atomically generates a unique student registration ID in the format SL-YYYY-XXXX
 * (e.g., SL-2026-0001) using a single atomic upsert so concurrent
 * registrations never collide on PostgreSQL or Cloudflare D1.
 */
export async function generateStudentRegistrationId(): Promise<string> {
  const year = new Date().getFullYear();

  const counter = await prisma.registrationCounter.upsert({
    where: { year },
    update: { lastValue: { increment: 1 } },
    create: { year, lastValue: 1 },
  });

  const padded = String(counter.lastValue).padStart(4, '0');
  return `SL-${year}-${padded}`;
}
