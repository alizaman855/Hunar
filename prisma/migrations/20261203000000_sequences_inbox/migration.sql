-- Phase 4: sequence threading + reply handling.

-- AlterTable
ALTER TABLE "EmailMessage" ADD COLUMN "references" TEXT,
ADD COLUMN "readAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "EmailMessage_direction_readAt_idx" ON "EmailMessage"("direction", "readAt");
