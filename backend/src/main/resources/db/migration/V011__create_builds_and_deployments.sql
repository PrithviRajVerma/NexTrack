-- ==============================================================================
-- NexTrack Schema Migration: CI/CD Builds & Deployment Telemetry (V011)
-- ==============================================================================

-- 1. Builds table
CREATE TABLE IF NOT EXISTS builds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES connected_repositories(id) ON DELETE CASCADE,
    external_build_id VARCHAR(128) NOT NULL,
    build_number BIGINT NOT NULL,
    pipeline_name VARCHAR(255) NOT NULL,
    commit_sha VARCHAR(64) NOT NULL,
    branch_name VARCHAR(255) NULL,
    status VARCHAR(32) NOT NULL,
    build_url VARCHAR(512) NULL,
    started_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    duration_seconds INT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_build_repo_ext UNIQUE (repository_id, external_build_id)
);

CREATE INDEX IF NOT EXISTS idx_builds_repo ON builds (repository_id);
CREATE INDEX IF NOT EXISTS idx_builds_commit ON builds (commit_sha);
CREATE INDEX IF NOT EXISTS idx_builds_status ON builds (status);
CREATE INDEX IF NOT EXISTS idx_builds_created_at ON builds (created_at DESC);

-- 2. Deployments table
CREATE TABLE IF NOT EXISTS deployments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repository_id UUID NOT NULL REFERENCES connected_repositories(id) ON DELETE CASCADE,
    external_deployment_id VARCHAR(128) NOT NULL,
    environment VARCHAR(64) NOT NULL,
    commit_sha VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    deployment_url VARCHAR(512) NULL,
    deployed_by VARCHAR(255) NULL,
    started_at TIMESTAMPTZ NULL,
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_deploy_repo_ext UNIQUE (repository_id, external_deployment_id)
);

CREATE INDEX IF NOT EXISTS idx_deployments_repo ON deployments (repository_id);
CREATE INDEX IF NOT EXISTS idx_deployments_commit ON deployments (commit_sha);
CREATE INDEX IF NOT EXISTS idx_deployments_env ON deployments (environment);
CREATE INDEX IF NOT EXISTS idx_deployments_status ON deployments (status);
CREATE INDEX IF NOT EXISTS idx_deployments_created_at ON deployments (created_at DESC);

-- 3. Issue-to-Build association table (M:N)
CREATE TABLE IF NOT EXISTS issue_builds (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    build_id UUID NOT NULL REFERENCES builds(id) ON DELETE CASCADE,
    link_type VARCHAR(32) NOT NULL DEFAULT 'AUTO_EXTRACTED',
    linked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (issue_id, build_id)
);

CREATE INDEX IF NOT EXISTS idx_issue_builds_build ON issue_builds (build_id);

-- 4. Issue-to-Deployment association table (M:N)
CREATE TABLE IF NOT EXISTS issue_deployments (
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    deployment_id UUID NOT NULL REFERENCES deployments(id) ON DELETE CASCADE,
    link_type VARCHAR(32) NOT NULL DEFAULT 'AUTO_EXTRACTED',
    linked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (issue_id, deployment_id)
);

CREATE INDEX IF NOT EXISTS idx_issue_deployments_deployment ON issue_deployments (deployment_id);
