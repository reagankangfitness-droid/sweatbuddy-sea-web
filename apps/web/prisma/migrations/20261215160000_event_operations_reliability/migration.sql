BEGIN;

ALTER TABLE "event_rsvps"
  ADD COLUMN "stripe_refund_status" VARCHAR(30),
  ADD COLUMN "refund_checked_at" TIMESTAMP(3),
  ADD COLUMN "checkout_closed_at" TIMESTAMP(3),
  ADD COLUMN "checkout_cleanup_attempted_at" TIMESTAMP(3),
  ADD COLUMN "cancellation_reason" VARCHAR(40);

-- Previously, a refund ID was treated as proof of completion. Reconcile those
-- records with Stripe before continuing to present them as completed refunds.
UPDATE "event_rsvps"
SET "stripe_refund_status" = 'unknown',
    "refund_requested_at" = COALESCE("refund_requested_at", "refunded_at", CURRENT_TIMESTAMP),
    "refunded_at" = NULL
WHERE "stripe_refund_id" IS NOT NULL;

-- Operational cancellation recovery runs in the new worker after cutover. Do
-- not authorize new refunds while an older deployment may still be serving.

CREATE INDEX "event_rsvps_status_refund_checked_at_idx"
  ON "event_rsvps"("status", "refund_checked_at");
CREATE INDEX "event_rsvps_cancellation_reason_checkout_closed_at_idx"
  ON "event_rsvps"("cancellation_reason", "checkout_closed_at");

CREATE TABLE "event_email_deliveries" (
  "id" TEXT NOT NULL,
  "rsvp_id" TEXT NOT NULL,
  "kind" VARCHAR(30) NOT NULL,
  "version" TIMESTAMP(3) NOT NULL,
  "payload" JSONB NOT NULL,
  "sent_at" TIMESTAMP(3),
  "claimed_at" TIMESTAMP(3),
  "claim_token" VARCHAR(40),
  "last_attempt_at" TIMESTAMP(3),
  "last_error" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "event_email_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "event_email_deliveries_rsvp_id_fkey"
    FOREIGN KEY ("rsvp_id") REFERENCES "event_rsvps"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "event_email_deliveries_rsvp_id_kind_version_key"
  ON "event_email_deliveries"("rsvp_id", "kind", "version");
CREATE INDEX "event_email_deliveries_sent_at_claimed_at_idx"
  ON "event_email_deliveries"("sent_at", "claimed_at");

CREATE TABLE "unassigned_checkout_refunds" (
  "checkout_session_id" VARCHAR(255) NOT NULL,
  "stripe_payment_intent_id" VARCHAR(255) NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "stripe_refund_id" VARCHAR(120),
  "stripe_refund_status" VARCHAR(30),
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "checked_at" TIMESTAMP(3),
  "refunded_at" TIMESTAMP(3),
  "last_error" VARCHAR(500),
  CONSTRAINT "unassigned_checkout_refunds_pkey" PRIMARY KEY ("checkout_session_id")
);
CREATE INDEX "unassigned_checkout_refunds_stripe_refund_status_checked_at_idx"
  ON "unassigned_checkout_refunds"("stripe_refund_status", "checked_at");
CREATE INDEX "unassigned_checkout_refunds_stripe_payment_intent_id_idx"
  ON "unassigned_checkout_refunds"("stripe_payment_intent_id");

COMMIT;
