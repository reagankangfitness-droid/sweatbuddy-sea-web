-- CreateTable
CREATE TABLE "curation_reviews" (
    "sessionId" TEXT NOT NULL,
    "action" VARCHAR(20) NOT NULL,
    "verificationNote" TEXT,
    "sessionVersion" TIMESTAMP(3) NOT NULL,
    "targetVersion" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "curation_reviews_pkey" PRIMARY KEY ("sessionId")
);

-- CreateTable
CREATE TABLE "curation_import_runs" (
    "id" TEXT NOT NULL,
    "source" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "dryRun" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "summary" JSONB,

    CONSTRAINT "curation_import_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "curation_reviews_action_reviewedAt_idx" ON "curation_reviews"("action", "reviewedAt");

-- CreateIndex
CREATE INDEX "curation_import_runs_source_startedAt_idx" ON "curation_import_runs"("source", "startedAt");
