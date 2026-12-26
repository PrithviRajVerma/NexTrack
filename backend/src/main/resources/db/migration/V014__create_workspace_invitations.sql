-- V014: Workspace & Project Email Invitations (Jira-style onboarding)
CREATE TABLE workspace_invitations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id      UUID NULL REFERENCES projects(id) ON DELETE CASCADE,
    email           VARCHAR(255) NOT NULL,
    workspace_role  VARCHAR(32) NOT NULL DEFAULT 'MEMBER',
    project_role    VARCHAR(32) NULL,
    token_hash      VARCHAR(128) NOT NULL UNIQUE,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    invited_by      UUID NOT NULL REFERENCES users(id),
    expires_at      TIMESTAMPTZ NOT NULL,
    accepted_at     TIMESTAMPTZ NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workspace_invitations_workspace ON workspace_invitations (workspace_id, status);
CREATE INDEX idx_workspace_invitations_email ON workspace_invitations (LOWER(email), status);
CREATE UNIQUE INDEX uq_workspace_invitations_pending_email
    ON workspace_invitations (workspace_id, LOWER(email))
    WHERE status = 'PENDING';
