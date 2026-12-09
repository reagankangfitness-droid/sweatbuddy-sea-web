-- Additive migration for SweatBuddies v2 Directory structured community fields & reports
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "region" VARCHAR(80);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "meetingPoint" VARCHAR(240);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "scheduleDays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "scheduleTimeOfDay" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "paceOrLevel" VARCHAR(180);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "priceDetails" VARCHAR(240);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "soloFriendly" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "bestFor" TEXT;
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "whatToExpect" TEXT;
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "sourceLabel" VARCHAR(120);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "stravaUrl" VARCHAR(500);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "telegramUrl" VARCHAR(500);
ALTER TABLE "communities" ADD COLUMN IF NOT EXISTS "whatsappUrl" VARCHAR(500);

ALTER TABLE "communities" ALTER COLUMN "createdById" DROP NOT NULL;

CREATE TABLE IF NOT EXISTS "directory_reports" (
  "id" TEXT NOT NULL,
  "communitySlug" VARCHAR(160) NOT NULL,
  "communityName" VARCHAR(160) NOT NULL,
  "issueType" VARCHAR(60) NOT NULL DEFAULT 'outdated',
  "details" TEXT,
  "reporterEmail" VARCHAR(255),
  "status" VARCHAR(30) NOT NULL DEFAULT 'OPEN',
  "adminNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "directory_reports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "directory_reports_status_createdAt_idx" ON "directory_reports"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "directory_reports_communitySlug_idx" ON "directory_reports"("communitySlug");
