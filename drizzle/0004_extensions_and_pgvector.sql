-- ============================================================================
-- YATRASAATHI AI — OPTIONAL ADMIN DDL: PGVECTOR, PG_TRGM & POSTGIS EXTENSIONS
-- ============================================================================
-- STATUS: READY FOR `ai_studio_admin` EXECUTION (NOT auto-run by runtime role).
--
-- Runtime role `ai_studio_app_user` intentionally lacks CREATE/DDL privileges.
-- Run this script once as `ai_studio_admin` in the Cloud SQL admin console or
-- via `psql` when you want native database-side vector & trigram indexing.
--
-- Strictly additive & backward-compatible:
--   - Keeps existing `embedding_json` (JSONB) column untouched.
--   - Adds nullable `embedding_vector vector(768)` + HNSW cosine index.
--   - Leaves all 145 existing tables and rows intact.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Optional spatial indexing for future radius/geospatial queries:
-- CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE public.rag_knowledge_chunks
  ADD COLUMN IF NOT EXISTS embedding_vector vector(768);

CREATE INDEX IF NOT EXISTS rag_chunks_embedding_hnsw_idx
  ON public.rag_knowledge_chunks
  USING hnsw (embedding_vector vector_cosine_ops)
  WHERE embedding_vector IS NOT NULL;

CREATE INDEX IF NOT EXISTS rag_chunks_title_trgm_idx
  ON public.rag_knowledge_chunks
  USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS rag_chunks_content_trgm_idx
  ON public.rag_knowledge_chunks
  USING gin (content gin_trgm_ops);

-- Optional one-time backfill once `embedding_json` holds 768-dim arrays:
-- UPDATE public.rag_knowledge_chunks
-- SET embedding_vector = (
--   SELECT array_agg(val::double precision)::vector(768)
--   FROM jsonb_array_elements_text(embedding_json) AS val
-- )
-- WHERE embedding_json IS NOT NULL
--   AND jsonb_array_length(embedding_json) = 768
--   AND embedding_vector IS NULL;
