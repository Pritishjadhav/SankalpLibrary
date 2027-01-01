-- Non-destructive soft-delete / void support for Payment records
ALTER TABLE "Payment" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "Payment" ADD COLUMN "deletedById" TEXT;
ALTER TABLE "Payment" ADD COLUMN "deletionReason" TEXT;
CREATE INDEX IF NOT EXISTS "Payment_deletedAt_idx" ON "Payment"("deletedAt");
