-- ==============================================================================
-- NexTrack Schema Migration: Add provider_updated_at to pull_requests (V013)
-- ==============================================================================

ALTER TABLE pull_requests
    ADD COLUMN IF NOT EXISTS provider_updated_at TIMESTAMPTZ;
