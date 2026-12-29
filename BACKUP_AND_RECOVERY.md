# YatraSaathi AI — Database Backup, Recovery, RLS, Storage & Security Runbook

## 1. Current Verified Production Architecture (Hybrid Option C)
- **Primary Database:** Google Cloud SQL for PostgreSQL (`PostgreSQL 18.7`, `cloud_sql_development_database`)
- **ORM & Schema:** Drizzle ORM (`src/db/schema.ts`, `src/db/drizzle.config.ts`)
- **Verified Schema Scale:** **145 tables**, **145 foreign keys**, **459 indexes**, **58 unique constraints**
- **Database Roles:**
  - Table owner: `ai_studio_admin` (DDL, extensions, RLS policy execution)
  - Runtime role: `ai_studio_app_user` (`rolsuper=false`, `rolbypassrls=false`, `CREATE=false` — least-privilege)
- **Authentication:** Firebase Authentication (`pacific-spark-73zd3`) + `firebase-admin` server verification + DB-backed session revocation (`user_sessions.revokedAt`)
- **RAG Vector Store:** PostgreSQL `rag_knowledge_chunks` with `gemini-embedding-2` **768-dim** embeddings (`embedding_json` live now; native `pgvector` HNSW SQL staged in `drizzle/0004_extensions_and_pgvector.sql`)
- **Private Document Storage:** Firebase Storage adapter (`server/src/services/documentStorageService.ts`) with magic-byte checks, strict owner-scoped object keys (`private-documents/{userId}/{docId}-{filename}`), and short-lived HMAC signed download URLs.

## 2. Backup & Point-in-Time Recovery (PITR)
1. **Logical backup (works directly from this workspace, writes owner-only JSON to gitignored `.backups/`):**
   ```bash
   npx tsx scripts/backup-db.ts
   ```
   Verified snapshot taken before architecture hardening: `145` tables, `66` non-empty tables, `6,597` rows.
2. **Managed Cloud SQL PITR (recommended for production):**
   In **Google Cloud Console → SQL → Instance → Backups**:
   - Enable **Automated daily backups** (30-day retention).
   - Enable **Point-in-time recovery (PITR)** with 7-day transaction log retention.
3. **Full admin `pg_dump` / `pg_restore` (when running from a host with PostgreSQL client tools and `SQL_ADMIN_USER`):**
   ```bash
   pg_dump --format=custom --no-owner --no-privileges \
     -h "$SQL_HOST" -U "$SQL_ADMIN_USER" -d "$SQL_DB_NAME" \
     -f "yatrasaathi-backup-$(date -u +%Y%m%dT%H%M%SZ).dump"
   ```
   Always test restores on a **non-production staging database** and verify row counts before cutover.

## 3. Admin-Only SQL Upgrades (Run Once as `ai_studio_admin`)
Because `ai_studio_app_user` intentionally lacks DDL privileges, execute these idempotent SQL scripts as `ai_studio_admin`:
1. **Extensions & native `pgvector` / `pg_trgm` indexes:**
   - Run `drizzle/0004_extensions_and_pgvector.sql`
   - Backfill remaining RAG embeddings anytime with:
     ```bash
     npx tsx scripts/backfill-rag-embeddings.ts 690
     ```
2. **PostgreSQL Row-Level Security (RLS) defense-in-depth:**
   - Route handlers are being progressively wrapped in `withRlsUserContext()` / `withRlsSystemContext()` (`src/db/rlsContext.ts`).
   - Core routes already wrapped: `/api/trips` (GET), `/api/saved-places` (GET/toggle), `/api/documents` (GET/POST/DELETE), `/api/notifications` (GET), `/api/auth/sessions`, `/api/documents/:id/download-url`.
   - Finish wrapping remaining routes touching each table batch **before** running the matching section of `drizzle/rls_defense_in_depth_plan.sql` as `ai_studio_admin`.
   - Keep `ai_studio_app_user` without `BYPASSRLS`.

## 4. Safe Migration & Rollback Strategy
1. Always add new tables, extensions, and nullable/defaulted columns **additively**.
2. Take a backup snapshot (`npx tsx scripts/backup-db.ts`) before any schema change.
3. Never run `DROP TABLE`, `TRUNCATE`, or destructive `ALTER COLUMN` without verified backup and approval.
4. Track schema pushes with Drizzle migrations going forward (`drizzle/0000`–`0004`).

## 5. Secrets & Production Readiness Checklist
Configure in **AI Studio → Settings → Secrets** (never commit secrets or prefix server secrets with `VITE_`):
- **Core runtime (already set):** `GEMINI_API_KEY`, `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`
- **Production hardening (recommended):**
  - `DOCUMENT_SIGNING_SECRET` (random 32+ bytes — **required** in `NODE_ENV=production`; shared CSPRNG fallback only in dev/preview)
  - `ADMIN_EMAILS` (comma-separated bootstrap admin emails)
  - `ALLOWED_ORIGINS` (exact production origins, comma-separated)
  - `FIREBASE_CHECK_REVOKED="true"` (optional strict Firebase Console revocation check per request)
  - `FIREBASE_STORAGE_BUCKET` (optional override; defaults to `firebase-applet-config.json`)
- **Manual Console Setup:**
  1. **Firebase Console (`pacific-spark-73zd3`) → Authentication → Sign-in method:** Enable **Email/Password** and confirm authorized domains.
  2. **Firebase Console → Storage:** Activate the private bucket and keep default-deny rules (`allow read, write: if false;` for direct client access since the Express backend mediates uploads/downloads via short-lived signed URLs).
  3. Rotate secrets quarterly or immediately after any suspected exposure.
