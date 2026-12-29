-- ============================================================================
-- YATRASAATHI AI — ADDITIVE SCHEMA: DOCUMENT SHARES & CALENDAR EVENTS
-- ============================================================================
-- STATUS: READY FOR `ai_studio_admin` EXECUTION (NOT auto-run by runtime role).
--
-- Strictly additive & backward-compatible:
--   - Preserves all 145 existing tables, foreign keys, indexes, and user rows.
--   - Adds `document_shares` for persistent expiring/revocable view-only links.
--   - Adds `calendar_events` for deduplicated .ics / Google Calendar reminders.
--
-- Note: Runtime services currently track revocations via `audit_logs` and
-- deterministic RFC 5545 UIDs so sharing & calendar features work seamlessly
-- even before this DDL is executed by `ai_studio_admin`.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.document_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jti text NOT NULL UNIQUE,
  owner_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scope text NOT NULL, -- 'ticket' | 'receipt' | 'invoice' | 'booking' | 'trip' | 'bundle'
  target_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  label text NOT NULL DEFAULT '',
  recipient_hint text NOT NULL DEFAULT '',
  view_only boolean NOT NULL DEFAULT true,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  last_accessed_at timestamptz,
  access_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_shares_owner_idx ON public.document_shares(owner_user_id);
CREATE INDEX IF NOT EXISTS document_shares_expires_idx ON public.document_shares(expires_at);

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE CASCADE,
  event_uid text NOT NULL UNIQUE, -- Deterministic RFC 5545 UID to prevent duplicates
  event_kind text NOT NULL, -- 'FLIGHT_DEP' | 'TRAIN_DEP' | 'BUS_DEP' | 'FERRY_DEP' | 'HOTEL_CHECKIN' | 'HOTEL_CHECKOUT' | 'ACTIVITY'
  title text NOT NULL,
  location text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  provider text NOT NULL DEFAULT 'ics', -- 'ics' | 'google_calendar'
  external_event_id text,
  removed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS calendar_events_user_idx ON public.calendar_events(user_id);
CREATE INDEX IF NOT EXISTS calendar_events_booking_idx ON public.calendar_events(booking_id);
