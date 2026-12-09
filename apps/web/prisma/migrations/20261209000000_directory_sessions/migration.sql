-- Additive: weekly schedule + agent drafts for /this-week
CREATE TABLE IF NOT EXISTS "directory_sessions" (
  "id" TEXT NOT NULL,
  "communitySlug" VARCHAR(160) NOT NULL,
  "kind" VARCHAR(20) NOT NULL DEFAULT 'RECURRING',
  "status" VARCHAR(20) NOT NULL DEFAULT 'LIVE',
  "weekday" VARCHAR(3),
  "eventDate" VARCHAR(10),
  "startTime" VARCHAR(5),
  "endTime" VARCHAR(5),
  "title" VARCHAR(200) NOT NULL DEFAULT '',
  "place" VARCHAR(300) NOT NULL DEFAULT '',
  "note" VARCHAR(300),
  "approxTime" BOOLEAN NOT NULL DEFAULT false,
  "pausedUntil" VARCHAR(10),
  "targetId" VARCHAR(40),
  "sourceUrl" VARCHAR(500),
  "reason" TEXT,
  "createdBy" VARCHAR(20) NOT NULL DEFAULT 'admin',
  "confirmedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "directory_sessions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "directory_sessions_status_kind_idx" ON "directory_sessions"("status", "kind");
CREATE INDEX IF NOT EXISTS "directory_sessions_communitySlug_idx" ON "directory_sessions"("communitySlug");
