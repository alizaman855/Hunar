-- Phase 3: one-off email sending.

-- AlterEnum: claimed by a sender, between QUEUED and SENT/FAILED.
ALTER TYPE "EmailStatus" ADD VALUE 'SENDING' AFTER 'QUEUED';

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN "fromName" TEXT NOT NULL DEFAULT 'Hunar';
ALTER TABLE "EmailMessage" ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "workspaceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "EmailMessage_idempotencyKey_key" ON "EmailMessage"("idempotencyKey");
CREATE INDEX "EmailMessage_workspaceId_createdAt_idx" ON "EmailMessage"("workspaceId", "createdAt");

-- AddForeignKey
ALTER TABLE "EmailMessage" ADD CONSTRAINT "EmailMessage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill from the lead for any existing outgoing mail
UPDATE "EmailMessage" e SET "workspaceId" = l."workspaceId" FROM "Lead" l WHERE e."leadId" = l.id AND e."workspaceId" IS NULL;

-- Per-workspace sender names
UPDATE "Workspace" SET "fromName" = 'TheHunar' WHERE handle = 'thehunar.pk';
UPDATE "Workspace" SET "fromName" = 'TheHunar Leather' WHERE handle = 'thehunarleather';
UPDATE "Workspace" SET "fromName" = 'Hunar Instruments' WHERE handle = 'hunarinstruments';

-- Signatures: switch to the brand names, only where still the original seed text.
UPDATE "Workspace"
SET "defaultSignature" = 'TheHunar' || chr(10) || 'Leather & fight gear · Sialkot, Pakistan' || chr(10) || 'instagram.com/thehunar.pk'
WHERE "defaultSignature" = 'Hunar Team' || chr(10) || 'Hunar · Sialkot, Pakistan' || chr(10) || 'instagram.com/thehunar.pk';
UPDATE "Workspace"
SET "defaultSignature" = 'TheHunar Leather' || chr(10) || 'Leather & fight gear · Sialkot, Pakistan' || chr(10) || 'instagram.com/thehunarleather'
WHERE "defaultSignature" = 'Hunar Team' || chr(10) || 'Hunar Leather · Sialkot, Pakistan' || chr(10) || 'instagram.com/thehunarleather';
UPDATE "Workspace"
SET "defaultSignature" = 'Hunar Instruments' || chr(10) || 'Barber, beauty & dental instruments · Sialkot, Pakistan' || chr(10) || 'instagram.com/hunarinstruments'
WHERE "defaultSignature" = 'Hunar Team' || chr(10) || 'Hunar Instruments · Sialkot, Pakistan' || chr(10) || 'instagram.com/hunarinstruments';
