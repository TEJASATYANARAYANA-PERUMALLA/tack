-- ============================================================================
-- YATRASAATHI AI — STAGED POSTGRESQL RLS DEFENSE-IN-DEPTH BLUEPRINT
-- ============================================================================
-- STATUS: REVIEWED & READY — NOT AUTOMATICALLY EXECUTED.
--
-- WHY THIS FILE IS STAGED (DO NOT BLINDLY RUN ON RUNTIME `ai_studio_app_user`):
--   1. Verified DB roles in Cloud SQL PostgreSQL:
--        - Table owner: `ai_studio_admin` (owns all 145 tables, rolbypassrls=false)
--        - Runtime role: `ai_studio_app_user` (rolsuper=false, rolbypassrls=false)
--   2. Because `ai_studio_app_user` is a shared connection-pool role with
--      `rolbypassrls = false`, enabling RLS on a table BEFORE every Express
--      route wraps its queries in `withRlsUserContext()` / `withRlsSystemContext()`
--      (`src/db/rlsContext.ts`) will immediately block legitimate queries on
--      that table (fail-closed behavior).
--   3. Only `ai_studio_admin` (via SQL_ADMIN_USER/SQL_ADMIN_PASSWORD or Cloud SQL
--      admin console) can execute `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`
--      and `CREATE POLICY`. Runtime credentials intentionally lack DDL privileges.
--   4. Zero `SECURITY DEFINER` shortcut functions are used below.
--   5. Every UPDATE policy enforces BOTH `USING` (existing row) and `WITH CHECK`
--      (new row) so ownership (`user_id`) cannot be reassigned to another user.
--
-- ROLLOUT ORDER:
--   Phase A: Wrap all queries touching a table batch in `withRlsUserContext(req.dbUser.id, ...)`
--            or explicit `withRlsSystemContext('auth_sync' | 'webhook' | 'admin', ...)`.
--   Phase B: Verify existing API tests & cross-user isolation tests pass.
--   Phase C: Execute the matching table section below as `ai_studio_admin`.
--   Phase D: Keep `ai_studio_app_user` without `BYPASSRLS`.
--
-- TABLE CLASSIFICATION SUMMARY (145 total public tables):
--   - Private user-owned / session-owned / booking-owned / trip-owned / group-owned: ~86 tables
--   - Shared public catalog, reference geography, RAG & MCP definitions: ~59 tables
--     (destinations, states, union_territories, districts, temples, countries,
--      airports, railway_stations, bus_terminals, ferry_terminals, rag_knowledge_chunks,
--      mcp_servers, mcp_tools, mcp_resources, video_categories, etc. — remain world-readable
--      to backend; mutations restricted to ADMIN at API layer.)
-- ============================================================================

-- Helper note (inline expression, NO SECURITY DEFINER):
--   NULLIF(current_setting('app.current_user_id', true), '')::uuid
--   Trusted system scope check (only set server-side via SET LOCAL):
--   current_setting('app.bypass_scope', true) IN ('admin', 'webhook', 'auth_sync', 'system')

BEGIN;

-- 1. users (owner reads/updates own row; auth_sync & admin handle upsert/listing)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  FOR SELECT
  USING (
    id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync', 'system')
  );
DROP POLICY IF EXISTS users_insert_system ON public.users;
CREATE POLICY users_insert_system ON public.users
  FOR INSERT
  WITH CHECK (
    current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync', 'system')
  );
DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE
  USING (
    id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync', 'system')
  )
  WITH CHECK (
    id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync', 'system')
  );

-- 2. traveler_profiles (strictly 1:1 user-owned)
ALTER TABLE public.traveler_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS traveler_profiles_own_all ON public.traveler_profiles;
CREATE POLICY traveler_profiles_own_all ON public.traveler_profiles
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync')
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync')
  );

-- 3. trips (owner OR verified trip_members entry)
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trips_select_owner_or_member ON public.trips;
CREATE POLICY trips_select_owner_or_member ON public.trips
  FOR SELECT
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR EXISTS (
      SELECT 1 FROM public.trip_members tm
      WHERE tm.trip_id = trips.id
        AND tm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    OR current_setting('app.bypass_scope', true) = 'admin'
  );
DROP POLICY IF EXISTS trips_insert_own ON public.trips;
CREATE POLICY trips_insert_own ON public.trips
  FOR INSERT
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
DROP POLICY IF EXISTS trips_update_own ON public.trips;
CREATE POLICY trips_update_own ON public.trips
  FOR UPDATE
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
DROP POLICY IF EXISTS trips_delete_own ON public.trips;
CREATE POLICY trips_delete_own ON public.trips
  FOR DELETE
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- 4. yatra_trips (Smart Planner: owner OR verified companion)
ALTER TABLE public.yatra_trips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS yatra_trips_select_owner_or_companion ON public.yatra_trips;
CREATE POLICY yatra_trips_select_owner_or_companion ON public.yatra_trips
  FOR SELECT
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR EXISTS (
      SELECT 1 FROM public.yatra_trip_companions c
      WHERE c.trip_id = yatra_trips.id
        AND c.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
    OR current_setting('app.bypass_scope', true) = 'admin'
  );
