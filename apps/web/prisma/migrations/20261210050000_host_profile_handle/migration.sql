-- Additive migration for unified SweatBuddies user/host profile & public /h/[handle] calendar page

ALTER TABLE "hosts"
  ADD COLUMN IF NOT EXISTS "handle" VARCHAR(60),
  ADD COLUMN IF NOT EXISTS "bio" TEXT,
  ADD COLUMN IF NOT EXISTS "instagram" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "home_area" VARCHAR(80);

CREATE UNIQUE INDEX IF NOT EXISTS "hosts_handle_key" ON "hosts"("handle");
