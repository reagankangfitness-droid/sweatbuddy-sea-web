-- Additive: bookkeeping for the event reader (which community posts it has seen, and what it did)
CREATE TABLE IF NOT EXISTS "ingested_posts" (
  "id" TEXT NOT NULL,
  "postKey" VARCHAR(200) NOT NULL,
  "source" VARCHAR(20) NOT NULL,
  "channel" VARCHAR(100) NOT NULL,
  "messageId" INTEGER NOT NULL,
  "communitySlug" VARCHAR(160) NOT NULL,
  "postUrl" VARCHAR(500) NOT NULL,
  "postedAt" TIMESTAMP(3) NOT NULL,
  "contentHash" VARCHAR(64) NOT NULL,
  "outcome" VARCHAR(20) NOT NULL,
  "detail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ingested_posts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ingested_posts_postKey_key" ON "ingested_posts"("postKey");
CREATE INDEX IF NOT EXISTS "ingested_posts_source_channel_messageId_idx" ON "ingested_posts"("source", "channel", "messageId");
CREATE INDEX IF NOT EXISTS "ingested_posts_outcome_idx" ON "ingested_posts"("outcome");
