package com.nextrack.development.application.service;

import com.nextrack.development.api.dto.DevelopmentDtos.*;
import com.nextrack.development.domain.entity.ConnectedRepository;
import com.nextrack.development.domain.entity.IntegrationInstallation;
import com.nextrack.development.domain.entity.ProjectConnectedRepository;
import com.nextrack.development.domain.entity.WebhookInboxEvent;
import com.nextrack.development.domain.repository.ConnectedRepositoryRepository;
import com.nextrack.development.domain.repository.IntegrationInstallationRepository;
import com.nextrack.development.domain.repository.ProjectConnectedRepositoryRepository;
import com.nextrack.development.domain.repository.WebhookInboxEventRepository;
import com.nextrack.development.infrastructure.github.GitHubAppAuthService;
import com.nextrack.development.infrastructure.github.GitHubAppProperties;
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

    public DevelopmentService(
            IntegrationInstallationRepository installationRepository,
            ConnectedRepositoryRepository connectedRepositoryRepository,
            ProjectConnectedRepositoryRepository projectConnectedRepositoryRepository,
            WebhookInboxEventRepository webhookInboxEventRepository,
            GitHubAppAuthService gitHubAppAuthService,
            GitHubAppProperties gitHubAppProperties
    ) {
        this.installationRepository = installationRepository;
        this.connectedRepositoryRepository = connectedRepositoryRepository;
        this.projectConnectedRepositoryRepository = projectConnectedRepositoryRepository;
        this.webhookInboxEventRepository = webhookInboxEventRepository;
        this.gitHubAppAuthService = gitHubAppAuthService;
        this.gitHubAppProperties = gitHubAppProperties;
    }

    @Transactional
    public InstallationResponse registerInstallation(UUID workspaceId, CreateInstallationRequest request) {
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
    public InstallationResponse completeGitHubInstallationCallback(UUID workspaceId, Long installationId) {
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
    public List<InstallationResponse> listInstallations(UUID workspaceId) {
        return installationRepository.findAllByWorkspaceId(workspaceId)
                .stream()
                .map(this::toInstallationResponse)
                .toList();
    }

    @Transactional
    public ConnectedRepositoryResponse connectRepository(UUID installationId, ConnectRepositoryRequest request) {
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
    public List<WebhookInboxEventResponse> listRecentWebhookEvents() {
        return webhookInboxEventRepository.findTop20ByOrderByReceivedAtDesc()
                .stream()
                .map(this::toWebhookInboxEventResponse)
                .toList();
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
    public List<ConnectedRepositoryResponse> listRepositoriesForInstallation(UUID installationId) {
        return connectedRepositoryRepository.findAllByInstallationId(installationId)
                .stream()
                .map(this::toConnectedRepositoryResponse)
                .toList();
    }

    @Transactional
    public void linkRepositoryToProject(UUID projectId, UUID repositoryId, UUID connectedBy) {
        if (!projectConnectedRepositoryRepository.existsByProjectIdAndRepositoryId(projectId, repositoryId)) {
            ProjectConnectedRepository link = new ProjectConnectedRepository(projectId, repositoryId, connectedBy);
            projectConnectedRepositoryRepository.save(link);
        }
    }

    @Transactional
    public void unlinkRepositoryFromProject(UUID projectId, UUID repositoryId) {
        projectConnectedRepositoryRepository.deleteByProjectIdAndRepositoryId(projectId, repositoryId);
    }

    @Transactional(readOnly = true)
    public List<ConnectedRepositoryResponse> listProjectRepositories(UUID projectId) {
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
                event.getErrorMessage(),
                event.getReceivedAt(),
                event.getProcessedAt()
        );
    }
}
