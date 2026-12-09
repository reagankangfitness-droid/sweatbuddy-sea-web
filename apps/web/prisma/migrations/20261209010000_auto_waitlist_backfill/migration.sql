-- Additive migration for Auto-Waitlist & 1-Click Cancel/Backfill on event_rsvps

ALTER TABLE "event_rsvps"
  ADD COLUMN IF NOT EXISTS "promoted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "event_rsvps_hosted_event_id_status_created_at_idx"
  ON "event_rsvps"("hosted_event_id", "status", "created_at");
