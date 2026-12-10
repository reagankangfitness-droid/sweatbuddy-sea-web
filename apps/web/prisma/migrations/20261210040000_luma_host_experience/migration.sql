-- Additive migration for Luma-style SweatBuddies hosting experience:
-- covers, exact SG coordinates, Live Map toggle, structured sweat chips, recurring series, and solo RSVP indicator.

ALTER TABLE "hosted_events"
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "cover_image" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "listed_on_map" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sweat_tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "pace_or_level" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "wet_weather_plan" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "solo_friendly" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "series_id" VARCHAR(60);

CREATE INDEX IF NOT EXISTS "hosted_events_series_id_idx" ON "hosted_events"("series_id");

ALTER TABLE "event_rsvps"
  ADD COLUMN IF NOT EXISTS "going_solo" BOOLEAN NOT NULL DEFAULT false;
