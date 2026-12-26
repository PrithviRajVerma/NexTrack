package com.nextrack.invitation.domain.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "workspace_invitations")
public class WorkspaceInvitation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "project_id")
    private UUID projectId;

    @Column(nullable = false)
    private String email;

    @Column(name = "workspace_role", nullable = false)
    private String workspaceRole = "MEMBER";

    @Column(name = "project_role")
    private String projectRole;

    @Column(name = "token_hash", nullable = false, unique = true)
    private String tokenHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private InvitationStatus status = InvitationStatus.PENDING;

    @Column(name = "invited_by", nullable = false)
    private UUID invitedBy;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "accepted_at")
    private Instant acceptedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    protected WorkspaceInvitation() {}

    public WorkspaceInvitation(
            UUID workspaceId,
            UUID projectId,
            String email,
            String workspaceRole,
            String projectRole,
            String tokenHash,
            UUID invitedBy,
            Instant expiresAt
    ) {
        this.workspaceId = workspaceId;
        this.projectId = projectId;
        this.email = email.toLowerCase().trim();
        this.workspaceRole = workspaceRole != null ? workspaceRole : "MEMBER";
        this.projectRole = projectRole;
        this.tokenHash = tokenHash;
        this.status = InvitationStatus.PENDING;
        this.invitedBy = invitedBy;
        this.expiresAt = expiresAt;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getWorkspaceId() { return workspaceId; }
    public UUID getProjectId() { return projectId; }
    public String getEmail() { return email; }
    public String getWorkspaceRole() { return workspaceRole; }
    public String getProjectRole() { return projectRole; }
    public String getTokenHash() { return tokenHash; }
    public InvitationStatus getStatus() { return status; }
    public UUID getInvitedBy() { return invitedBy; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getAcceptedAt() { return acceptedAt; }
    public Instant getCreatedAt() { return createdAt; }

    public void updateForResend(String newTokenHash, Instant newExpiresAt, UUID projectId, String workspaceRole, String projectRole) {
        this.tokenHash = newTokenHash;
        this.expiresAt = newExpiresAt;
        if (projectId != null) {
            this.projectId = projectId;
        }
        if (workspaceRole != null) {
            this.workspaceRole = workspaceRole;
        }
        if (projectRole != null) {
            this.projectRole = projectRole;
        }
    }

    public void markAccepted() {
        this.status = InvitationStatus.ACCEPTED;
        this.acceptedAt = Instant.now();
    }

    public void markRevoked() {
        this.status = InvitationStatus.REVOKED;
    }

    public void markExpired() {
        this.status = InvitationStatus.EXPIRED;
    }

    public boolean isExpired() {
        return Instant.now().isAfter(expiresAt);
    }
}
