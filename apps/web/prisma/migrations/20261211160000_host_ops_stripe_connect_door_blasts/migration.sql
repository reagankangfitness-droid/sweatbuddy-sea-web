-- Host Operations Expansion: Stripe Connect, Shareable Door Token, 24h Reminders,
-- Email Blasts, Automated Refunds, and Immutable Waiver Audit Trail.

ALTER TABLE "hosts"
  ADD COLUMN IF NOT EXISTS "stripe_account_id" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "stripe_charges_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "hosts_stripe_account_id_key"
  ON "hosts"("stripe_account_id");

ALTER TABLE "hosted_events"
  ADD COLUMN IF NOT EXISTS "door_token" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "reminder_24h_sent_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "hosted_events_door_token_key"
  ON "hosted_events"("door_token");

ALTER TABLE "event_rsvps"
  ADD COLUMN IF NOT EXISTS "waiver_ip" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "waiver_snapshot" TEXT,
  ADD COLUMN IF NOT EXISTS "stripe_refund_id" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "refunded_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "host_event_blasts" (
  "id" TEXT NOT NULL,
  "hosted_event_id" TEXT NOT NULL,
  "subject" VARCHAR(200) NOT NULL,
  "body" TEXT NOT NULL,
  "audience" VARCHAR(24) NOT NULL DEFAULT 'confirmed',
  "recipient_count" INTEGER NOT NULL DEFAULT 0,
  "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "host_event_blasts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "host_event_blasts_hosted_event_id_sent_at_idx"
  ON "host_event_blasts"("hosted_event_id", "sent_at");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'host_event_blasts_hosted_event_id_fkey'
  ) THEN
    ALTER TABLE "host_event_blasts"
      ADD CONSTRAINT "host_event_blasts_hosted_event_id_fkey"
      FOREIGN KEY ("hosted_event_id") REFERENCES "hosted_events"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
