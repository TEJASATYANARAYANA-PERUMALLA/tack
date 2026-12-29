CREATE TABLE "accommodation_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'NOT_CONFIGURED' NOT NULL,
	"booking_model" text DEFAULT 'redirect' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accommodation_providers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "activity_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'NOT_CONFIGURED' NOT NULL,
	"supports_direct_booking" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_providers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "api_request_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"correlation_id" text NOT NULL,
	"method" text NOT NULL,
	"route_path" text NOT NULL,
	"status_code" integer NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"authenticated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "booking_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"from_status" text NOT NULL,
	"to_status" text NOT NULL,
	"actor_user_id" uuid,
	"source" text DEFAULT 'system' NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text DEFAULT 'Member' NOT NULL,
	"token_hash" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "payment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"event_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payment_id" uuid,
	"provider_order_id" text,
	"payload_hash" text NOT NULL,
	"signature_verified" boolean DEFAULT false NOT NULL,
	"processing_status" text DEFAULT 'PROCESSED' NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "provider_credentials_metadata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_code" text NOT NULL,
	"category" text NOT NULL,
	"env_var_names" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"is_configured" boolean DEFAULT false NOT NULL,
	"last_checked_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_credentials_metadata_provider_code_unique" UNIQUE("provider_code")
);
--> statement-breakpoint
CREATE TABLE "provider_health_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_code" text NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"status" text NOT NULL,
	"latency_ms" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"message" text DEFAULT '' NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_payment_methods_metadata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text DEFAULT 'razorpay' NOT NULL,
	"provider_token_ref" text NOT NULL,
	"method_type" text NOT NULL,
	"brand" text DEFAULT '' NOT NULL,
	"last4" text DEFAULT '' NOT NULL,
	"label" text DEFAULT '' NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transport_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"modes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"environment" text DEFAULT 'sandbox' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'NOT_CONFIGURED' NOT NULL,
	"supports_direct_booking" boolean DEFAULT false NOT NULL,
	"supports_cancellation" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transport_providers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "transport_segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"segment_order" integer DEFAULT 0 NOT NULL,
	"carrier_code" text DEFAULT '' NOT NULL,
	"carrier_name" text DEFAULT '' NOT NULL,
	"service_number" text DEFAULT '' NOT NULL,
	"origin_code" text NOT NULL,
	"destination_code" text NOT NULL,
	"depart_at" timestamp with time zone,
	"arrive_at" timestamp with time zone,
	"duration_minutes" integer DEFAULT 0 NOT NULL,
	"cabin_class" text DEFAULT '' NOT NULL,
	"provider_segment_ref" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"category" text NOT NULL,
	"pref_key" text NOT NULL,
	"pref_value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "voice_transcripts_metadata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"voice_session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"turn_count" integer DEFAULT 0 NOT NULL,
	"detected_languages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tools_invoked" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"retention_policy" text DEFAULT 'text_only_no_audio' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "provider_checkout_url" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "quote_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "revalidated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "revalidated_amount_inr" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "user_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "idempotency_payload_hash" text;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_invitations" ADD CONSTRAINT "group_invitations_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_invitations" ADD CONSTRAINT "group_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_payment_methods_metadata" ADD CONSTRAINT "saved_payment_methods_metadata_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transport_segments" ADD CONSTRAINT "transport_segments_quote_id_transport_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."transport_quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_transcripts_metadata" ADD CONSTRAINT "voice_transcripts_metadata_voice_session_id_voice_sessions_id_fk" FOREIGN KEY ("voice_session_id") REFERENCES "public"."voice_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voice_transcripts_metadata" ADD CONSTRAINT "voice_transcripts_metadata_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accommodation_providers_code_idx" ON "accommodation_providers" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "activity_providers_code_idx" ON "activity_providers" USING btree ("code");--> statement-breakpoint
CREATE INDEX "api_req_logs_created_idx" ON "api_request_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "api_req_logs_route_idx" ON "api_request_logs" USING btree ("route_path");--> statement-breakpoint
CREATE INDEX "booking_history_booking_idx" ON "booking_status_history" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "booking_history_created_idx" ON "booking_status_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "group_invitations_trip_idx" ON "group_invitations" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "group_invitations_email_idx" ON "group_invitations" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "payment_events_provider_event_idx" ON "payment_events" USING btree ("provider","event_id");--> statement-breakpoint
CREATE INDEX "payment_events_order_idx" ON "payment_events" USING btree ("provider_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "provider_creds_meta_code_idx" ON "provider_credentials_metadata" USING btree ("provider_code");--> statement-breakpoint
CREATE INDEX "provider_health_code_idx" ON "provider_health_logs" USING btree ("provider_code");--> statement-breakpoint
CREATE INDEX "provider_health_checked_idx" ON "provider_health_logs" USING btree ("checked_at");--> statement-breakpoint
CREATE INDEX "saved_pm_user_idx" ON "saved_payment_methods_metadata" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_pm_user_token_idx" ON "saved_payment_methods_metadata" USING btree ("user_id","provider","provider_token_ref");--> statement-breakpoint
CREATE UNIQUE INDEX "transport_providers_code_idx" ON "transport_providers" USING btree ("code");--> statement-breakpoint
CREATE INDEX "transport_segments_quote_idx" ON "transport_segments" USING btree ("quote_id");--> statement-breakpoint
CREATE INDEX "user_preferences_user_idx" ON "user_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_preferences_user_cat_key_idx" ON "user_preferences" USING btree ("user_id","category","pref_key");--> statement-breakpoint
CREATE UNIQUE INDEX "voice_tx_meta_session_idx" ON "voice_transcripts_metadata" USING btree ("voice_session_id");--> statement-breakpoint
CREATE INDEX "voice_tx_meta_user_idx" ON "voice_transcripts_metadata" USING btree ("user_id");