DROP POLICY IF EXISTS yatra_trips_insert_own ON public.yatra_trips;
CREATE POLICY yatra_trips_insert_own ON public.yatra_trips
  FOR INSERT
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
DROP POLICY IF EXISTS yatra_trips_update_own ON public.yatra_trips;
CREATE POLICY yatra_trips_update_own ON public.yatra_trips
  FOR UPDATE
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);
DROP POLICY IF EXISTS yatra_trips_delete_own ON public.yatra_trips;
CREATE POLICY yatra_trips_delete_own ON public.yatra_trips
  FOR DELETE
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- 5. yatra_itinerary_items (scoped via owning yatra_trips row)
ALTER TABLE public.yatra_itinerary_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS yatra_items_select_authorized ON public.yatra_itinerary_items;
CREATE POLICY yatra_items_select_authorized ON public.yatra_itinerary_items
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_itinerary_items.trip_id
        AND (
          t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          OR EXISTS (
            SELECT 1 FROM public.yatra_trip_companions c
            WHERE c.trip_id = t.id
              AND c.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          )
        )
    )
  );
DROP POLICY IF EXISTS yatra_items_write_owner ON public.yatra_itinerary_items;
CREATE POLICY yatra_items_write_owner ON public.yatra_itinerary_items
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_itinerary_items.trip_id
        AND t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_itinerary_items.trip_id
        AND t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

-- 6. yatra_trip_changes (audit/replan history scoped via owning yatra_trips)
ALTER TABLE public.yatra_trip_changes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS yatra_changes_select_authorized ON public.yatra_trip_changes;
CREATE POLICY yatra_changes_select_authorized ON public.yatra_trip_changes
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_trip_changes.trip_id
        AND (
          t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          OR EXISTS (
            SELECT 1 FROM public.yatra_trip_companions c
            WHERE c.trip_id = t.id
              AND c.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          )
        )
    )
  );
DROP POLICY IF EXISTS yatra_changes_insert_owner ON public.yatra_trip_changes;
CREATE POLICY yatra_changes_insert_owner ON public.yatra_trip_changes
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_trip_changes.trip_id
        AND t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

-- 7. yatra_trip_expenses & legacy expenses (scoped via trip owner or member)
ALTER TABLE public.yatra_trip_expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS yatra_expenses_authorized ON public.yatra_trip_expenses;
CREATE POLICY yatra_expenses_authorized ON public.yatra_trip_expenses
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_trip_expenses.trip_id
        AND (
          t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          OR EXISTS (
            SELECT 1 FROM public.yatra_trip_companions c
            WHERE c.trip_id = t.id
              AND c.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.yatra_trips t
      WHERE t.id = yatra_trip_expenses.trip_id
        AND t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS expenses_authorized ON public.expenses;
CREATE POLICY expenses_authorized ON public.expenses
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = expenses.trip_id
        AND (
          t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          OR EXISTS (
            SELECT 1 FROM public.trip_members tm
            WHERE tm.trip_id = t.id
              AND tm.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips t
      WHERE t.id = expenses.trip_id
        AND t.user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    )
  );

-- 8. bookings, payments, travel_documents, saved_places, notifications, user_sessions
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS bookings_own ON public.bookings;
CREATE POLICY bookings_own ON public.bookings
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook')
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook')
  );

ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payments_own ON public.payments;
CREATE POLICY payments_own ON public.payments
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook')
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook')
  );

ALTER TABLE public.travel_documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS travel_documents_own ON public.travel_documents;
CREATE POLICY travel_documents_own ON public.travel_documents
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) = 'admin'
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

ALTER TABLE public.saved_places ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_places_own ON public.saved_places;
CREATE POLICY saved_places_own ON public.saved_places
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_own ON public.notifications;
CREATE POLICY notifications_own ON public.notifications
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook', 'system')
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'webhook', 'system')
  );

ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_sessions_own ON public.user_sessions;
CREATE POLICY user_sessions_own ON public.user_sessions
  FOR ALL
  USING (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync')
  )
  WITH CHECK (
    user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
    OR current_setting('app.bypass_scope', true) IN ('admin', 'auth_sync')
  );

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_preferences_own ON public.user_preferences;
CREATE POLICY user_preferences_own ON public.user_preferences
  FOR ALL
  USING (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid)
  WITH CHECK (user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid);

-- Rollback safety: remove comment when ready to apply after Phase A context rollout.
ROLLBACK;
