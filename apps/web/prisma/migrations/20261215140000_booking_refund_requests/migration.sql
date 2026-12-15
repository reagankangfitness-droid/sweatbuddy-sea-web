ALTER TABLE "event_rsvps" ADD COLUMN "refund_requested_at" TIMESTAMP(3);
CREATE INDEX "event_rsvps_pending_refund_idx" ON "event_rsvps" ("refund_requested_at")
WHERE "refund_requested_at" IS NOT NULL AND "stripe_refund_id" IS NULL;
