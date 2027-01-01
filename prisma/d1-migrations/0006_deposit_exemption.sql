-- Add student-level refundable deposit exemption tracking (non-destructive)
ALTER TABLE "User" ADD COLUMN "depositExempted" BOOLEAN NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "depositExemptedAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "depositExemptedById" TEXT;
ALTER TABLE "User" ADD COLUMN "depositExemptionNote" TEXT;
