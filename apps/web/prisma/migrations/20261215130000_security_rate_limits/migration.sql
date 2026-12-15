CREATE TABLE "security_rate_limits" (
    "key" VARCHAR(64) NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expires_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "security_rate_limits_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "security_rate_limits_expires_at_idx" ON "security_rate_limits"("expires_at");
