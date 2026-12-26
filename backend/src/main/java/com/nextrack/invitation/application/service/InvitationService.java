package com.nextrack.invitation.application.service;

import com.nextrack.invitation.api.dto.InvitationDtos.*;
import com.nextrack.invitation.domain.entity.InvitationStatus;
import com.nextrack.invitation.domain.entity.WorkspaceInvitation;
import com.nextrack.invitation.domain.repository.WorkspaceInvitationRepository;
import com.nextrack.project.application.service.ProjectService;
import com.nextrack.shared.mail.BrevoEmailService;
import com.nextrack.shared.security.UserDirectoryPort;
import com.nextrack.workspace.application.service.WorkspaceService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class InvitationService {

    private static final Duration INVITE_TTL = Duration.ofDays(7);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final WorkspaceInvitationRepository invitationRepository;
    private final WorkspaceService workspaceService;
    private final ProjectService projectService;
    private final UserDirectoryPort userDirectoryPort;
    private final BrevoEmailService emailService;
    private final String appBaseUrl;

    public InvitationService(
            WorkspaceInvitationRepository invitationRepository,
            WorkspaceService workspaceService,
            ProjectService projectService,
            UserDirectoryPort userDirectoryPort,
            BrevoEmailService emailService,
            @Value("${nextrack.app.base-url:http://localhost:3000}") String appBaseUrl
    ) {
        this.invitationRepository = invitationRepository;
        this.workspaceService = workspaceService;
        this.projectService = projectService;
        this.userDirectoryPort = userDirectoryPort;
        this.emailService = emailService;
        this.appBaseUrl = appBaseUrl.endsWith("/") ? appBaseUrl.substring(0, appBaseUrl.length() - 1) : appBaseUrl;
    }

    @Transactional
    public InvitationResponse createOrResendInvitation(
            UUID workspaceId,
            CreateInvitationRequest request,
            UUID requestingUserId
    ) {
        if (request.projectId() != null) {
            projectService.assertUserIsProjectAdmin(request.projectId(), requestingUserId);
            if (!projectService.getProjectWorkspaceId(request.projectId()).equals(workspaceId)) {
                throw new IllegalArgumentException("Project does not belong to the specified workspace");
            }
        } else {
            workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
        }

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String wsRole = normalizeRole(request.workspaceRole(), "MEMBER");
        String prjRole = request.projectId() != null ? normalizeRole(request.projectRole(), "CONTRIBUTOR") : null;

        // If user already exists AND is already a member of the workspace:
        Optional<UserDirectoryPort.UserSummary> existingUser = userDirectoryPort.findByEmail(normalizedEmail);
        if (existingUser.isPresent()) {
            UUID targetUserId = existingUser.get().id();
            if (workspaceService.isUserMember(workspaceId, targetUserId)) {
                if (request.projectId() != null) {
                    if (projectService.isUserProjectMember(request.projectId(), targetUserId)) {
                        throw new IllegalArgumentException("User is already a member of this project");
                    }
                    projectService.addProjectMemberIfAbsent(request.projectId(), targetUserId, prjRole);
                } else {
                    throw new IllegalArgumentException("User is already a member of this workspace");
                }
            }
        }

        String rawToken = generateToken();
        String tokenHash = sha256Hex(rawToken);
        Instant expiresAt = Instant.now().plus(INVITE_TTL);

        WorkspaceInvitation invitation = invitationRepository
                .findByWorkspaceIdAndEmailIgnoreCaseAndStatus(workspaceId, normalizedEmail, InvitationStatus.PENDING)
                .map(existing -> {
                    existing.updateForResend(
                            tokenHash,
                            expiresAt,
                            request.projectId(),
                            wsRole,
                            prjRole != null ? prjRole : existing.getProjectRole()
                    );
                    return invitationRepository.save(existing);
                })
                .orElseGet(() -> invitationRepository.save(new WorkspaceInvitation(
                        workspaceId,
                        request.projectId(),
                        normalizedEmail,
                        wsRole,
                        prjRole,
                        tokenHash,
                        requestingUserId,
                        expiresAt
                )));

        // If the existing user was already added directly to the project above, mark accepted immediately
        if (existingUser.isPresent() && workspaceService.isUserMember(workspaceId, existingUser.get().id())
                && request.projectId() != null) {
            invitation.markAccepted();
            invitationRepository.save(invitation);
            return toResponse(invitation, true, null);
        }

        String acceptUrl = appBaseUrl + "/auth/accept-invite?token=" + rawToken;
        String workspaceName = workspaceService.getWorkspaceName(workspaceId);
        String projectName = request.projectId() != null
                ? projectService.getProjectName(request.projectId())
                : null;
        String inviterName = userDirectoryPort.getUserSummaries(List.of(requestingUserId))
                .getOrDefault(requestingUserId, new UserDirectoryPort.UserSummary(requestingUserId, "A teammate", ""))
                .displayName();
        String roleLabel = prjRole != null ? prjRole : wsRole;

        boolean emailSent = emailService.sendInvitationEmail(
                normalizedEmail,
                inviterName,
                workspaceName,
                projectName,
                roleLabel,
                acceptUrl
        );

        return toResponse(invitation, emailSent, acceptUrl);
    }

    @Transactional(readOnly = true)
    public List<InvitationResponse> listPendingInvitations(UUID workspaceId, UUID requestingUserId) {
        workspaceService.assertUserIsMember(workspaceId, requestingUserId);
        List<WorkspaceInvitation> pending = invitationRepository
                .findAllByWorkspaceIdAndStatusOrderByCreatedAtDesc(workspaceId, InvitationStatus.PENDING);

        Set<UUID> inviterIds = new HashSet<>();
        pending.forEach(i -> inviterIds.add(i.getInvitedBy()));
        Map<UUID, UserDirectoryPort.UserSummary> users = userDirectoryPort.getUserSummaries(inviterIds);

        return pending.stream()
                .filter(i -> !i.isExpired())
                .map(i -> {
                    String projectName = i.getProjectId() != null
                            ? safeProjectName(i.getProjectId(), requestingUserId)
                            : null;
                    String inviterName = users.getOrDefault(
                            i.getInvitedBy(),
                            new UserDirectoryPort.UserSummary(i.getInvitedBy(), "Admin", "")
                    ).displayName();
                    return new InvitationResponse(
                            i.getId(), i.getWorkspaceId(), i.getProjectId(), projectName,
                            i.getEmail(), i.getWorkspaceRole(), i.getProjectRole(),
                            i.getStatus().name(), i.getInvitedBy(), inviterName,
                            i.getExpiresAt(), i.getCreatedAt(), false, null
                    );
                })
                .toList();
    }

    @Transactional
    public InvitationResponse resendInvitation(UUID workspaceId, UUID invitationId, UUID requestingUserId) {
        WorkspaceInvitation invitation = invitationRepository.findById(invitationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        if (!invitation.getWorkspaceId().equals(workspaceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found in workspace");
        }
        if (invitation.getProjectId() != null) {
            try {
                projectService.assertUserIsProjectAdmin(invitation.getProjectId(), requestingUserId);
            } catch (RuntimeException ex) {
                workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
            }
        } else {
            workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
        }

        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new IllegalStateException("Only pending invitations can be resent");
        }

        String rawToken = generateToken();
        invitation.updateForResend(
                sha256Hex(rawToken),
                Instant.now().plus(INVITE_TTL),
                invitation.getProjectId(),
                invitation.getWorkspaceRole(),
                invitation.getProjectRole()
        );
        invitationRepository.save(invitation);

        String acceptUrl = appBaseUrl + "/auth/accept-invite?token=" + rawToken;
        String workspaceName = workspaceService.getWorkspaceName(workspaceId);
        String projectName = invitation.getProjectId() != null
                ? projectService.getProjectName(invitation.getProjectId())
                : null;
        String inviterName = userDirectoryPort.getUserSummaries(List.of(requestingUserId))
                .getOrDefault(requestingUserId, new UserDirectoryPort.UserSummary(requestingUserId, "A teammate", ""))
                .displayName();
        String roleLabel = invitation.getProjectRole() != null ? invitation.getProjectRole() : invitation.getWorkspaceRole();

        boolean emailSent = emailService.sendInvitationEmail(
                invitation.getEmail(), inviterName, workspaceName, projectName, roleLabel, acceptUrl
        );
        return toResponse(invitation, emailSent, acceptUrl);
    }

    @Transactional
    public void revokeInvitation(UUID workspaceId, UUID invitationId, UUID requestingUserId) {
        WorkspaceInvitation invitation = invitationRepository.findById(invitationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found"));
        if (!invitation.getWorkspaceId().equals(workspaceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found in workspace");
        }
        if (invitation.getProjectId() != null) {
            try {
                projectService.assertUserIsProjectAdmin(invitation.getProjectId(), requestingUserId);
            } catch (RuntimeException ex) {
                workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
            }
        } else {
            workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
        }

        if (invitation.getStatus() == InvitationStatus.PENDING) {
            invitation.markRevoked();
            invitationRepository.save(invitation);
        }
    }

    @Transactional(readOnly = true)
    public InvitationPreviewResponse previewInvitation(String rawToken) {
        WorkspaceInvitation invitation = findValidPendingByToken(rawToken);
        String workspaceName = workspaceService.getWorkspaceName(invitation.getWorkspaceId());
        String projectName = invitation.getProjectId() != null
                ? projectService.getProjectName(invitation.getProjectId())
                : null;
        String inviterName = userDirectoryPort.getUserSummaries(List.of(invitation.getInvitedBy()))
                .getOrDefault(invitation.getInvitedBy(), new UserDirectoryPort.UserSummary(invitation.getInvitedBy(), "A teammate", ""))
                .displayName();
        boolean userExists = userDirectoryPort.findByEmail(invitation.getEmail()).isPresent();

        return new InvitationPreviewResponse(
                invitation.getId(),
                invitation.getWorkspaceId(),
                workspaceName,
                invitation.getProjectId(),
                projectName,
                invitation.getEmail(),
                invitation.getWorkspaceRole(),
                invitation.getProjectRole(),
                inviterName,
                userExists,
                invitation.getExpiresAt()
        );
    }

    @Transactional
    public InvitationResponse acceptInvitation(String rawToken, UUID acceptingUserId, String acceptingUserEmail) {
        WorkspaceInvitation invitation = findValidPendingByToken(rawToken);

        if (acceptingUserEmail == null || !invitation.getEmail().equalsIgnoreCase(acceptingUserEmail.trim())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "This invitation was sent to " + invitation.getEmail() + ". Sign in with that email to accept."
            );
        }

        workspaceService.addMemberIfAbsent(invitation.getWorkspaceId(), acceptingUserId, invitation.getWorkspaceRole());

        if (invitation.getProjectId() != null) {
            projectService.addProjectMemberIfAbsent(invitation.getProjectId(), acceptingUserId, invitation.getProjectRole());
        }

        invitation.markAccepted();
        invitationRepository.save(invitation);

        return toResponse(invitation, false, null);
    }

    private WorkspaceInvitation findValidPendingByToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invitation token is required");
        }
        String hash = sha256Hex(rawToken.trim());
        WorkspaceInvitation invitation = invitationRepository.findByTokenHash(hash)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Invitation not found or invalid"));

        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new ResponseStatusException(HttpStatus.GONE, "This invitation is no longer active (" + invitation.getStatus() + ")");
        }
        if (invitation.isExpired()) {
            invitation.markExpired();
            invitationRepository.save(invitation);
            throw new ResponseStatusException(HttpStatus.GONE, "This invitation has expired");
        }
        return invitation;
    }

    private String safeProjectName(UUID projectId, UUID userId) {
        try {
            return projectService.getProjectName(projectId);
        } catch (Exception ex) {
            return null;
        }
    }

    private InvitationResponse toResponse(WorkspaceInvitation inv, boolean emailSent, String inviteUrl) {
        String inviterName = userDirectoryPort.getUserSummaries(List.of(inv.getInvitedBy()))
                .getOrDefault(inv.getInvitedBy(), new UserDirectoryPort.UserSummary(inv.getInvitedBy(), "Admin", ""))
                .displayName();
        String projectName = inv.getProjectId() != null
                ? projectService.getProjectName(inv.getProjectId())
                : null;
        return new InvitationResponse(
                inv.getId(), inv.getWorkspaceId(), inv.getProjectId(), projectName,
                inv.getEmail(), inv.getWorkspaceRole(), inv.getProjectRole(),
                inv.getStatus().name(), inv.getInvitedBy(), inviterName,
                inv.getExpiresAt(), inv.getCreatedAt(), emailSent, inviteUrl
        );
    }

    private String normalizeRole(String raw, String fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        return raw.trim().toUpperCase(Locale.ROOT);
    }

    private String generateToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
