import type { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';

export async function generateBookingCode(
  tx: Prisma.TransactionClient = prisma,
): Promise<string> {
  const year = new Date().getFullYear();
  const counter = await tx.bookingCounter.upsert({
    where: { year },
    update: { lastValue: { increment: 1 } },
    create: { year, lastValue: 1 },
  });
  return `SLB-${year}-${String(counter.lastValue).padStart(4, '0')}`;
}

export async function generateReceiptNumber(
  tx: Prisma.TransactionClient = prisma,
): Promise<string> {
  const year = new Date().getFullYear();
  const counter = await tx.receiptCounter.upsert({
    where: { year },
    update: { lastValue: { increment: 1 } },
    create: { year, lastValue: 1 },
  });
  return `SLR-${year}-${String(counter.lastValue).padStart(4, '0')}`;
}
