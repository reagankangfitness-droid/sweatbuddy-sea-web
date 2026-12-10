-- Badminton is no longer part of racquet sports. Hide the one listed badminton community.
-- Not deleted: it can be restored from /admin. Its weekly sessions stop showing with it.
UPDATE "communities"
SET "isActive" = false, "moderationStatus" = 'UNDER_REVIEW'
WHERE "slug" = 'badminton-serangoon';
