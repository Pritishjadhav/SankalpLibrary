import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';

const isRemote = process.argv.includes('--remote');
const PBKDF2_ITERATIONS = 100_000;

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function hashPbkdf2(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  const b64Salt = salt.toString('base64').replace(/=+$/, '');
  const b64Hash = derived.toString('base64').replace(/=+$/, '');
  return `$pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64Salt}$${b64Hash}`;
}

function buildSeatSpecs() {
  const specs = [];

  // HALL-01: 60 seats (R1: 01-06 & 07-12; R2-R4: zigzag)
  for (let i = 0; i < 6; i++) {
    specs.push({ hallId: 'hall-01', id: `seat-h1-${1 + i}`, num: `C-${String(1 + i).padStart(2, '0')}`, r: 1, s: 'FIRST', c: 3 + i, p: i + 1 });
    specs.push({ hallId: 'hall-01', id: `seat-h1-${7 + i}`, num: `C-${String(7 + i).padStart(2, '0')}`, r: 1, s: 'OPPOSITE', c: 3 + i, p: i + 1 });
  }
  for (const row of [
    { r: 2, firstEnd: 20, oppStart: 21 },
    { r: 3, firstEnd: 36, oppStart: 37 },
    { r: 4, firstEnd: 52, oppStart: 53 },
  ]) {
    for (let i = 0; i < 8; i++) {
      const f = row.firstEnd - i;
      const o = row.oppStart + i;
      specs.push({ hallId: 'hall-01', id: `seat-h1-${f}`, num: `C-${String(f).padStart(2, '0')}`, r: row.r, s: 'FIRST', c: i + 1, p: i + 1 });
      specs.push({ hallId: 'hall-01', id: `seat-h1-${o}`, num: `C-${String(o).padStart(2, '0')}`, r: row.r, s: 'OPPOSITE', c: i + 1, p: i + 1 });
    }
  }

  // HALL-02: 33 seats (R1: 01-03; R2-R4: zigzag)
  for (let i = 0; i < 3; i++) {
    specs.push({ hallId: 'hall-02', id: `seat-h2-${1 + i}`, num: `B-${String(1 + i).padStart(2, '0')}`, r: 1, s: 'FIRST', c: 3 + i, p: i + 1 });
  }
  for (const row of [
    { r: 2, firstEnd: 8, oppStart: 9 },
    { r: 3, firstEnd: 18, oppStart: 19 },
    { r: 4, firstEnd: 28, oppStart: 29 },
  ]) {
    for (let i = 0; i < 5; i++) {
      const f = row.firstEnd - i;
      const o = row.oppStart + i;
      specs.push({ hallId: 'hall-02', id: `seat-h2-${f}`, num: `B-${String(f).padStart(2, '0')}`, r: row.r, s: 'FIRST', c: i + 1, p: i + 1 });
      specs.push({ hallId: 'hall-02', id: `seat-h2-${o}`, num: `B-${String(o).padStart(2, '0')}`, r: row.r, s: 'OPPOSITE', c: i + 1, p: i + 1 });
    }
  }

  // HALL-03: 34 seats (R1: 01-04; R2-R4: zigzag)
  for (let i = 0; i < 4; i++) {
    specs.push({ hallId: 'hall-03', id: `seat-h3-${1 + i}`, num: `G-${String(1 + i).padStart(2, '0')}`, r: 1, s: 'FIRST', c: 2 + i, p: i + 1 });
  }
  for (const row of [
    { r: 2, firstEnd: 9, oppStart: 10 },
    { r: 3, firstEnd: 19, oppStart: 20 },
    { r: 4, firstEnd: 29, oppStart: 30 },
  ]) {
    for (let i = 0; i < 5; i++) {
      const f = row.firstEnd - i;
      const o = row.oppStart + i;
      specs.push({ hallId: 'hall-03', id: `seat-h3-${f}`, num: `G-${String(f).padStart(2, '0')}`, r: row.r, s: 'FIRST', c: i + 1, p: i + 1 });
      specs.push({ hallId: 'hall-03', id: `seat-h3-${o}`, num: `G-${String(o).padStart(2, '0')}`, r: row.r, s: 'OPPOSITE', c: i + 1, p: i + 1 });
    }
  }

  return specs;
}

