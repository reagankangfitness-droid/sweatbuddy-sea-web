-- Additive migration for fitness/wellness vertical host features:
-- 1. Simplified pace/level/wave group buckets on hosted_events + group_label on event_rsvps
-- 2. Safety & route logistics: route_url, require_emergency_contact, emergency contact & typed waiver signature
-- 3. Cancellation cutoff hours on hosted_events

ALTER TABLE "hosted_events"
  ADD COLUMN IF NOT EXISTS "route_url" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "require_emergency_contact" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cancel_cutoff_hours" INTEGER,
  ADD COLUMN IF NOT EXISTS "group_buckets" JSONB;

ALTER TABLE "event_rsvps"
  ADD COLUMN IF NOT EXISTS "group_label" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "emergency_contact_name" VARCHAR(160),
  ADD COLUMN IF NOT EXISTS "emergency_contact_phone" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "waiver_signed_name" VARCHAR(160);

CREATE INDEX IF NOT EXISTS "event_rsvps_hosted_event_id_group_label_status_idx"
  ON "event_rsvps"("hosted_event_id", "group_label", "status");
