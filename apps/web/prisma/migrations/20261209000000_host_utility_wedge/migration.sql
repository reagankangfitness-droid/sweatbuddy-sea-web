-- Phase 1 Host Utility Wedge: hosts, hosted_events, event_rsvps, and directory_sessions.hosted_event_id

CREATE TABLE IF NOT EXISTS "hosts" (
  "id" TEXT NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "name" VARCHAR(160),
  "club_name" VARCHAR(160),
  "phone" VARCHAR(40),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hosts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "hosts_email_key" ON "hosts"("email");

CREATE TABLE IF NOT EXISTS "hosted_events" (
  "id" TEXT NOT NULL,
  "host_id" TEXT NOT NULL,
  "slug" VARCHAR(160) NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "category" VARCHAR(60) NOT NULL DEFAULT 'social-fitness',
  "community_slug" VARCHAR(160),
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3),
  "location_name" VARCHAR(240) NOT NULL,
  "location_url" VARCHAR(500),
  "capacity" INTEGER,
  "price_cents" INTEGER NOT NULL DEFAULT 0,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'sgd',
  "waiver_text" TEXT NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "hosted_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hosted_events_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "hosts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "hosted_events_slug_key" ON "hosted_events"("slug");
CREATE INDEX IF NOT EXISTS "hosted_events_host_id_starts_at_idx" ON "hosted_events"("host_id", "starts_at");
CREATE INDEX IF NOT EXISTS "hosted_events_status_starts_at_idx" ON "hosted_events"("status", "starts_at");

CREATE TABLE IF NOT EXISTS "event_rsvps" (
  "id" TEXT NOT NULL,
  "hosted_event_id" TEXT NOT NULL,
  "ticket_code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "email" VARCHAR(255) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "waiver_accepted_at" TIMESTAMP(3) NOT NULL,
  "waiver_version" VARCHAR(20) NOT NULL DEFAULT 'v1',
  "status" VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED',
  "amount_cents" INTEGER NOT NULL DEFAULT 0,
  "currency" VARCHAR(10) NOT NULL DEFAULT 'sgd',
  "stripe_checkout_session_id" VARCHAR(255),
  "stripe_payment_intent_id" VARCHAR(255),
  "expires_at" TIMESTAMP(3),
  "paid_at" TIMESTAMP(3),
  "checked_in_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "event_rsvps_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_rsvps_hosted_event_id_fkey" FOREIGN KEY ("hosted_event_id") REFERENCES "hosted_events"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "event_rsvps_ticket_code_key" ON "event_rsvps"("ticket_code");
CREATE UNIQUE INDEX IF NOT EXISTS "event_rsvps_stripe_checkout_session_id_key" ON "event_rsvps"("stripe_checkout_session_id");
CREATE INDEX IF NOT EXISTS "event_rsvps_hosted_event_id_status_expires_at_idx" ON "event_rsvps"("hosted_event_id", "status", "expires_at");
CREATE INDEX IF NOT EXISTS "event_rsvps_hosted_event_id_email_idx" ON "event_rsvps"("hosted_event_id", "email");

ALTER TABLE "directory_sessions" ADD COLUMN IF NOT EXISTS "hosted_event_id" VARCHAR(40);
CREATE INDEX IF NOT EXISTS "directory_sessions_hosted_event_id_idx" ON "directory_sessions"("hosted_event_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'directory_sessions_hosted_event_id_fkey'
  ) THEN
    ALTER TABLE "directory_sessions"
      ADD CONSTRAINT "directory_sessions_hosted_event_id_fkey"
      FOREIGN KEY ("hosted_event_id") REFERENCES "hosted_events"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
