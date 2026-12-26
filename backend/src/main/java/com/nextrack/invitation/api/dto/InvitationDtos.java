package com.nextrack.invitation.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

import java.time.Instant;
import java.util.UUID;

public final class InvitationDtos {

    private InvitationDtos() {}

    public record CreateInvitationRequest(
            @NotBlank(message = "Email is required")
            @Email(message = "Must be a valid email address")
            String email,
            String workspaceRole,
            UUID projectId,
            String projectRole
    ) {}

    public record AcceptInvitationRequest(
            @NotBlank(message = "Invitation token is required")
            String token
    ) {}

    public record InvitationResponse(
            UUID id,
            UUID workspaceId,
            UUID projectId,
            String projectName,
            String email,
            String workspaceRole,
            String projectRole,
            String status,
            UUID invitedBy,
            String invitedByName,
            Instant expiresAt,
            Instant createdAt,
            boolean emailSent,
            String inviteUrl
    ) {}

    public record InvitationPreviewResponse(
            UUID id,
            UUID workspaceId,
            String workspaceName,
            UUID projectId,
            String projectName,
            String email,
            String workspaceRole,
            String projectRole,
            String invitedByName,
            boolean userExists,
            Instant expiresAt
    ) {}
}