function run() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'pritishjadhav2006@gmail.com').trim().toLowerCase();
  const adminPassword = process.env.ADMIN_INITIAL_PASSWORD;
  const adminName = process.env.ADMIN_NAME?.trim() || 'Pritish Jadhav';

  if (!adminPassword || adminPassword.length < 8) {
    throw new Error('ADMIN_INITIAL_PASSWORD (min 8 chars) must be set in .env or environment.');
  }

  const passwordHash = hashPbkdf2(adminPassword);
  const stmts = [];

  // Primary Admin & Permissions (INSERT OR IGNORE so repeated seeding never overwrites existing admin credentials)
  stmts.push(`INSERT OR IGNORE INTO "User" ("id","fullName","email","passwordHash","role","isPrimaryAdmin","isActive","mustChangePassword","createdAt","updatedAt")
VALUES ('admin-primary',${sqlStr(adminName)},${sqlStr(adminEmail)},${sqlStr(passwordHash)},'ADMIN',1,1,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);

  stmts.push(`INSERT OR IGNORE INTO "AdminPermission" ("id","userId","manageHalls","manageSeats","manageBookings","managePlans","verifyPayments","configureQr","applyDiscounts","processRefunds","viewReports","accessDocuments","manageAdmins","createdAt","updatedAt")
VALUES ('perm-admin-primary',(SELECT "id" FROM "User" WHERE "email"=${sqlStr(adminEmail)}),1,1,1,1,1,1,1,1,1,1,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);

  // 3 Halls & SeatLayouts
  const halls = [
    { id: 'hall-01', code: 'HALL-01', name: 'Hall 01 — Combined Study Hall', desc: 'Quiet combined study hall suitable for both boys and girls preparing for competitive and academic examinations.', gender: 'BOYS_AND_GIRLS', cap: 60, rows: 4, cols: 8, aisle: '[3]', ent: 'Entrance Door & Open Walking Space', order: 1 },
    { id: 'hall-02', code: 'HALL-02', name: 'Hall 02 — Boys Study Hall', desc: 'Dedicated boys-only study hall with individual reading cabins and disciplined silence.', gender: 'BOYS_ONLY', cap: 33, rows: 4, cols: 5, aisle: '[2]', ent: 'Entrance Door & Open Walking Space', order: 2 },
    { id: 'hall-03', code: 'HALL-03', name: 'Hall 03 — Girls Study Hall', desc: 'Dedicated, secure girls-only study hall designed for peaceful, uninterrupted study.', gender: 'GIRLS_ONLY', cap: 34, rows: 4, cols: 5, aisle: '[2]', ent: 'Entry Gate & Open Space', order: 3 },
  ];

  for (const h of halls) {
    stmts.push(`INSERT OR IGNORE INTO "Hall" ("id","code","name","description","genderEligibility","totalCapacity","supportsTimeSlots","allowSharedSlotBooking","isActive","displayOrder","createdAt","updatedAt")
VALUES (${sqlStr(h.id)},${sqlStr(h.code)},${sqlStr(h.name)},${sqlStr(h.desc)},${sqlStr(h.gender)},${h.cap},0,0,1,${h.order},CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);

    stmts.push(`INSERT OR IGNORE INTO "SeatLayout" ("id","hallId","rows","columns","aisleAfterCols","entranceLabel","updatedAt")
VALUES (${sqlStr('layout-' + h.id)},${sqlStr(h.id)},${h.rows},${h.cols},${sqlStr(h.aisle)},${sqlStr(h.ent)},CURRENT_TIMESTAMP);`);
  }

  // 127 Seats
  for (const s of buildSeatSpecs()) {
    stmts.push(`INSERT OR IGNORE INTO "Seat" ("id","hallId","seatNumber","rowIndex","colIndex","side","positionOrder","status","isActive","createdAt","updatedAt")
VALUES (${sqlStr(s.id)},${sqlStr(s.hallId)},${sqlStr(s.num)},${s.r},${s.c},${sqlStr(s.s)},${s.p},'AVAILABLE',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);
  }

  // Time Slots
  const slots = [
    { id: 'slot-full', name: 'Full Day Access', start: '06:00', end: '22:00', full: 1, active: 1, order: 1 },
    { id: 'slot-morning', name: 'Morning Shift', start: '06:00', end: '14:00', full: 0, active: 0, order: 2 },
    { id: 'slot-afternoon', name: 'Afternoon Shift', start: '14:00', end: '22:00', full: 0, active: 0, order: 3 },
  ];
  for (const sl of slots) {
    stmts.push(`INSERT OR IGNORE INTO "StudyTimeSlot" ("id","name","startTime","endTime","isFullDay","isActive","displayOrder","createdAt","updatedAt")
VALUES (${sqlStr(sl.id)},${sqlStr(sl.name)},${sqlStr(sl.start)},${sqlStr(sl.end)},${sl.full},${sl.active},${sl.order},CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);
    for (const h of halls) {
      stmts.push(`INSERT OR IGNORE INTO "HallTimeSlot" ("id","hallId","timeSlotId","isActive")
VALUES (${sqlStr(`hts-${h.id}-${sl.id}`)},${sqlStr(h.id)},${sqlStr(sl.id)},${sl.full});`);
    }
  }

  // Membership Plans (initial inactive templates)
  const plans = [
    { id: 'plan-1m', name: '1 Month Plan', desc: 'Standard monthly study hall membership.', val: 1, order: 1 },
    { id: 'plan-3m', name: '3 Months Plan', desc: 'Quarterly study hall membership.', val: 3, order: 2 },
    { id: 'plan-6m', name: '6 Months Plan', desc: 'Half-yearly study hall membership.', val: 6, order: 3 },
    { id: 'plan-12m', name: '12 Months Plan', desc: 'Annual study hall membership.', val: 12, order: 4 },
  ];
  for (const p of plans) {
    stmts.push(`INSERT OR IGNORE INTO "MembershipPlan" ("id","name","description","durationValue","durationUnit","baseFeePaise","depositPaise","discountPaise","isActive","displayOrder","createdAt","updatedAt")
VALUES (${sqlStr(p.id)},${sqlStr(p.name)},${sqlStr(p.desc)},${p.val},'MONTHS',0,0,0,0,${p.order},CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);
  }

  // Payment Settings
  stmts.push(`INSERT OR IGNORE INTO "PaymentSettings" ("id","recipientName","updatedAt")
VALUES ('default','Sankalp Abhyasika',CURRENT_TIMESTAMP);`);

  const tmpFile = '/tmp/sankalp-d1-seed.sql';
  fs.writeFileSync(tmpFile, stmts.join('\n'));
  try {
    const args = ['wrangler', 'd1', 'execute', 'sankalp-abhyasika-db', isRemote ? '--remote' : '--local', `--file=${tmpFile}`];
    execFileSync('npx', args, { stdio: 'inherit' });
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

run();
