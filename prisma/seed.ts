import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seedHallsAndSeats() {
  const hallsConfig = [
    {
      code: 'HALL-01',
      name: 'Combined Study Hall',
      description:
        'A spacious common study hall designed for boys and girls preparing for academic and competitive examinations.',
      genderEligibility: 'BOYS_AND_GIRLS' as const,
      totalCapacity: 60,
      seatPrefix: 'C',
      rows: 6,
      columns: 10,
      aisleAfterCols: [5],
      fallbackImageKey: 'hall-01',
      displayOrder: 1,
    },
    {
      code: 'HALL-02',
      name: 'Boys Study Hall',
      description:
        'A quiet, structured study hall dedicated exclusively to boys.',
      genderEligibility: 'BOYS_ONLY' as const,
      totalCapacity: 33,
      seatPrefix: 'B',
      rows: 6,
      columns: 6,
      aisleAfterCols: [3],
      fallbackImageKey: 'hall-02',
      displayOrder: 2,
    },
    {
      code: 'HALL-03',
      name: 'Girls Study Hall',
      description:
        'A peaceful, dedicated study hall exclusively for girls, supporting comfort and sustained concentration.',
      genderEligibility: 'GIRLS_ONLY' as const,
      totalCapacity: 34,
      seatPrefix: 'G',
      rows: 6,
      columns: 6,
      aisleAfterCols: [3],
      fallbackImageKey: 'hall-03',
      displayOrder: 3,
    },
  ];

  const createdHalls = [];

  for (const cfg of hallsConfig) {
    let hall = await prisma.hall.findUnique({ where: { code: cfg.code } });
    if (!hall) {
      hall = await prisma.hall.create({
        data: {
          code: cfg.code,
          name: cfg.name,
          description: cfg.description,
          genderEligibility: cfg.genderEligibility,
          totalCapacity: cfg.totalCapacity,
          fallbackImageKey: cfg.fallbackImageKey,
          displayOrder: cfg.displayOrder,
        },
      });
    }

    await prisma.seatLayout.upsert({
      where: { hallId: hall.id },
      update: {},
      create: {
        hallId: hall.id,
        rows: cfg.rows,
        columns: cfg.columns,
        aisleAfterCols: cfg.aisleAfterCols,
        entranceLabel: 'Main Entrance',
      },
    });

    const existingSeats = await prisma.seat.count({
      where: { hallId: hall.id },
    });

    if (existingSeats === 0) {
      const seatRows = [];
      for (let i = 1; i <= cfg.totalCapacity; i += 1) {
        const seatNumber = `${cfg.seatPrefix}-${String(i).padStart(2, '0')}`;
        const rowIndex = Math.floor((i - 1) / cfg.columns) + 1;
        const colIndex = ((i - 1) % cfg.columns) + 1;
        seatRows.push({
          hallId: hall.id,
          seatNumber,
          rowIndex,
          colIndex,
        });
      }
      await prisma.seat.createMany({ data: seatRows });
    }

    if (cfg.code === 'HALL-01') {
      await syncHall1PhysicalLayout(hall.id);
    } else if (cfg.code === 'HALL-02') {
      await syncHall2PhysicalLayout(hall.id);
    } else if (cfg.code === 'HALL-03') {
      await syncHall3PhysicalLayout(hall.id);
    }

    createdHalls.push(hall);
  }

  return createdHalls;
}

