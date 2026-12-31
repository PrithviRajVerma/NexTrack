package com.nextrack.workspace.application.service;

import com.nextrack.shared.events.WorkspaceMembershipRevokedEvent;
import com.nextrack.workspace.domain.entity.Workspace;
import com.nextrack.workspace.domain.entity.WorkspaceMembership;
import com.nextrack.workspace.domain.entity.WorkspaceRole;
import com.nextrack.workspace.domain.repository.WorkspaceMembershipRepository;
import com.nextrack.workspace.domain.repository.WorkspaceRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.modulith.NamedInterface;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@NamedInterface
@Service
public class WorkspaceService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMembershipRepository membershipRepository;
    private final ApplicationEventPublisher eventPublisher;

    public WorkspaceService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMembershipRepository membershipRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.workspaceRepository = workspaceRepository;
        this.membershipRepository = membershipRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public Workspace createWorkspace(String name, String slug, UUID ownerUserId) {
        String normalizedSlug = slug.toLowerCase().trim();
        if (workspaceRepository.existsBySlugIgnoreCase(normalizedSlug)) {
            throw new IllegalArgumentException("Workspace with slug '" + slug + "' already exists");
        }

        Workspace workspace = new Workspace(name, normalizedSlug, ownerUserId);
        workspace = workspaceRepository.save(workspace);

        // Creator automatically receives WORKSPACE_ADMIN role
        WorkspaceMembership adminMembership = new WorkspaceMembership(
                workspace.getId(),
                ownerUserId,
                WorkspaceRole.WORKSPACE_ADMIN
        );
        membershipRepository.save(adminMembership);

        return workspace;
    }

    @Transactional
    public WorkspaceMembership addMember(UUID workspaceId, UUID targetUserId, WorkspaceRole role, UUID requestingUserId) {
        assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);

        if (membershipRepository.existsByWorkspaceIdAndUserId(workspaceId, targetUserId)) {
            throw new IllegalArgumentException("User is already a member of this workspace");
        }

        WorkspaceMembership membership = new WorkspaceMembership(workspaceId, targetUserId, role);
        return membershipRepository.save(membership);
    }

    @Transactional
    public WorkspaceMembership addMemberIfAbsent(UUID workspaceId, UUID targetUserId, String roleName) {
        WorkspaceRole role = (roleName == null || roleName.isBlank())
                ? WorkspaceRole.MEMBER
                : WorkspaceRole.valueOf(roleName.trim().toUpperCase());
        return membershipRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseGet(() -> membershipRepository.save(new WorkspaceMembership(workspaceId, targetUserId, role)));
    }

    @Transactional
    public void removeMember(UUID workspaceId, UUID targetUserId, UUID requestingUserId) {
        assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);

        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("Workspace not found"));
        if (workspace.getOwnerUserId().equals(targetUserId)) {
            throw new IllegalArgumentException("Cannot revoke workspace owner membership");
        }

        WorkspaceMembership target = membershipRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User is not a member of this workspace"));

        membershipRepository.delete(target);
        eventPublisher.publishEvent(new WorkspaceMembershipRevokedEvent(workspaceId, targetUserId));
    }

    @Transactional
    public WorkspaceMembership updateMemberRole(
            UUID workspaceId,
            UUID targetUserId,
            WorkspaceRole role,
            UUID requestingUserId
    ) {
        assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);

        Workspace workspace = workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("Workspace not found"));
        if (workspace.getOwnerUserId().equals(targetUserId) && role != WorkspaceRole.WORKSPACE_ADMIN) {
            throw new IllegalArgumentException("Cannot demote workspace owner");
        }

        WorkspaceMembership target = membershipRepository.findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new IllegalArgumentException("User is not a member of this workspace"));

        target.changeRole(role);
        return membershipRepository.save(target);
    }

    @Transactional(readOnly = true)
    public boolean isUserWorkspaceAdminInAny(UUID userId) {
        return membershipRepository.findByUserId(userId).stream()
                .anyMatch(m -> m.getRole() == WorkspaceRole.WORKSPACE_ADMIN);
    }

    @Transactional(readOnly = true)
    public List<UUID> listAdminWorkspaceIdsForUser(UUID userId) {
        return membershipRepository.findByUserId(userId).stream()
                .filter(m -> m.getRole() == WorkspaceRole.WORKSPACE_ADMIN)
                .map(WorkspaceMembership::getWorkspaceId)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Workspace> listWorkspacesForUser(UUID userId) {
        List<UUID> workspaceIds = membershipRepository.findByUserId(userId).stream()
                .map(WorkspaceMembership::getWorkspaceId)
                .toList();
        return workspaceRepository.findAllById(workspaceIds);
    }

    @Transactional(readOnly = true)
    public Workspace getWorkspace(UUID workspaceId, UUID requestingUserId) {
        assertUserIsMember(workspaceId, requestingUserId);
        return workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new IllegalArgumentException("Workspace not found"));
    }

    @Transactional(readOnly = true)
    public List<WorkspaceMembership> listMembers(UUID workspaceId, UUID requestingUserId) {
        assertUserIsMember(workspaceId, requestingUserId);
        return membershipRepository.findByWorkspaceId(workspaceId);
    }

    @Transactional(readOnly = true)
    public String getWorkspaceName(UUID workspaceId) {
        return workspaceRepository.findById(workspaceId)
                .map(Workspace::getName)
                .orElseThrow(() -> new IllegalArgumentException("Workspace not found"));
    }

    @Transactional(readOnly = true)
    public boolean isUserMember(UUID workspaceId, UUID userId) {
        return membershipRepository.existsByWorkspaceIdAndUserId(workspaceId, userId);
    }

    public void assertUserIsMember(UUID workspaceId, UUID userId) {
        if (!membershipRepository.existsByWorkspaceIdAndUserId(workspaceId, userId)) {
            throw new AccessDeniedException("User is not a member of this workspace");
        }
    }

    public void assertUserIsWorkspaceAdmin(UUID workspaceId, UUID userId) {
        WorkspaceMembership membership = membershipRepository.findByWorkspaceIdAndUserId(workspaceId, userId)
                .orElseThrow(() -> new AccessDeniedException("User is not a member of this workspace"));
        if (membership.getRole() != WorkspaceRole.WORKSPACE_ADMIN) {
            throw new AccessDeniedException("Operation requires WORKSPACE_ADMIN privileges");
        }
    }
}
