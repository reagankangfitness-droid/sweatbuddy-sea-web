-- Additive: the admin's standing decision (trusted / blocked) about an organiser that is not a listed community.
CREATE TABLE IF NOT EXISTS "ingest_host_rules" (
  "id" TEXT NOT NULL,
  "hostKey" VARCHAR(200) NOT NULL,
  "hostName" VARCHAR(200) NOT NULL,
  "verdict" VARCHAR(20) NOT NULL,
  "feedKey" VARCHAR(200),
  "note" VARCHAR(300),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ingest_host_rules_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ingest_host_rules_hostKey_key" ON "ingest_host_rules"("hostKey");
