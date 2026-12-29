-- Additive migration for TripMate AI Commerce, Payment Gateway (Razorpay),
-- Provider Booking Orchestration, E-Tickets/Vouchers, Cancellations & Refunds.
-- Preserves all existing tables and rows; strictly additive and idempotent.

ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "base_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "tax_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "service_fee_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "provider_fee_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "discount_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "coupon_code" text;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "payment_status" text DEFAULT 'CREATED' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "ticket_status" text DEFAULT 'NOT_ISSUED' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancellation_policy" text DEFAULT 'Standard provider cancellation rules apply.' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "terms_accepted_at" timestamp with time zone;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "price_change_approved_at" timestamp with time zone;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "seats_or_rooms" text DEFAULT '' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "travel_date_time" text DEFAULT '' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "provider_payment_flow" text DEFAULT 'unavailable' NOT NULL;
CREATE INDEX IF NOT EXISTS "bookings_payment_status_idx" ON "bookings" ("payment_status");

ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "payment_reference" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "amount_paise" integer;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "razorpay_signature_hash" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "failure_code" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "failure_reason" text;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refunded_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "authorized_at" timestamp with time zone;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "captured_at" timestamp with time zone;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "webhook_event_id" text;
CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_payment_unique_idx" ON "payments" ("provider_payment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_payment_reference_unique_idx" ON "payments" ("payment_reference");

ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_reference" text;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "refund_type" text DEFAULT 'FULL' NOT NULL;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "cancellation_fee_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "provider_cancellation_ref" text;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "initiated_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "failure_reason" text;
ALTER TABLE "refunds" ADD COLUMN IF NOT EXISTS "processed_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "refunds_booking_idx" ON "refunds" ("booking_id");
CREATE UNIQUE INDEX IF NOT EXISTS "refunds_refund_reference_unique_idx" ON "refunds" ("refund_reference");

CREATE TABLE IF NOT EXISTS "booking_passengers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "full_name" text NOT NULL,
  "passenger_type" text DEFAULT 'ADULT' NOT NULL,
  "gender" text DEFAULT '' NOT NULL,
  "age" integer,
  "date_of_birth" text DEFAULT '' NOT NULL,
  "email" text DEFAULT '' NOT NULL,
  "phone" text DEFAULT '' NOT NULL,
  "nationality" text DEFAULT 'IN' NOT NULL,
  "id_doc_type" text DEFAULT '' NOT NULL,
  "id_doc_last4" text DEFAULT '' NOT NULL,
  "seat_preference" text DEFAULT '' NOT NULL,
  "assigned_seat_or_berth" text DEFAULT '' NOT NULL,
  "meal_preference" text DEFAULT '' NOT NULL,
  "baggage_selection" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "booking_passengers_booking_idx" ON "booking_passengers" ("booking_id");

CREATE TABLE IF NOT EXISTS "booking_guests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "full_name" text NOT NULL,
  "is_primary_guest" boolean DEFAULT false NOT NULL,
  "guest_type" text DEFAULT 'ADULT' NOT NULL,
  "room_number_label" text DEFAULT 'Room 1' NOT NULL,
  "room_category" text DEFAULT '' NOT NULL,
  "email" text DEFAULT '' NOT NULL,
  "phone" text DEFAULT '' NOT NULL,
  "special_requests" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "booking_guests_booking_idx" ON "booking_guests" ("booking_id");

CREATE TABLE IF NOT EXISTS "provider_bookings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "provider_code" text NOT NULL,
  "category" text NOT NULL,
  "idempotency_key" text NOT NULL UNIQUE,
  "provider_offer_id" text DEFAULT '' NOT NULL,
  "provider_order_ref" text,
  "provider_pnr" text,
  "provider_eticket_number" text,
  "provider_status" text DEFAULT 'PENDING' NOT NULL,
  "hold_expires_at" timestamp with time zone,
  "supports_hold" boolean DEFAULT false NOT NULL,
  "supports_direct_booking" boolean DEFAULT false NOT NULL,
  "is_official_confirmation" boolean DEFAULT false NOT NULL,
  "payment_flow" text DEFAULT 'unavailable' NOT NULL,
  "last_checked_at" timestamp with time zone,
  "error_code" text,
  "error_message" text,
  "sanitized_response" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "provider_bookings_booking_idx" ON "provider_bookings" ("booking_id");
