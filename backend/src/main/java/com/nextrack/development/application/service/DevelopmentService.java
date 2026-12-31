package com.nextrack.development.application.service;

import com.nextrack.development.api.dto.DevelopmentDtos.*;
import com.nextrack.development.domain.entity.ConnectedRepository;
import com.nextrack.development.domain.entity.IntegrationInstallation;
import com.nextrack.development.domain.entity.ProjectConnectedRepository;
import com.nextrack.development.domain.entity.WebhookInboxEvent;
import com.nextrack.development.domain.entity.WebhookInboxStatus;
import com.nextrack.development.domain.repository.ConnectedRepositoryRepository;
import com.nextrack.development.domain.repository.IntegrationInstallationRepository;
import com.nextrack.development.domain.repository.ProjectConnectedRepositoryRepository;
import com.nextrack.development.domain.repository.WebhookInboxEventRepository;
import com.nextrack.development.infrastructure.github.GitHubAppAuthService;
import com.nextrack.development.infrastructure.github.GitHubAppProperties;
import com.nextrack.project.application.service.ProjectService;
import com.nextrack.workspace.application.service.WorkspaceService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class DevelopmentService {

    private final IntegrationInstallationRepository installationRepository;
    private final ConnectedRepositoryRepository connectedRepositoryRepository;
    private final ProjectConnectedRepositoryRepository projectConnectedRepositoryRepository;
    private final WebhookInboxEventRepository webhookInboxEventRepository;
    private final GitHubAppAuthService gitHubAppAuthService;
    private final GitHubAppProperties gitHubAppProperties;
    private final WorkspaceService workspaceService;
    private final ProjectService projectService;

    public DevelopmentService(
            IntegrationInstallationRepository installationRepository,
            ConnectedRepositoryRepository connectedRepositoryRepository,
            ProjectConnectedRepositoryRepository projectConnectedRepositoryRepository,
            WebhookInboxEventRepository webhookInboxEventRepository,
            GitHubAppAuthService gitHubAppAuthService,
            GitHubAppProperties gitHubAppProperties,
            WorkspaceService workspaceService,
            ProjectService projectService
    ) {
        this.installationRepository = installationRepository;
        this.connectedRepositoryRepository = connectedRepositoryRepository;
        this.projectConnectedRepositoryRepository = projectConnectedRepositoryRepository;
        this.webhookInboxEventRepository = webhookInboxEventRepository;
        this.gitHubAppAuthService = gitHubAppAuthService;
        this.gitHubAppProperties = gitHubAppProperties;
        this.workspaceService = workspaceService;
        this.projectService = projectService;
    }

    @Transactional
    public InstallationResponse registerInstallation(UUID workspaceId, CreateInstallationRequest request, UUID requestingUserId) {
        workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
        IntegrationInstallation installation = new IntegrationInstallation(
                workspaceId,
                "GITHUB",
                request.installationId(),
                request.accountName(),
                request.repositorySelection(),
                request.permissions(),
                null
        );

        IntegrationInstallation saved = installationRepository.save(installation);
        return toInstallationResponse(saved);
    }

    @Transactional
    public InstallationResponse completeGitHubInstallationCallback(UUID workspaceId, Long installationId, UUID requestingUserId) {
        workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
        IntegrationInstallation existing = installationRepository
                .findByProviderAndInstallationId("GITHUB", installationId)
                .orElse(null);

        if (existing != null) {
            if (!existing.getWorkspaceId().equals(workspaceId)) {
                throw new IllegalStateException(
                        "GitHub installation #" + installationId + " is already registered to another workspace."
                );
            }
            syncInstallationRepositories(existing.getId());
            return toInstallationResponse(existing);
        }

        GitHubAppAuthService.GitHubInstallationSummary details =
                gitHubAppAuthService.fetchInstallationDetails(installationId);

        IntegrationInstallation installation = new IntegrationInstallation(
                workspaceId,
                "GITHUB",
                details.installationId(),
                details.accountName(),
                details.repositorySelection(),
                "{}",
                null
        );
        IntegrationInstallation saved = installationRepository.save(installation);
        syncInstallationRepositories(saved.getId());
        return toInstallationResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<InstallationResponse> listInstallations(UUID workspaceId, UUID requestingUserId) {
        workspaceService.assertUserIsMember(workspaceId, requestingUserId);
        return installationRepository.findAllByWorkspaceId(workspaceId)
                .stream()
                .map(this::toInstallationResponse)
                .toList();
    }

    @Transactional
    public ConnectedRepositoryResponse connectRepository(UUID installationId, ConnectRepositoryRequest request, UUID requestingUserId) {
        IntegrationInstallation installation = installationRepository.findById(installationId)
                .orElseThrow(() -> new IllegalArgumentException("GitHub installation not found: " + installationId));
        workspaceService.assertUserIsWorkspaceAdmin(installation.getWorkspaceId(), requestingUserId);
        ConnectedRepository existing = connectedRepositoryRepository
                .findByInstallationIdAndExternalRepoId(installationId, request.externalRepoId())
                .orElse(null);

        if (existing != null) {
            existing.setLastSyncedAt(Instant.now());
            return toConnectedRepositoryResponse(connectedRepositoryRepository.save(existing));
        }

        ConnectedRepository repo = new ConnectedRepository(
                installationId,
                "GITHUB",
                request.externalRepoId(),
                request.name(),
                request.fullName(),
                request.htmlUrl(),
                request.defaultBranch(),
                true
        );

        ConnectedRepository saved = connectedRepositoryRepository.save(repo);
        return toConnectedRepositoryResponse(saved);
    }

    @Transactional
    public List<ConnectedRepositoryResponse> syncInstallationRepositories(UUID installationId, UUID requestingUserId) {
        IntegrationInstallation installation = installationRepository.findById(installationId)
                .orElseThrow(() -> new IllegalArgumentException("GitHub installation not found: " + installationId));
        workspaceService.assertUserIsWorkspaceAdmin(installation.getWorkspaceId(), requestingUserId);
        return syncInstallationRepositories(installationId);
    }

    @Transactional
    public List<ConnectedRepositoryResponse> syncInstallationRepositories(UUID installationId) {
        IntegrationInstallation installation = installationRepository.findById(installationId)
                .orElseThrow(() -> new IllegalArgumentException("GitHub installation not found: " + installationId));

        List<GitHubAppAuthService.GitHubRepoSummary> remoteRepos =
                gitHubAppAuthService.listInstallationRepositories(installation.getInstallationId());

        Instant now = Instant.now();
        for (GitHubAppAuthService.GitHubRepoSummary remote : remoteRepos) {
            ConnectedRepository repo = connectedRepositoryRepository
                    .findByInstallationIdAndExternalRepoId(installationId, remote.externalRepoId())
                    .orElseGet(() -> new ConnectedRepository(
                            installationId,
                            "GITHUB",
                            remote.externalRepoId(),
                            remote.name(),
                            remote.fullName(),
                            remote.htmlUrl(),
                            remote.defaultBranch(),
                            true
                    ));
            repo.setLastSyncedAt(now);
            connectedRepositoryRepository.save(repo);
        }

        return listRepositoriesForInstallation(installationId);
    }

    @Transactional(readOnly = true)
    public Page<WebhookInboxEventResponse> listRecentWebhookEvents(
            UUID requestingUserId,
            UUID workspaceId,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Pageable pageable = PageRequest.of(safePage, safeSize);

        List<UUID> targetWorkspaceIds;
        if (workspaceId != null) {
            workspaceService.assertUserIsWorkspaceAdmin(workspaceId, requestingUserId);
            targetWorkspaceIds = List.of(workspaceId);
        } else {
            targetWorkspaceIds = workspaceService.listAdminWorkspaceIdsForUser(requestingUserId);
            if (targetWorkspaceIds.isEmpty()) {
                throw new AccessDeniedException("Operation requires WORKSPACE_ADMIN privileges");
            }
        }

        return webhookInboxEventRepository.findByWorkspaceIdsOrderByReceivedAtDesc(targetWorkspaceIds, pageable)
                .map(this::toWebhookInboxEventResponse);
    }

    @Transactional
    public WebhookInboxEventResponse retryWebhookEvent(UUID inboxEventId, UUID requestingUserId) {
        WebhookInboxEvent event = webhookInboxEventRepository.findById(inboxEventId)
                .orElseThrow(() -> new IllegalArgumentException("Webhook inbox event not found: " + inboxEventId));
        if (!workspaceService.isUserWorkspaceAdminInAny(requestingUserId)) {
            throw new AccessDeniedException("Operation requires WORKSPACE_ADMIN privileges");
        }
        event.setStatus(WebhookInboxStatus.PENDING);
        event.setRetryCount(0);
        event.setNextRetryAt(Instant.now());
        event.setLeaseOwnerToken(null);
        event.setProcessingLeaseExpiresAt(null);
        event.setErrorMessage(null);
        event.setProcessedAt(null);
        return toWebhookInboxEventResponse(webhookInboxEventRepository.save(event));
    }

    public GitHubIntegrationConfigResponse getGitHubIntegrationConfig() {
        String slug = gitHubAppProperties.getAppSlug();
        String installUrl = (slug != null && !slug.isBlank())
                ? "https://github.com/apps/" + slug.trim() + "/installations/new"
                : null;
        boolean configured = gitHubAppProperties.getPrivateKey() != null
                && !gitHubAppProperties.getPrivateKey().isBlank();
        return new GitHubIntegrationConfigResponse(
                gitHubAppProperties.getAppId(),
                slug,
                installUrl,
                configured
        );
    }

    @Transactional(readOnly = true)
    public List<ConnectedRepositoryResponse> listRepositoriesForInstallation(UUID installationId, UUID requestingUserId) {
        IntegrationInstallation installation = installationRepository.findById(installationId)
                .orElseThrow(() -> new IllegalArgumentException("GitHub installation not found: " + installationId));
        workspaceService.assertUserIsMember(installation.getWorkspaceId(), requestingUserId);
        return listRepositoriesForInstallation(installationId);
    }

    @Transactional(readOnly = true)
    public List<ConnectedRepositoryResponse> listRepositoriesForInstallation(UUID installationId) {
        return connectedRepositoryRepository.findAllByInstallationId(installationId)
                .stream()
                .map(this::toConnectedRepositoryResponse)
                .toList();
    }

    @Transactional
    public void linkRepositoryToProject(UUID projectId, UUID repositoryId, UUID connectedBy) {
        projectService.assertUserCanContribute(projectId, connectedBy);
        if (!projectConnectedRepositoryRepository.existsByProjectIdAndRepositoryId(projectId, repositoryId)) {
            ProjectConnectedRepository link = new ProjectConnectedRepository(projectId, repositoryId, connectedBy);
            projectConnectedRepositoryRepository.save(link);
        }
    }

    @Transactional
    public void unlinkRepositoryFromProject(UUID projectId, UUID repositoryId, UUID requestingUserId) {
        projectService.assertUserCanContribute(projectId, requestingUserId);
        projectConnectedRepositoryRepository.deleteByProjectIdAndRepositoryId(projectId, repositoryId);
    }

    @Transactional(readOnly = true)
    public List<ConnectedRepositoryResponse> listProjectRepositories(UUID projectId, UUID requestingUserId) {
        if (!projectService.isUserProjectMember(projectId, requestingUserId)) {
            throw new AccessDeniedException("User is not a member of this project");
        }
        List<UUID> repoIds = projectConnectedRepositoryRepository.findAllByProjectId(projectId)
                .stream()
                .map(ProjectConnectedRepository::getRepositoryId)
                .toList();

        return connectedRepositoryRepository.findAllById(repoIds)
                .stream()
                .map(this::toConnectedRepositoryResponse)
                .toList();
    }

    private InstallationResponse toInstallationResponse(IntegrationInstallation inst) {
        return new InstallationResponse(
                inst.getId(),
                inst.getWorkspaceId(),
                inst.getProvider(),
                inst.getInstallationId(),
                inst.getAccountName(),
                inst.getRepositorySelection(),
                inst.getCreatedAt()
        );
    }

    private ConnectedRepositoryResponse toConnectedRepositoryResponse(ConnectedRepository repo) {
        return new ConnectedRepositoryResponse(
                repo.getId(),
                repo.getInstallationId(),
                repo.getProvider(),
                repo.getExternalRepoId(),
                repo.getName(),
                repo.getFullName(),
                repo.getHtmlUrl(),
                repo.getDefaultBranch(),
                repo.isActive(),
                repo.getLastSyncedAt()
        );
    }

    private WebhookInboxEventResponse toWebhookInboxEventResponse(WebhookInboxEvent event) {
        return new WebhookInboxEventResponse(
                event.getId(),
                event.getProvider(),
                event.getDeliveryId(),
                event.getEventType(),
                event.getStatus().name(),
                event.getRetryCount(),
                sanitizeErrorMessage(event.getErrorMessage()),
                event.getReceivedAt(),
                event.getProcessedAt()
        );
    }

    private String sanitizeErrorMessage(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String singleLine = raw.replaceAll("\\s+", " ").trim();
        return singleLine.length() > 240 ? singleLine.substring(0, 237) + "..." : singleLine;
    }
}
