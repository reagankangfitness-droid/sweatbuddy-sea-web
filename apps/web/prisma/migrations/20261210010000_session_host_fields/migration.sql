-- Additive: lets a session come from an organiser that is not (yet) a listed community
ALTER TABLE "directory_sessions" ADD COLUMN IF NOT EXISTS "hostName" VARCHAR(200);
ALTER TABLE "directory_sessions" ADD COLUMN IF NOT EXISTS "category" VARCHAR(40);