CREATE INDEX IF NOT EXISTS "provider_bookings_status_idx" ON "provider_bookings" ("provider_status");
CREATE INDEX IF NOT EXISTS "provider_bookings_pnr_idx" ON "provider_bookings" ("provider_pnr");

CREATE TABLE IF NOT EXISTS "tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ticket_code" text NOT NULL UNIQUE,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider_booking_id" uuid REFERENCES "provider_bookings"("id") ON DELETE SET NULL,
  "document_kind" text NOT NULL,
  "issuer_type" text DEFAULT 'TRIPMATE_SUMMARY' NOT NULL,
  "pnr" text,
  "eticket_number" text,
  "verification_token_hash" text NOT NULL,
  "status" text DEFAULT 'ISSUED' NOT NULL,
  "issued_at" timestamp with time zone DEFAULT now() NOT NULL,
  "voided_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS "tickets_booking_idx" ON "tickets" ("booking_id");
CREATE INDEX IF NOT EXISTS "tickets_user_idx" ON "tickets" ("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "tickets_code_idx" ON "tickets" ("ticket_code");

CREATE TABLE IF NOT EXISTS "booking_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "ticket_id" uuid REFERENCES "tickets"("id") ON DELETE SET NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "doc_type" text NOT NULL,
  "issuer_type" text DEFAULT 'TRIPMATE_SUMMARY' NOT NULL,
  "filename" text NOT NULL,
  "mime_type" text DEFAULT 'application/pdf' NOT NULL,
  "storage_key" text DEFAULT 'on_demand_pdf' NOT NULL,
  "sha256_hash" text DEFAULT '' NOT NULL,
  "size_bytes" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "booking_documents_booking_idx" ON "booking_documents" ("booking_id");
CREATE INDEX IF NOT EXISTS "booking_documents_user_idx" ON "booking_documents" ("user_id");

CREATE TABLE IF NOT EXISTS "cancellation_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "provider_code" text DEFAULT '' NOT NULL,
  "stage" text DEFAULT 'REQUESTED' NOT NULL,
  "reason" text DEFAULT '' NOT NULL,
  "cancellation_fee_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "refundable_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "provider_cancellation_ref" text,
  "provider_confirmed_at" timestamp with time zone,
  "reviewed_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "notes" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "cancellation_requests_booking_idx" ON "cancellation_requests" ("booking_id");
CREATE INDEX IF NOT EXISTS "cancellation_requests_user_idx" ON "cancellation_requests" ("user_id");
CREATE INDEX IF NOT EXISTS "cancellation_requests_stage_idx" ON "cancellation_requests" ("stage");

CREATE TABLE IF NOT EXISTS "coupons" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL UNIQUE,
  "title" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "discount_type" text DEFAULT 'PERCENT' NOT NULL,
  "discount_value" numeric(12, 2) NOT NULL,
  "max_discount_inr" numeric(12, 2),
  "min_order_amount_inr" numeric(12, 2) DEFAULT '0.00' NOT NULL,
  "applicable_categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "max_uses" integer,
  "used_count" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "valid_from" timestamp with time zone,
  "valid_until" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "coupons_code_idx" ON "coupons" ("code");

CREATE TABLE IF NOT EXISTS "payment_audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid REFERENCES "bookings"("id") ON DELETE SET NULL,
  "payment_id" uuid REFERENCES "payments"("id") ON DELETE SET NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" text DEFAULT 'system' NOT NULL,
  "event_type" text NOT NULL,
  "severity" text DEFAULT 'INFO' NOT NULL,
  "message" text NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "payment_audit_booking_idx" ON "payment_audit_logs" ("booking_id");
CREATE INDEX IF NOT EXISTS "payment_audit_payment_idx" ON "payment_audit_logs" ("payment_id");
CREATE INDEX IF NOT EXISTS "payment_audit_created_idx" ON "payment_audit_logs" ("created_at");

CREATE TABLE IF NOT EXISTS "booking_recovery_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "booking_id" uuid NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "job_type" text NOT NULL,
  "idempotency_key" text NOT NULL UNIQUE,
  "status" text DEFAULT 'PENDING' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 5 NOT NULL,
  "next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_error" text,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "booking_recovery_status_idx" ON "booking_recovery_jobs" ("status", "next_run_at");
CREATE INDEX IF NOT EXISTS "booking_recovery_booking_idx" ON "booking_recovery_jobs" ("booking_id");
