-- Rollback script for TripMate AI Phase 11 MCP Ecosystem tables ONLY.
-- Preserves all 101 pre-existing TripMate AI tables and data.
-- Execute only if you intentionally want to remove MCP ecosystem metadata.

BEGIN;

DROP TABLE IF EXISTS mcp_audit_events;
DROP TABLE IF EXISTS mcp_usage_logs;
DROP TABLE IF EXISTS mcp_resources;
DROP TABLE IF EXISTS mcp_tools;
DROP TABLE IF EXISTS mcp_servers;

COMMIT;