async function syncHall1PhysicalLayout(hallId: string) {
  const layoutSpec: Array<{
    num: number;
    rowIndex: number;
    side: 'FIRST' | 'OPPOSITE';
    colIndex: number;
    positionOrder: number;
  }> = [];

  // Row 1: 12 cabins (6 first side: 01-06, 6 opposite side: 07-12), cols 3..8 leaving cols 1..2 open entrance space
  for (let i = 0; i < 6; i++) {
    layoutSpec.push({
      num: 1 + i,
      rowIndex: 1,
      side: 'FIRST',
      colIndex: 3 + i,
      positionOrder: i + 1,
    });
    layoutSpec.push({
      num: 7 + i,
      rowIndex: 1,
      side: 'OPPOSITE',
      colIndex: 3 + i,
      positionOrder: i + 1,
    });
  }

  // Rows 2, 3, 4: 16 cabins each (8 first side + 8 opposite side, passage after col 3)
  const rowStarts = [
    { rowIndex: 2, firstStart: 13, oppStart: 21 },
    { rowIndex: 3, firstStart: 29, oppStart: 37 },
    { rowIndex: 4, firstStart: 45, oppStart: 53 },
  ];

  for (const r of rowStarts) {
    for (let i = 0; i < 8; i++) {
      layoutSpec.push({
        num: r.firstStart + i,
        rowIndex: r.rowIndex,
        side: 'FIRST',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
      layoutSpec.push({
        num: r.oppStart + i,
        rowIndex: r.rowIndex,
        side: 'OPPOSITE',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
    }
  }

  await prisma.seatLayout.upsert({
    where: { hallId },
    update: {
      rows: 4,
      columns: 8,
      aisleAfterCols: [3],
      entranceLabel: 'Entrance Door & Open Walking Space',
    },
    create: {
      hallId,
      rows: 4,
      columns: 8,
      aisleAfterCols: [3],
      entranceLabel: 'Entrance Door & Open Walking Space',
    },
  });

  for (const item of layoutSpec) {
    const seatNumber = `C-${String(item.num).padStart(2, '0')}`;
    await prisma.seat.upsert({
      where: { hallId_seatNumber: { hallId, seatNumber } },
      update: {
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
        isActive: true,
      },
      create: {
        hallId,
        seatNumber,
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
      },
    });
  }
}

async function syncHall2PhysicalLayout(hallId: string) {
  const layoutSpec: Array<{
    num: number;
    rowIndex: number;
    side: 'FIRST' | 'OPPOSITE';
    colIndex: number;
    positionOrder: number;
  }> = [];

  // Row 1: 3 single-sided cabins (01, 02, 03) on the right side (cols 3..5)
  for (let i = 0; i < 3; i++) {
    layoutSpec.push({
      num: 1 + i,
      rowIndex: 1,
      side: 'FIRST',
      colIndex: 3 + i,
      positionOrder: i + 1,
    });
  }

  // Rows 2, 3, 4: 10 cabins each (2+3 first side, 2+3 opposite side)
  const rowStarts = [
    { rowIndex: 2, firstStart: 4, oppStart: 9 },
    { rowIndex: 3, firstStart: 14, oppStart: 19 },
    { rowIndex: 4, firstStart: 24, oppStart: 29 },
  ];

  for (const r of rowStarts) {
    for (let i = 0; i < 5; i++) {
      layoutSpec.push({
        num: r.firstStart + i,
        rowIndex: r.rowIndex,
        side: 'FIRST',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
      layoutSpec.push({
        num: r.oppStart + i,
        rowIndex: r.rowIndex,
        side: 'OPPOSITE',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
    }
  }

  await prisma.seatLayout.upsert({
    where: { hallId },
    update: {
      rows: 4,
      columns: 5,
      aisleAfterCols: [2],
      entranceLabel: 'Entrance Door & Open Walking Space',
    },
    create: {
      hallId,
      rows: 4,
      columns: 5,
      aisleAfterCols: [2],
      entranceLabel: 'Entrance Door & Open Walking Space',
    },
  });

  for (const item of layoutSpec) {
    const seatNumber = `B-${String(item.num).padStart(2, '0')}`;
    await prisma.seat.upsert({
      where: { hallId_seatNumber: { hallId, seatNumber } },
      update: {
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
        isActive: true,
      },
      create: {
        hallId,
        seatNumber,
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
      },
    });
  }
}

async function syncHall3PhysicalLayout(hallId: string) {
  const layoutSpec: Array<{
    num: number;
    rowIndex: number;
    side: 'FIRST' | 'OPPOSITE';
    colIndex: number;
    positionOrder: number;
  }> = [];

  // Row 1: 4 single-sided cabins (01, 02, 03, 04) on the right side (cols 2..5)
  for (let i = 0; i < 4; i++) {
    layoutSpec.push({
      num: 1 + i,
      rowIndex: 1,
      side: 'FIRST',
      colIndex: 2 + i,
      positionOrder: i + 1,
    });
  }

  // Rows 2, 3, 4: 10 cabins each (2+3 first side, 2+3 opposite side)
  const rowStarts = [
    { rowIndex: 2, firstStart: 5, oppStart: 10 },
    { rowIndex: 3, firstStart: 15, oppStart: 20 },
    { rowIndex: 4, firstStart: 25, oppStart: 30 },
  ];

  for (const r of rowStarts) {
    for (let i = 0; i < 5; i++) {
      layoutSpec.push({
        num: r.firstStart + i,
        rowIndex: r.rowIndex,
        side: 'FIRST',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
      layoutSpec.push({
        num: r.oppStart + i,
        rowIndex: r.rowIndex,
        side: 'OPPOSITE',
        colIndex: i + 1,
        positionOrder: i + 1,
      });
    }
  }

  await prisma.seatLayout.upsert({
    where: { hallId },
    update: {
      rows: 4,
      columns: 5,
      aisleAfterCols: [2],
      entranceLabel: 'Entry Gate & Open Space',
    },
    create: {
      hallId,
      rows: 4,
      columns: 5,
      aisleAfterCols: [2],
      entranceLabel: 'Entry Gate & Open Space',
    },
  });

  for (const item of layoutSpec) {
    const seatNumber = `G-${String(item.num).padStart(2, '0')}`;
    await prisma.seat.upsert({
      where: { hallId_seatNumber: { hallId, seatNumber } },
      update: {
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
        isActive: true,
      },
      create: {
        hallId,
        seatNumber,
        rowIndex: item.rowIndex,
        colIndex: item.colIndex,
        side: item.side,
        positionOrder: item.positionOrder,
      },
    });
  }
}

async function seedTimeSlots(hallIds: string[]) {
  const slots = [
    {
      name: 'Full Day',
      startTime: '06:00',
      endTime: '22:00',
      isFullDay: true,
      isActive: true,
      displayOrder: 1,
    },
    {
      name: 'Morning Shift',
      startTime: '06:00',
      endTime: '14:00',
      isFullDay: false,
      isActive: false,
      displayOrder: 2,
    },
    {
      name: 'Afternoon Shift',
      startTime: '14:00',
      endTime: '22:00',
      isFullDay: false,
      isActive: false,
      displayOrder: 3,
    },
  ];

  for (const s of slots) {
    const slot = await prisma.studyTimeSlot.upsert({
      where: { name: s.name },
      update: {},
      create: s,
    });

    for (const hallId of hallIds) {
      await prisma.hallTimeSlot.upsert({
        where: { hallId_timeSlotId: { hallId, timeSlotId: slot.id } },
        update: {},
        create: {
          hallId,
          timeSlotId: slot.id,
          isActive: s.isFullDay,
        },
      });
    }
  }
}

async function seedMembershipPlans() {
  const existingCount = await prisma.membershipPlan.count();
  if (existingCount > 0) return;

  // Initial editable plan structures (inactive until administrator configures fees)
  await prisma.membershipPlan.createMany({
    data: [
      {
        name: '1 Month Plan',
        description: 'Standard monthly study hall membership.',
        durationValue: 1,
        durationUnit: 'MONTHS',
        baseFeePaise: 0,
        depositPaise: 0,
        discountPaise: 0,
        isActive: false,
        displayOrder: 1,
      },
      {
        name: '3 Months Plan',
        description: 'Quarterly study hall membership.',
        durationValue: 3,
        durationUnit: 'MONTHS',
        baseFeePaise: 0,
        depositPaise: 0,
        discountPaise: 0,
        isActive: false,
        displayOrder: 2,
      },
      {
        name: '6 Months Plan',
        description: 'Half-yearly study hall membership.',
        durationValue: 6,
        durationUnit: 'MONTHS',
        baseFeePaise: 0,
        depositPaise: 0,
        discountPaise: 0,
        isActive: false,
        displayOrder: 3,
      },
      {
        name: '12 Months Plan',
        description: 'Annual study hall membership.',
        durationValue: 12,
        durationUnit: 'MONTHS',
        baseFeePaise: 0,
        depositPaise: 0,
        discountPaise: 0,
        isActive: false,
        displayOrder: 4,
      },
    ],
  });
}

async function main() {
  const adminEmail = (
    process.env.ADMIN_EMAIL || 'pritishjadhav2006@gmail.com'
  )
    .trim()
    .toLowerCase();
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Pritish Jadhav';

  if (!adminPassword || adminPassword.length < 8) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD (minimum 8 characters) must be set in .env before running the seed script.',
    );
  }

  const otherAdmins = await prisma.user.findMany({
    where: {
      role: 'ADMIN',
      email: { not: adminEmail },
    },
    select: { id: true, email: true, studentProfile: { select: { id: true } } },
  });

  for (const other of otherAdmins) {
    await prisma.session.deleteMany({ where: { userId: other.id } });
    if (other.studentProfile) {
      await prisma.user.update({
        where: { id: other.id },
        data: { role: 'STUDENT' },
      });
    } else {
      await prisma.user.delete({ where: { id: other.id } });
    }
  }

  const passwordHash = await argon2.hash(adminPassword, {
    type: argon2.argon2id,
  });

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: 'ADMIN',
      isPrimaryAdmin: true,
      isActive: true,
      fullName: adminName,
      passwordHash,
    },
    create: {
      email: adminEmail,
      fullName: adminName,
      passwordHash,
      role: 'ADMIN',
      isPrimaryAdmin: true,
      isActive: true,
    },
  });

  await prisma.adminPermission.upsert({
    where: { userId: adminUser.id },
    update: { manageAdmins: true },
    create: {
      userId: adminUser.id,
      manageHalls: true,
      manageSeats: true,
      manageBookings: true,
      managePlans: true,
      verifyPayments: true,
      configureQr: true,
      applyDiscounts: true,
      processRefunds: true,
      viewReports: true,
      accessDocuments: true,
      manageAdmins: true,
    },
  });

  await prisma.paymentSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      recipientName: 'Sankalp Library',
      supportContact: '+91 7755999944',
    },
  });

  const halls = await seedHallsAndSeats();
  await seedTimeSlots(halls.map((h) => h.id));
  await seedMembershipPlans();

  console.log(
    `Seed complete: Primary Admin (${adminEmail}), ${halls.length} halls (127 seats), time slots, plan structures, and payment settings.`,
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
