-- Non-destructive migration:
-- 1. Replace global User.email unique index with partial unique index for active (non-deleted) users
--    so deleted students can re-register with the same email while preventing duplicate active accounts.
-- 2. Add AdmissionType and offline deposit verification tracking columns to Booking.

DROP INDEX IF EXISTS "User_email_key";
CREATE INDEX IF NOT EXISTS "User_email_idx" ON "User"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "User_active_email_unique"
ON "User"("email")
WHERE "deletedAt" IS NULL;

ALTER TABLE "Booking" ADD COLUMN "admissionType" TEXT NOT NULL DEFAULT 'NEW_ADMISSION';
ALTER TABLE "Booking" ADD COLUMN "depositVerificationStatus" TEXT NOT NULL DEFAULT 'NOT_APPLICABLE';
ALTER TABLE "Booking" ADD COLUMN "verifiedDepositPaise" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Booking" ADD COLUMN "depositVerifiedAt" DATETIME;
ALTER TABLE "Booking" ADD COLUMN "depositVerifiedById" TEXT;
ALTER TABLE "Booking" ADD COLUMN "depositVerificationNote" TEXT;
ALTER TABLE "Booking" ADD COLUMN "depositPaidMethod" TEXT;
ALTER TABLE "Booking" ADD COLUMN "depositPaidDate" DATETIME;
