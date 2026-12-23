-- AlterTable
ALTER TABLE "Notification"
ADD COLUMN "bookingId" TEXT,
ADD COLUMN "paymentId" TEXT,
ADD COLUMN "eventKey" TEXT,
ADD COLUMN "metadata" JSONB,
ADD COLUMN "readAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_eventKey_key" ON "Notification"("userId", "eventKey");
