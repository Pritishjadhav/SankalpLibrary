-- Non-destructive migration for smart identity verification, OCR metadata, and ongoing education status
ALTER TABLE "StudentProfile" ADD COLUMN "detectedIdProofType" TEXT;
ALTER TABLE "StudentProfile" ADD COLUMN "idProofName" TEXT;
ALTER TABLE "StudentProfile" ADD COLUMN "idDetectionStatus" TEXT;
ALTER TABLE "StudentProfile" ADD COLUMN "idOcrStatus" TEXT;
ALTER TABLE "StudentProfile" ADD COLUMN "idConfirmedByStudent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "StudentProfile" ADD COLUMN "educationOngoing" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "StudentDocument" ADD COLUMN "idProofName" TEXT;
