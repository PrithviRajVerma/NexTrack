package com.nextrack.invitation.domain.repository;

import com.nextrack.invitation.domain.entity.InvitationStatus;
import com.nextrack.invitation.domain.entity.WorkspaceInvitation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkspaceInvitationRepository extends JpaRepository<WorkspaceInvitation, UUID> {
    List<WorkspaceInvitation> findAllByWorkspaceIdAndStatusOrderByCreatedAtDesc(UUID workspaceId, InvitationStatus status);
    Optional<WorkspaceInvitation> findByWorkspaceIdAndEmailIgnoreCaseAndStatus(UUID workspaceId, String email, InvitationStatus status);
    Optional<WorkspaceInvitation> findByTokenHash(String tokenHash);
}
