-- Phase 9: settings page (dry-run switch, business WhatsApp, password change).

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "businessWhatsapp" TEXT,
ADD COLUMN     "dryRun" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "sessionEpoch" INTEGER NOT NULL DEFAULT 0;
