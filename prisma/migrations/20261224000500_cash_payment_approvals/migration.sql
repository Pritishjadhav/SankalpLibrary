-- AlterTable
ALTER TABLE "Payment"
ADD COLUMN "cashReceiptNo" TEXT,
ADD COLUMN "isResubmission" BOOLEAN NOT NULL DEFAULT false;
