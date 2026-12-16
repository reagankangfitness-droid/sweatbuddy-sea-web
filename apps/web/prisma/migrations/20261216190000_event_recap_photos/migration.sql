CREATE TABLE "event_recap_photos" (
  "hosted_event_id" TEXT NOT NULL,
  "jpeg" BYTEA NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "event_recap_photos_pkey" PRIMARY KEY ("hosted_event_id"),
  CONSTRAINT "event_recap_photos_hosted_event_id_fkey"
    FOREIGN KEY ("hosted_event_id") REFERENCES "hosted_events"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
