-- Additive migration for Live Map Interactivity (1-tap "I'm going" pulses & live status beacons)

CREATE TABLE IF NOT EXISTS "session_pulses" (
  "id" TEXT NOT NULL,
  "occurrence_key" VARCHAR(200) NOT NULL,
  "visitor_token" VARCHAR(80) NOT NULL,
  "first_name" VARCHAR(60) NOT NULL,
  "going_solo" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "session_pulses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "session_pulses_occurrence_key_visitor_token_key"
  ON "session_pulses"("occurrence_key", "visitor_token");

CREATE INDEX IF NOT EXISTS "session_pulses_occurrence_key_idx"
  ON "session_pulses"("occurrence_key");

CREATE TABLE IF NOT EXISTS "session_status_beacons" (
  "id" TEXT NOT NULL,
  "occurrence_key" VARCHAR(200) NOT NULL,
  "status" VARCHAR(30) NOT NULL,
  "note" VARCHAR(160),
  "reported_by" VARCHAR(60) NOT NULL,
  "visitor_token" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "session_status_beacons_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "session_status_beacons_occurrence_key_created_at_idx"
  ON "session_status_beacons"("occurrence_key", "created_at");
