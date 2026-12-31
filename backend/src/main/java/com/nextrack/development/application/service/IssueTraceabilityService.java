package com.nextrack.development.application.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.nextrack.audit.application.service.AuditService;
import com.nextrack.development.api.dto.DevelopmentDtos.*;
import com.nextrack.development.application.service.IssueKeyParser.ParsedIssueKey;
import com.nextrack.development.domain.entity.*;
import com.nextrack.development.domain.repository.*;
import com.nextrack.identity.application.service.AuthService;
import com.nextrack.issue.application.service.IssueService;
import com.nextrack.project.application.service.ProjectService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.modulith.NamedInterface;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

@NamedInterface
@Service
public class IssueTraceabilityService {

    private static final Logger log = LoggerFactory.getLogger(IssueTraceabilityService.class);

    private final ConnectedRepositoryRepository connectedRepositoryRepository;
    private final IntegrationInstallationRepository integrationInstallationRepository;
    private final ProjectConnectedRepositoryRepository projectConnectedRepositoryRepository;
    private final DevelopmentBranchRepository branchRepository;
    private final DevelopmentCommitRepository commitRepository;
    private final PullRequestRepository pullRequestRepository;
    private final BuildRepository buildRepository;
    private final DeploymentRepository deploymentRepository;
    private final IssueDevelopmentBranchRepository issueBranchRepository;
    private final IssueDevelopmentCommitRepository issueCommitRepository;
    private final IssuePullRequestRepository issuePullRequestRepository;
    private final IssueBuildRepository issueBuildRepository;
    private final IssueDeploymentRepository issueDeploymentRepository;
    private final IssueService issueService;
    private final ProjectService projectService;
    private final AuthService authService;
    private final AuditService auditService;

    public IssueTraceabilityService(
            ConnectedRepositoryRepository connectedRepositoryRepository,
            IntegrationInstallationRepository integrationInstallationRepository,
            ProjectConnectedRepositoryRepository projectConnectedRepositoryRepository,
            DevelopmentBranchRepository branchRepository,
            DevelopmentCommitRepository commitRepository,
            PullRequestRepository pullRequestRepository,
            BuildRepository buildRepository,
            DeploymentRepository deploymentRepository,
            IssueDevelopmentBranchRepository issueBranchRepository,
            IssueDevelopmentCommitRepository issueCommitRepository,
            IssuePullRequestRepository issuePullRequestRepository,
            IssueBuildRepository issueBuildRepository,
            IssueDeploymentRepository issueDeploymentRepository,
            IssueService issueService,
            ProjectService projectService,
            AuthService authService,
            AuditService auditService
    ) {
        this.connectedRepositoryRepository = connectedRepositoryRepository;
        this.integrationInstallationRepository = integrationInstallationRepository;
        this.projectConnectedRepositoryRepository = projectConnectedRepositoryRepository;
        this.branchRepository = branchRepository;
        this.commitRepository = commitRepository;
        this.pullRequestRepository = pullRequestRepository;
        this.buildRepository = buildRepository;
        this.deploymentRepository = deploymentRepository;
        this.issueBranchRepository = issueBranchRepository;
        this.issueCommitRepository = issueCommitRepository;
        this.issuePullRequestRepository = issuePullRequestRepository;
        this.issueBuildRepository = issueBuildRepository;
        this.issueDeploymentRepository = issueDeploymentRepository;
        this.issueService = issueService;
        this.projectService = projectService;
        this.authService = authService;
        this.auditService = auditService;
    }

    /**
     * Ingests a GitHub push event payload: updates branch, commits, and auto-links issue keys.
     */
    @Transactional
    public void processPushEvent(JsonNode payload) {
        ConnectedRepository repo = resolveRepository(payload);
        if (repo == null) {
            log.warn("Skipping push processing: repository not recognized in NexTrack");
            return;
        }

        repo.setLastSyncedAt(Instant.now());
        connectedRepositoryRepository.save(repo);

        String ref = payload.path("ref").asText("");
        String branchName = ref.startsWith("refs/heads/") ? ref.substring("refs/heads/".length()) : ref;
        String headSha = payload.path("after").asText(null);

        DevelopmentBranch branch;
        if (!branchName.isBlank()) {
            branch = branchRepository.findByRepositoryIdAndName(repo.getId(), branchName)
                    .map(existing -> {
                        if (headSha != null && !headSha.isBlank()) {
                            existing.updateLastCommitSha(headSha);
                        }
                        return branchRepository.save(existing);
                    })
                    .orElseGet(() -> branchRepository.save(new DevelopmentBranch(repo.getId(), branchName, headSha)));

            // Extract issue keys from branch name and auto-link
            Set<ParsedIssueKey> branchKeys = IssueKeyParser.extractIssueKeys(branchName);
            linkBranchToMatchingIssues(branch, branchKeys);
        }

        // Process commits
        JsonNode commitsNode = payload.path("commits");
        if (commitsNode.isArray()) {
            for (JsonNode commitNode : commitsNode) {
                String sha = commitNode.path("id").asText();
                if (sha.isBlank()) {
                    continue;
                }
                String message = commitNode.path("message").asText("");
                String authorName = commitNode.path("author").path("name").asText("Unknown");
                String authorEmail = commitNode.path("author").path("email").asText("unknown@example.com");
                String commitUrl = commitNode.path("url").asText("");
                Instant timestamp = parseInstant(commitNode.path("timestamp").asText(null));

                DevelopmentCommit commit = commitRepository.findByRepositoryIdAndCommitSha(repo.getId(), sha)
                        .orElseGet(() -> commitRepository.save(new DevelopmentCommit(
                                repo.getId(), sha, message, authorName, authorEmail, commitUrl, timestamp
                        )));

                Set<ParsedIssueKey> commitKeys = IssueKeyParser.extractIssueKeys(message);
                linkCommitToMatchingIssues(commit, commitKeys);
            }
        }
    }

    /**
     * Ingests a GitHub pull_request event payload: updates PR details and auto-links issue keys.
     */
    @Transactional
    public void processPullRequestEvent(JsonNode payload) {
        ConnectedRepository repo = resolveRepository(payload);
        if (repo == null) {
            log.warn("Skipping pull_request processing: repository not recognized in NexTrack");
            return;
        }

        repo.setLastSyncedAt(Instant.now());
        connectedRepositoryRepository.save(repo);

        JsonNode prNode = payload.path("pull_request");
        if (prNode.isMissingNode() || prNode.isNull()) {
            return;
        }

        Long providerPrId = prNode.path("id").asLong();
        Integer prNumber = prNode.path("number").asInt();
        String title = prNode.path("title").asText("");
        String description = prNode.path("body").asText("");
        String sourceBranch = prNode.path("head").path("ref").asText("");
        String targetBranch = prNode.path("base").path("ref").asText("");
        String prUrl = prNode.path("html_url").asText("");
        String state = prNode.path("state").asText("open");
        boolean isDraft = prNode.path("draft").asBoolean(false);
        boolean merged = prNode.path("merged").asBoolean(false);
        Instant mergedAt = parseInstant(prNode.path("merged_at").asText(null));
        Instant providerUpdatedAt = parseInstant(prNode.path("updated_at").asText(null));

        String status = merged ? "MERGED" : ("closed".equalsIgnoreCase(state) ? "CLOSED" : "OPEN");
        String reviewStatus = "PENDING";

        PullRequest pr = pullRequestRepository.findByRepositoryIdAndPrNumber(repo.getId(), prNumber)
                .map(existing -> {
                    if (providerUpdatedAt != null
                            && existing.getProviderUpdatedAt() != null
                            && providerUpdatedAt.isBefore(existing.getProviderUpdatedAt())) {
                        log.info("Ignoring out-of-order pull_request event for PR #{}: event updated_at={} < stored={}",
                                prNumber, providerUpdatedAt, existing.getProviderUpdatedAt());
                        return existing;
                    }
                    existing.updateDetails(title, description, sourceBranch, targetBranch, status, reviewStatus, isDraft, mergedAt);
                    if (providerUpdatedAt != null) {
                        existing.setProviderUpdatedAt(providerUpdatedAt);
                    }
                    return pullRequestRepository.save(existing);
                })
                .orElseGet(() -> {
                    PullRequest created = new PullRequest(
                            repo.getId(), providerPrId, prNumber, title, description,
                            sourceBranch, targetBranch, prUrl, status, reviewStatus, isDraft, mergedAt
                    );
                    created.setProviderUpdatedAt(providerUpdatedAt);
                    return pullRequestRepository.save(created);
                });

        Set<ParsedIssueKey> prKeys = new LinkedHashSet<>();
        prKeys.addAll(IssueKeyParser.extractIssueKeys(title));
        prKeys.addAll(IssueKeyParser.extractIssueKeys(description));
        prKeys.addAll(IssueKeyParser.extractIssueKeys(sourceBranch));

        linkPullRequestToMatchingIssues(pr, prKeys);
    }

    /**
     * Ingests a GitHub workflow_run event payload: updates CI build status and auto-links to issues.
     */
    @Transactional
    public void processWorkflowRunEvent(JsonNode payload) {
        ConnectedRepository repo = resolveRepository(payload);
        if (repo == null) {
            log.warn("Skipping workflow_run processing: repository not recognized in NexTrack");
            return;
        }

        JsonNode runNode = payload.path("workflow_run");
        if (runNode.isMissingNode() || runNode.isNull()) {
            return;
        }

        String externalBuildId = String.valueOf(runNode.path("id").asLong());
        long buildNumber = runNode.path("run_number").asLong(1L);
        String pipelineName = runNode.path("name").asText("CI");
        String commitSha = runNode.path("head_sha").asText("");
        String branchName = runNode.path("head_branch").asText("");
        String buildUrl = runNode.path("html_url").asText("");

        String rawStatus = runNode.path("status").asText("queued").toLowerCase();
        String rawConclusion = runNode.path("conclusion").asText("").toLowerCase();

        String status;
        if ("queued".equals(rawStatus) || "waiting".equals(rawStatus)) {
            status = "QUEUED";
        } else if ("in_progress".equals(rawStatus)) {
            status = "IN_PROGRESS";
        } else if ("completed".equals(rawStatus)) {
            if ("success".equals(rawConclusion)) {
                status = "SUCCESS";
            } else if ("cancelled".equals(rawConclusion)) {
                status = "CANCELLED";
            } else {
                status = "FAILED";
            }
        } else {
            status = "QUEUED";
        }

        Instant startedAt = parseInstant(runNode.path("run_started_at").asText(null));
        Instant completedAt = "completed".equals(rawStatus) ? parseInstant(runNode.path("updated_at").asText(null)) : null;
        Integer durationSeconds = null;
        if (startedAt != null && completedAt != null) {
            durationSeconds = (int) Math.max(0, Duration.between(startedAt, completedAt).toSeconds());
        }

        Integer finalDuration = durationSeconds;
        Build build = buildRepository.findByRepositoryIdAndExternalBuildId(repo.getId(), externalBuildId)
                .map(existing -> {
                    existing.updateStatus(status, buildUrl, startedAt, completedAt, finalDuration);
                    return buildRepository.save(existing);
                })
                .orElseGet(() -> buildRepository.save(new Build(
                        repo.getId(), externalBuildId, buildNumber, pipelineName, commitSha, branchName,
                        status, buildUrl, startedAt, completedAt, finalDuration
                )));

        linkBuildToMatchingIssues(repo, build);
    }

    /**
     * Ingests a GitHub deployment_status event payload: updates environment deployment and auto-links to issues.
     */
    @Transactional
    public void processDeploymentStatusEvent(JsonNode payload) {
        ConnectedRepository repo = resolveRepository(payload);
        if (repo == null) {
            log.warn("Skipping deployment_status processing: repository not recognized in NexTrack");
            return;
        }

        JsonNode deployNode = payload.path("deployment");
        JsonNode statusNode = payload.path("deployment_status");
        if (deployNode.isMissingNode() || deployNode.isNull()) {
            return;
        }

        String externalDeploymentId = String.valueOf(deployNode.path("id").asLong());
        String environment = deployNode.path("environment").asText("development").toUpperCase();
        String commitSha = deployNode.path("sha").asText("");
        String deployedBy = deployNode.path("creator").path("login").asText("System");

        String rawState = statusNode.path("state").asText("in_progress").toLowerCase();
        String status;
        if ("pending".equals(rawState) || "queued".equals(rawState)) {
            status = "QUEUED";
        } else if ("in_progress".equals(rawState)) {
            status = "IN_PROGRESS";
        } else if ("success".equals(rawState)) {
            status = "SUCCESS";
        } else if ("inactive".equals(rawState)) {
            status = "CANCELLED";
        } else {
            status = "FAILED";
        }

        String deploymentUrl = statusNode.path("target_url").asText(null);
        Instant startedAt = parseInstant(deployNode.path("created_at").asText(null));
        Instant completedAt = ("SUCCESS".equals(status) || "FAILED".equals(status)) ? parseInstant(statusNode.path("created_at").asText(null)) : null;

        Deployment deployment = deploymentRepository.findByRepositoryIdAndExternalDeploymentId(repo.getId(), externalDeploymentId)
                .map(existing -> {
                    existing.updateStatus(status, deploymentUrl, completedAt);
                    return deploymentRepository.save(existing);
                })
                .orElseGet(() -> deploymentRepository.save(new Deployment(
                        repo.getId(), externalDeploymentId, environment, commitSha, status, deploymentUrl, deployedBy, startedAt, completedAt
                )));

        linkDeploymentToMatchingIssues(repo, deployment);
    }

    /**
     * Retrieves all development artifacts linked to an issue (branches, commits, and pull requests).
     */
    @Transactional(readOnly = true)
    public IssueDevelopmentResponse getIssueDevelopment(UUID issueId, UUID requestingUserId) {
        UUID projectId = issueService.getIssueProjectId(issueId, requestingUserId);
        if (!projectService.isUserProjectMember(projectId, requestingUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to project issues");
        }

        Map<UUID, ConnectedRepository> repoCache = new HashMap<>();

        List<LinkedBranchResponse> branches = issueBranchRepository.findAllByIssueId(issueId).stream()
                .map(link -> {
                    DevelopmentBranch b = branchRepository.findById(link.getBranchId()).orElse(null);
                    if (b == null) return null;
                    ConnectedRepository r = getCachedRepo(b.getRepositoryId(), repoCache);
                    String linkedByName = authService.getUserDisplayName(link.getLinkedBy());
                    return new LinkedBranchResponse(
                            b.getId(), b.getId(), b.getName(), b.getLastCommitSha(),
                            b.getRepositoryId(), r != null ? r.getFullName() : "Repository",
                            link.getLinkType(), link.getLinkedAt(), linkedByName
                    );
                })
                .filter(Objects::nonNull)
                .toList();

        List<LinkedCommitResponse> commits = issueCommitRepository.findAllByIssueId(issueId).stream()
                .map(link -> {
                    DevelopmentCommit c = commitRepository.findById(link.getCommitId()).orElse(null);
                    if (c == null) return null;
                    ConnectedRepository r = getCachedRepo(c.getRepositoryId(), repoCache);
                    String linkedByName = authService.getUserDisplayName(link.getLinkedBy());
                    return new LinkedCommitResponse(
                            c.getId(), c.getId(), c.getCommitSha(), c.getMessage(),
                            c.getAuthorName(), c.getAuthorEmail(), c.getCommitUrl(), c.getCommittedAt(),
                            c.getRepositoryId(), r != null ? r.getFullName() : "Repository",
                            link.getLinkType(), link.getLinkedAt(), linkedByName
                    );
                })
                .filter(Objects::nonNull)
                .toList();

        List<LinkedPullRequestResponse> pullRequests = issuePullRequestRepository.findAllByIssueId(issueId).stream()
                .map(link -> {
                    PullRequest pr = pullRequestRepository.findById(link.getPullRequestId()).orElse(null);
                    if (pr == null) return null;
                    ConnectedRepository r = getCachedRepo(pr.getRepositoryId(), repoCache);
                    String linkedByName = authService.getUserDisplayName(link.getLinkedBy());
                    return new LinkedPullRequestResponse(
                            pr.getId(), pr.getId(), pr.getProviderPrId(), pr.getPrNumber(),
                            pr.getTitle(), pr.getDescription(), pr.getSourceBranch(), pr.getTargetBranch(),
                            pr.getPrUrl(), pr.getStatus(), pr.getReviewStatus(), pr.isDraft(), pr.getMergedAt(),
                            pr.getRepositoryId(), r != null ? r.getFullName() : "Repository",
                            link.getLinkType(), link.getLinkedAt(), linkedByName
                    );
                })
                .filter(Objects::nonNull)
                .toList();

        List<LinkedBuildResponse> builds = issueBuildRepository.findAllByIssueId(issueId).stream()
                .map(link -> {
                    Build b = buildRepository.findById(link.getBuildId()).orElse(null);
                    if (b == null) return null;
                    ConnectedRepository r = getCachedRepo(b.getRepositoryId(), repoCache);
                    return new LinkedBuildResponse(
                            b.getId(), b.getId(), b.getExternalBuildId(), b.getBuildNumber(),
                            b.getPipelineName(), b.getCommitSha(), b.getBranchName(),
                            b.getStatus(), b.getBuildUrl(), b.getStartedAt(), b.getCompletedAt(),
                            b.getDurationSeconds(), b.getRepositoryId(),
                            r != null ? r.getFullName() : "Repository",
                            link.getLinkType(), link.getLinkedAt()
                    );
                })
                .filter(Objects::nonNull)
                .toList();

        List<LinkedDeploymentResponse> deployments = issueDeploymentRepository.findAllByIssueId(issueId).stream()
                .map(link -> {
                    Deployment d = deploymentRepository.findById(link.getDeploymentId()).orElse(null);
                    if (d == null) return null;
                    ConnectedRepository r = getCachedRepo(d.getRepositoryId(), repoCache);
                    return new LinkedDeploymentResponse(
                            d.getId(), d.getId(), d.getExternalDeploymentId(), d.getEnvironment(),
                            d.getCommitSha(), d.getStatus(), d.getDeploymentUrl(), d.getDeployedBy(),
                            d.getStartedAt(), d.getCompletedAt(), d.getRepositoryId(),
                            r != null ? r.getFullName() : "Repository",
                            link.getLinkType(), link.getLinkedAt()
                    );
                })
                .filter(Objects::nonNull)
                .toList();

        int total = branches.size() + commits.size() + pullRequests.size() + builds.size() + deployments.size();
        return new IssueDevelopmentResponse(issueId, branches, commits, pullRequests, builds, deployments, total);
    }

    /**
     * Manually links a branch, commit, or pull request to an issue.
     */
    @Transactional
    public void linkArtifactToIssue(UUID issueId, ManualLinkRequest request, UUID requestingUserId) {
        UUID projectId = issueService.getIssueProjectId(issueId, requestingUserId);
        projectService.assertUserCanContribute(projectId, requestingUserId);

        String type = request.artifactType() != null ? request.artifactType().toUpperCase() : "";
        List<UUID> connectedRepoIds = getProjectConnectedRepoIds(projectId);

        switch (type) {
            case "BRANCH" -> {
                DevelopmentBranch branch = resolveBranch(request, connectedRepoIds);
                if (issueBranchRepository.existsByIssueIdAndBranchId(issueId, branch.getId())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Branch is already linked to this issue");
                }
                issueBranchRepository.save(new IssueDevelopmentBranch(issueId, branch.getId(), "MANUAL", requestingUserId));
            }
            case "COMMIT" -> {
                DevelopmentCommit commit = resolveCommit(request, connectedRepoIds);
                if (issueCommitRepository.existsByIssueIdAndCommitId(issueId, commit.getId())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Commit is already linked to this issue");
                }
                issueCommitRepository.save(new IssueDevelopmentCommit(issueId, commit.getId(), "MANUAL", requestingUserId));
            }
            case "PULL_REQUEST", "PR" -> {
                PullRequest pr = resolvePullRequest(request, connectedRepoIds);
                if (issuePullRequestRepository.existsByIssueIdAndPullRequestId(issueId, pr.getId())) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Pull Request is already linked to this issue");
                }
                issuePullRequestRepository.save(new IssuePullRequest(issueId, pr.getId(), "MANUAL", requestingUserId));
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid artifactType: " + request.artifactType());
        }

        auditService.recordEvent(
                requestingUserId,
                "ISSUE",
                issueId,
                "DEVELOPMENT_ARTIFACT_LINKED",
                null,
                "{\"artifactType\":\"" + type + "\",\"issueId\":\"" + issueId + "\"}",
                null
        );
    }

    /**
     * Unlinks a branch, commit, or pull request from an issue without deleting the underlying record.
     */
    @Transactional
    public void unlinkArtifactFromIssue(UUID issueId, UUID targetId, UUID requestingUserId) {
        UUID projectId = issueService.getIssueProjectId(issueId, requestingUserId);
        projectService.assertUserCanContribute(projectId, requestingUserId);

        boolean removed = false;
        if (issueBranchRepository.existsByIssueIdAndBranchId(issueId, targetId)) {
            issueBranchRepository.deleteByIssueIdAndBranchId(issueId, targetId);
            removed = true;
        } else if (issueCommitRepository.existsByIssueIdAndCommitId(issueId, targetId)) {
            issueCommitRepository.deleteByIssueIdAndCommitId(issueId, targetId);
            removed = true;
        } else if (issuePullRequestRepository.existsByIssueIdAndPullRequestId(issueId, targetId)) {
            issuePullRequestRepository.deleteByIssueIdAndPullRequestId(issueId, targetId);
            removed = true;
        }

        if (!removed) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Development link not found for this issue");
        }

        auditService.recordEvent(
                requestingUserId,
                "ISSUE",
                issueId,
                "DEVELOPMENT_ARTIFACT_UNLINKED",
                null,
                "{\"targetId\":\"" + targetId + "\",\"issueId\":\"" + issueId + "\"}",
                null
        );
    }

    /**
     * Unlinks an artifact with explicit type name.
     */
    @Transactional
    public void unlinkArtifactFromIssue(UUID issueId, String linkType, UUID targetId, UUID requestingUserId) {
        UUID projectId = issueService.getIssueProjectId(issueId, requestingUserId);
        projectService.assertUserCanContribute(projectId, requestingUserId);

        String type = linkType.toUpperCase();
        switch (type) {
            case "BRANCH", "BRANCHES" -> {
                if (!issueBranchRepository.existsByIssueIdAndBranchId(issueId, targetId)) {
                    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch link not found");
                }
                issueBranchRepository.deleteByIssueIdAndBranchId(issueId, targetId);
            }
            case "COMMIT", "COMMITS" -> {
                if (!issueCommitRepository.existsByIssueIdAndCommitId(issueId, targetId)) {
                    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Commit link not found");
                }
                issueCommitRepository.deleteByIssueIdAndCommitId(issueId, targetId);
            }
            case "PULL_REQUEST", "PULL_REQUESTS", "PRS" -> {
                if (!issuePullRequestRepository.existsByIssueIdAndPullRequestId(issueId, targetId)) {
                    throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Pull request link not found");
                }
                issuePullRequestRepository.deleteByIssueIdAndPullRequestId(issueId, targetId);
            }
            default -> unlinkArtifactFromIssue(issueId, targetId, requestingUserId);
        }

        auditService.recordEvent(
                requestingUserId,
                "ISSUE",
                issueId,
                "DEVELOPMENT_ARTIFACT_UNLINKED",
                null,
                "{\"targetId\":\"" + targetId + "\",\"artifactType\":\"" + type + "\",\"issueId\":\"" + issueId + "\"}",
                null
        );
    }

    /**
     * Retrieves high-level development telemetry for an entire project.
     */
    @Transactional(readOnly = true)
    public ProjectDevelopmentOverviewResponse getProjectDevelopmentOverview(UUID projectId, UUID requestingUserId) {
        if (!projectService.isUserProjectMember(projectId, requestingUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to project");
        }

        String projectKey = projectService.getProjectKey(projectId);
        Map<UUID, String> issueKeysById = issueService.findIssueKeyMapByProjectId(projectId, projectKey);
        Set<UUID> explicitRepoIds = new LinkedHashSet<>(
                projectConnectedRepositoryRepository.findAllByProjectId(projectId).stream()
                        .map(ProjectConnectedRepository::getRepositoryId)
                        .toList()
        );

        Set<UUID> projectIssueIds = issueKeysById.keySet();

        // Collect issue-linked artifact IDs & their primary issue key for this project
        Map<UUID, String> commitIssueKey = new LinkedHashMap<>();
        if (!projectIssueIds.isEmpty()) {
            issueCommitRepository.findAllByIssueIdIn(projectIssueIds)
                    .forEach(l -> commitIssueKey.putIfAbsent(l.getCommitId(), issueKeysById.get(l.getIssueId())));
        }
        Map<UUID, String> prIssueKey = new LinkedHashMap<>();
        if (!projectIssueIds.isEmpty()) {
            issuePullRequestRepository.findAllByIssueIdIn(projectIssueIds)
                    .forEach(l -> prIssueKey.putIfAbsent(l.getPullRequestId(), issueKeysById.get(l.getIssueId())));
        }
        Map<UUID, String> branchIssueKey = new LinkedHashMap<>();
        if (!projectIssueIds.isEmpty()) {
            issueBranchRepository.findAllByIssueIdIn(projectIssueIds)
                    .forEach(l -> branchIssueKey.putIfAbsent(l.getBranchId(), issueKeysById.get(l.getIssueId())));
        }
        Set<UUID> buildIds = new LinkedHashSet<>();
        if (!projectIssueIds.isEmpty()) {
            issueBuildRepository.findAllByIssueIdIn(projectIssueIds)
                    .forEach(l -> buildIds.add(l.getBuildId()));
        }
        Set<UUID> deploymentIds = new LinkedHashSet<>();
        if (!projectIssueIds.isEmpty()) {
            issueDeploymentRepository.findAllByIssueIdIn(projectIssueIds)
                    .forEach(l -> deploymentIds.add(l.getDeploymentId()));
        }

        // Derive repositories for this project's Code & Telemetry:
        // explicitly linked repos (or workspace repos if none explicitly linked) + any repo with issue-linked items
        Set<UUID> activeRepoIds = new LinkedHashSet<>(explicitRepoIds);
        if (activeRepoIds.isEmpty()) {
            activeRepoIds.addAll(getProjectConnectedRepoIds(projectId));
        }
        if (!commitIssueKey.isEmpty()) {
            commitRepository.findAllById(commitIssueKey.keySet()).forEach(c -> activeRepoIds.add(c.getRepositoryId()));
        }
        if (!prIssueKey.isEmpty()) {
            pullRequestRepository.findAllById(prIssueKey.keySet()).forEach(pr -> activeRepoIds.add(pr.getRepositoryId()));
        }
        if (!branchIssueKey.isEmpty()) {
            branchRepository.findAllById(branchIssueKey.keySet()).forEach(b -> activeRepoIds.add(b.getRepositoryId()));
        }
        if (!buildIds.isEmpty()) {
            buildRepository.findAllById(buildIds).forEach(b -> activeRepoIds.add(b.getRepositoryId()));
        }
        if (!deploymentIds.isEmpty()) {
            deploymentRepository.findAllById(deploymentIds).forEach(d -> activeRepoIds.add(d.getRepositoryId()));
        }

        List<UUID> activeRepoIdList = new ArrayList<>(activeRepoIds);

        List<DevelopmentCommit> allRepoCommits = activeRepoIdList.isEmpty()
                ? List.of()
                : commitRepository.findAllByRepositoryIdInOrderByCommittedAtDesc(activeRepoIdList, PageRequest.of(0, 200));
        List<PullRequest> allRepoPRs = activeRepoIdList.isEmpty()
                ? List.of()
                : pullRequestRepository.findAllByRepositoryIdInOrderByCreatedAtDesc(activeRepoIdList, PageRequest.of(0, 200));
        List<DevelopmentBranch> allRepoBranches = activeRepoIdList.isEmpty()
                ? List.of()
                : branchRepository.findAllByRepositoryIdIn(activeRepoIdList).stream()
                        .sorted(Comparator.comparing(DevelopmentBranch::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                        .toList();
        List<Build> allRepoBuilds = activeRepoIdList.isEmpty()
                ? List.of()
                : buildRepository.findAllByRepositoryIdInOrderByCreatedAtDesc(activeRepoIdList, PageRequest.of(0, 200));
        List<Deployment> allRepoDeployments = activeRepoIdList.isEmpty()
                ? List.of()
                : deploymentRepository.findAllByRepositoryIdInOrderByCreatedAtDesc(activeRepoIdList, PageRequest.of(0, 200));

        List<ConnectedRepository> repos = activeRepoIds.isEmpty()
                ? List.of()
                : connectedRepositoryRepository.findAllById(activeRepoIds);
        Map<UUID, String> repoNames = repos.stream()
                .collect(Collectors.toMap(ConnectedRepository::getId, ConnectedRepository::getFullName));

        List<ConnectedRepositoryResponse> repoResponses = repos.stream()
                .map(r -> new ConnectedRepositoryResponse(
                        r.getId(), r.getInstallationId(), r.getProvider(), r.getExternalRepoId(),
                        r.getName(), r.getFullName(), r.getHtmlUrl(), r.getDefaultBranch(),
                        r.isActive(), r.getLastSyncedAt()
                ))
                .toList();

        List<LinkedCommitResponse> recentCommits = allRepoCommits.stream()
                .limit(20)
                .map(c -> new LinkedCommitResponse(
                        c.getId(), c.getId(), c.getCommitSha(), c.getMessage(),
                        c.getAuthorName(), c.getAuthorEmail(), c.getCommitUrl(), c.getCommittedAt(),
                        c.getRepositoryId(), repoNames.getOrDefault(c.getRepositoryId(), "Repository"),
                        commitIssueKey.containsKey(c.getId()) ? "AUTO_EXTRACTED" : "REPOSITORY",
                        c.getCreatedAt(), commitIssueKey.get(c.getId())
                ))
                .toList();

        List<LinkedPullRequestResponse> recentPRs = allRepoPRs.stream()
                .limit(20)
                .map(pr -> new LinkedPullRequestResponse(
                        pr.getId(), pr.getId(), pr.getProviderPrId(), pr.getPrNumber(),
                        pr.getTitle(), pr.getDescription(), pr.getSourceBranch(), pr.getTargetBranch(),
                        pr.getPrUrl(), pr.getStatus(), pr.getReviewStatus(), pr.isDraft(), pr.getMergedAt(),
                        pr.getRepositoryId(), repoNames.getOrDefault(pr.getRepositoryId(), "Repository"),
                        prIssueKey.containsKey(pr.getId()) ? "AUTO_EXTRACTED" : "REPOSITORY",
                        pr.getCreatedAt(), prIssueKey.get(pr.getId())
                ))
                .toList();

        List<LinkedBranchResponse> recentBranches = allRepoBranches.stream()
                .limit(20)
                .map(b -> new LinkedBranchResponse(
                        b.getId(), b.getId(), b.getName(), b.getLastCommitSha(),
                        b.getRepositoryId(), repoNames.getOrDefault(b.getRepositoryId(), "Repository"),
                        branchIssueKey.containsKey(b.getId()) ? "AUTO_EXTRACTED" : "REPOSITORY",
                        b.getCreatedAt(), branchIssueKey.get(b.getId())
                ))
                .toList();

        List<LinkedBuildResponse> recentBuilds = allRepoBuilds.stream()
                .limit(20)
                .map(b -> new LinkedBuildResponse(
                        b.getId(), b.getId(), b.getExternalBuildId(), b.getBuildNumber(),
                        b.getPipelineName(), b.getCommitSha(), b.getBranchName(),
                        b.getStatus(), b.getBuildUrl(), b.getStartedAt(), b.getCompletedAt(),
                        b.getDurationSeconds(), b.getRepositoryId(),
                        repoNames.getOrDefault(b.getRepositoryId(), "Repository"),
                        buildIds.contains(b.getId()) ? "AUTO_EXTRACTED" : "REPOSITORY",
                        b.getCreatedAt()
                ))
                .toList();

        List<LinkedDeploymentResponse> recentDeployments = allRepoDeployments.stream()
                .limit(20)
                .map(d -> new LinkedDeploymentResponse(
                        d.getId(), d.getId(), d.getExternalDeploymentId(), d.getEnvironment(),
                        d.getCommitSha(), d.getStatus(), d.getDeploymentUrl(), d.getDeployedBy(),
                        d.getStartedAt(), d.getCompletedAt(), d.getRepositoryId(),
                        repoNames.getOrDefault(d.getRepositoryId(), "Repository"),
                        deploymentIds.contains(d.getId()) ? "AUTO_EXTRACTED" : "REPOSITORY",
                        d.getCreatedAt()
                ))
                .toList();

        long openPRs = allRepoPRs.stream().filter(pr -> "OPEN".equalsIgnoreCase(pr.getStatus())).count();
        long mergedPRs = allRepoPRs.stream().filter(pr -> "MERGED".equalsIgnoreCase(pr.getStatus())).count();
        long totalBuilds = allRepoBuilds.size();
        long successBuilds = allRepoBuilds.stream().filter(b -> "SUCCESS".equalsIgnoreCase(b.getStatus())).count();
        long failedBuilds = allRepoBuilds.stream().filter(b -> "FAILED".equalsIgnoreCase(b.getStatus())).count();
        long totalDeployments = allRepoDeployments.size();

        DevelopmentSummary summary = new DevelopmentSummary(
                repos.size(),
                allRepoBranches.size(),
                allRepoCommits.size(),
                allRepoPRs.size(),
                (int) openPRs,
                (int) mergedPRs,
                (int) totalBuilds,
                (int) successBuilds,
                (int) failedBuilds,
                (int) totalDeployments
        );

        return new ProjectDevelopmentOverviewResponse(
                repoResponses, recentCommits, recentPRs, recentBranches, recentBuilds, recentDeployments, summary
        );
    }

    /**
     * Searches unlinked candidates in connected repositories for the manual linking modal.
     */
    @Transactional(readOnly = true)
    public List<DevelopmentCandidateResponse> searchCandidates(
            UUID issueId,
            String artifactType,
            String query,
            UUID requestingUserId
    ) {
        UUID projectId = issueService.getIssueProjectId(issueId, requestingUserId);
        if (!projectService.isUserProjectMember(projectId, requestingUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied to project");
        }

        List<UUID> repoIds = getProjectConnectedRepoIds(projectId);
        if (repoIds.isEmpty()) {
            return List.of();
        }

        Map<UUID, String> repoNames = connectedRepositoryRepository.findAllById(repoIds).stream()
                .collect(Collectors.toMap(ConnectedRepository::getId, ConnectedRepository::getFullName));

        String q = query != null ? query.trim() : "";
        String type = artifactType != null ? artifactType.toUpperCase() : "COMMIT";

        return switch (type) {
            case "COMMIT" -> {
                Set<UUID> linkedCommitIds = issueCommitRepository.findAllByIssueId(issueId).stream()
                        .map(IssueDevelopmentCommit::getCommitId)
                        .collect(Collectors.toSet());

                yield commitRepository.findAllByRepositoryIdInOrderByCommittedAtDesc(repoIds, PageRequest.of(0, 50))
                        .stream()
                        .filter(c -> !linkedCommitIds.contains(c.getId()))
                        .filter(c -> q.isEmpty() || c.getCommitSha().toLowerCase().contains(q.toLowerCase()) || c.getMessage().toLowerCase().contains(q.toLowerCase()))
                        .map(c -> new DevelopmentCandidateResponse(
                                c.getId(), "COMMIT", c.getCommitSha().substring(0, Math.min(8, c.getCommitSha().length())),
                                c.getMessage(), c.getAuthorName(), c.getCommitUrl(), c.getCommittedAt(),
                                c.getRepositoryId(), repoNames.getOrDefault(c.getRepositoryId(), "Repository")
                        ))
                        .limit(20)
                        .toList();
            }
            case "PULL_REQUEST", "PR" -> {
                Set<UUID> linkedPrIds = issuePullRequestRepository.findAllByIssueId(issueId).stream()
                        .map(IssuePullRequest::getPullRequestId)
                        .collect(Collectors.toSet());

                yield pullRequestRepository.findAllByRepositoryIdInOrderByCreatedAtDesc(repoIds, PageRequest.of(0, 50))
                        .stream()
                        .filter(pr -> !linkedPrIds.contains(pr.getId()))
                        .filter(pr -> q.isEmpty() || String.valueOf(pr.getPrNumber()).contains(q) || pr.getTitle().toLowerCase().contains(q.toLowerCase()))
                        .map(pr -> new DevelopmentCandidateResponse(
                                pr.getId(), "PULL_REQUEST", "#" + pr.getPrNumber(),
                                pr.getTitle(), pr.getStatus() + " • " + pr.getSourceBranch(), pr.getPrUrl(), pr.getCreatedAt(),
                                pr.getRepositoryId(), repoNames.getOrDefault(pr.getRepositoryId(), "Repository")
                        ))
                        .limit(20)
                        .toList();
            }
            case "BRANCH" -> {
                Set<UUID> linkedBranchIds = issueBranchRepository.findAllByIssueId(issueId).stream()
                        .map(IssueDevelopmentBranch::getBranchId)
                        .collect(Collectors.toSet());

                yield branchRepository.findAllByRepositoryIdIn(repoIds)
                        .stream()
                        .filter(b -> !linkedBranchIds.contains(b.getId()))
                        .filter(b -> q.isEmpty() || b.getName().toLowerCase().contains(q.toLowerCase()))
                        .map(b -> new DevelopmentCandidateResponse(
                                b.getId(), "BRANCH", b.getName(),
                                b.getName(), b.getLastCommitSha() != null ? b.getLastCommitSha().substring(0, Math.min(8, b.getLastCommitSha().length())) : "Head",
                                "", b.getCreatedAt(),
                                b.getRepositoryId(), repoNames.getOrDefault(b.getRepositoryId(), "Repository")
                        ))
                        .limit(20)
                        .toList();
            }
            default -> List.of();
        };
    }

    // -------------------------------------------------------------------------
    // Private Helpers
    // -------------------------------------------------------------------------

    private void linkBranchToMatchingIssues(DevelopmentBranch branch, Set<ParsedIssueKey> keys) {
        if (keys.isEmpty()) return;
        List<UUID> projectIds = getRepoConnectedProjectIds(branch.getRepositoryId());

        for (UUID projectId : projectIds) {
            String projectKey = projectService.getProjectKey(projectId);
            if (projectKey == null) continue;

            for (ParsedIssueKey key : keys) {
                if (projectKey.equalsIgnoreCase(key.projectKey())) {
                    issueService.findIssueIdByProjectAndNumber(projectId, key.issueNumber())
                            .ifPresent(matchedIssueId -> {
                                if (!issueBranchRepository.existsByIssueIdAndBranchId(matchedIssueId, branch.getId())) {
                                    issueBranchRepository.save(new IssueDevelopmentBranch(matchedIssueId, branch.getId(), "AUTO_EXTRACTED", null));
                                    log.info("Auto-linked branch '{}' to issue '{}'", branch.getName(), key.formattedKey());
                                }
                            });
                }
            }
        }
    }

    private void linkCommitToMatchingIssues(DevelopmentCommit commit, Set<ParsedIssueKey> keys) {
        if (keys.isEmpty()) return;
        List<UUID> projectIds = getRepoConnectedProjectIds(commit.getRepositoryId());

        for (UUID projectId : projectIds) {
            String projectKey = projectService.getProjectKey(projectId);
            if (projectKey == null) continue;

            for (ParsedIssueKey key : keys) {
                if (projectKey.equalsIgnoreCase(key.projectKey())) {
                    issueService.findIssueIdByProjectAndNumber(projectId, key.issueNumber())
                            .ifPresent(matchedIssueId -> {
                                if (!issueCommitRepository.existsByIssueIdAndCommitId(matchedIssueId, commit.getId())) {
                                    issueCommitRepository.save(new IssueDevelopmentCommit(matchedIssueId, commit.getId(), "AUTO_EXTRACTED", null));
                                    log.info("Auto-linked commit '{}' to issue '{}'", commit.getCommitSha(), key.formattedKey());
                                }
                            });
                }
            }
        }
    }

    private void linkPullRequestToMatchingIssues(PullRequest pr, Set<ParsedIssueKey> keys) {
        if (keys.isEmpty()) return;
        List<UUID> projectIds = getRepoConnectedProjectIds(pr.getRepositoryId());

        for (UUID projectId : projectIds) {
            String projectKey = projectService.getProjectKey(projectId);
            if (projectKey == null) continue;

            for (ParsedIssueKey key : keys) {
                if (projectKey.equalsIgnoreCase(key.projectKey())) {
                    issueService.findIssueIdByProjectAndNumber(projectId, key.issueNumber())
                            .ifPresent(matchedIssueId -> {
                                if (!issuePullRequestRepository.existsByIssueIdAndPullRequestId(matchedIssueId, pr.getId())) {
                                    issuePullRequestRepository.save(new IssuePullRequest(matchedIssueId, pr.getId(), "AUTO_EXTRACTED", null));
                                    log.info("Auto-linked PR '#{}' to issue '{}'", pr.getPrNumber(), key.formattedKey());
                                }
                            });
                }
            }
        }
    }

    private void linkBuildToMatchingIssues(ConnectedRepository repo, Build build) {
        Set<UUID> issueIdsToLink = new LinkedHashSet<>();

        // 1. Link to any issues that already have this commit SHA
        if (build.getCommitSha() != null && !build.getCommitSha().isBlank()) {
            commitRepository.findByRepositoryIdAndCommitSha(repo.getId(), build.getCommitSha())
                    .ifPresent(c -> {
                        issueCommitRepository.findAllByCommitId(c.getId())
                                .forEach(link -> issueIdsToLink.add(link.getIssueId()));
                    });
        }

        // 2. Link to any issues extracted from branch name or pipeline name
        Set<ParsedIssueKey> keys = new LinkedHashSet<>();
        if (build.getBranchName() != null) {
            keys.addAll(IssueKeyParser.extractIssueKeys(build.getBranchName()));
        }
        if (build.getPipelineName() != null) {
            keys.addAll(IssueKeyParser.extractIssueKeys(build.getPipelineName()));
        }

        List<UUID> projectIds = getRepoConnectedProjectIds(repo.getId());
        for (UUID projectId : projectIds) {
            String projectKey = projectService.getProjectKey(projectId);
            if (projectKey == null) continue;
            for (ParsedIssueKey key : keys) {
                if (projectKey.equalsIgnoreCase(key.projectKey())) {
                    issueService.findIssueIdByProjectAndNumber(projectId, key.issueNumber())
                            .ifPresent(issueIdsToLink::add);
                }
            }
        }

        for (UUID issueId : issueIdsToLink) {
            if (!issueBuildRepository.existsByIssueIdAndBuildId(issueId, build.getId())) {
                issueBuildRepository.save(new IssueBuild(issueId, build.getId(), "AUTO_EXTRACTED"));
                log.info("Auto-linked build '{}' to issue '{}'", build.getExternalBuildId(), issueId);
            }
        }
    }

    private void linkDeploymentToMatchingIssues(ConnectedRepository repo, Deployment deployment) {
        Set<UUID> issueIdsToLink = new LinkedHashSet<>();

        if (deployment.getCommitSha() != null && !deployment.getCommitSha().isBlank()) {
            commitRepository.findByRepositoryIdAndCommitSha(repo.getId(), deployment.getCommitSha())
                    .ifPresent(c -> {
                        issueCommitRepository.findAllByCommitId(c.getId())
                                .forEach(link -> issueIdsToLink.add(link.getIssueId()));
                    });
        }

        for (UUID issueId : issueIdsToLink) {
            if (!issueDeploymentRepository.existsByIssueIdAndDeploymentId(issueId, deployment.getId())) {
                issueDeploymentRepository.save(new IssueDeployment(issueId, deployment.getId(), "AUTO_EXTRACTED"));
                log.info("Auto-linked deployment '{}' ({}) to issue '{}'", deployment.getExternalDeploymentId(), deployment.getEnvironment(), issueId);
            }
        }
    }

    private ConnectedRepository resolveRepository(JsonNode payload) {
        JsonNode repoNode = payload.path("repository");
        if (repoNode.isMissingNode() || repoNode.isNull()) {
            return null;
        }

        String externalId = repoNode.path("id").asText(null);
        String fullName = repoNode.path("full_name").asText(null);

        if (externalId != null && !externalId.isBlank()) {
            Optional<ConnectedRepository> opt = connectedRepositoryRepository.findFirstByExternalRepoId(externalId);
            if (opt.isPresent()) return opt.get();
        }

        if (fullName != null && !fullName.isBlank()) {
            return connectedRepositoryRepository.findFirstByFullName(fullName).orElse(null);
        }

        return null;
    }

    private List<UUID> getProjectConnectedRepoIds(UUID projectId) {
        Set<UUID> repoIds = new LinkedHashSet<>(
                projectConnectedRepositoryRepository.findAllByProjectId(projectId).stream()
                        .map(ProjectConnectedRepository::getRepositoryId)
                        .toList()
        );
        UUID workspaceId = projectService.getProjectWorkspaceId(projectId);
        integrationInstallationRepository.findAllByWorkspaceId(workspaceId).forEach(inst ->
                connectedRepositoryRepository.findAllByInstallationId(inst.getId())
                        .forEach(r -> repoIds.add(r.getId()))
        );
        return new ArrayList<>(repoIds);
    }

    private List<UUID> getRepoConnectedProjectIds(UUID repoId) {
        Set<UUID> projectIds = new LinkedHashSet<>(
                projectConnectedRepositoryRepository.findAllByRepositoryId(repoId).stream()
                        .map(ProjectConnectedRepository::getProjectId)
                        .toList()
        );
        connectedRepositoryRepository.findById(repoId)
                .flatMap(repo -> integrationInstallationRepository.findById(repo.getInstallationId()))
                .ifPresent(inst -> projectIds.addAll(projectService.listProjectIdsByWorkspace(inst.getWorkspaceId())));
        return new ArrayList<>(projectIds);
    }

    private DevelopmentBranch resolveBranch(ManualLinkRequest request, List<UUID> connectedRepoIds) {
        if (request.artifactId() != null) {
            return branchRepository.findById(request.artifactId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found"));
        }
        if (request.identifier() != null && !request.identifier().isBlank()) {
            return branchRepository.findAllByRepositoryIdIn(connectedRepoIds).stream()
                    .filter(b -> b.getName().equalsIgnoreCase(request.identifier().trim()))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Branch not found matching '" + request.identifier() + "'"));
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Must provide artifactId or branch name identifier");
    }

    private DevelopmentCommit resolveCommit(ManualLinkRequest request, List<UUID> connectedRepoIds) {
        if (request.artifactId() != null) {
            return commitRepository.findById(request.artifactId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Commit not found"));
        }
        if (request.identifier() != null && !request.identifier().isBlank()) {
            String sha = request.identifier().trim().toLowerCase();
            return commitRepository.findAllByRepositoryIdInOrderByCommittedAtDesc(connectedRepoIds, PageRequest.of(0, 100)).stream()
                    .filter(c -> c.getCommitSha().toLowerCase().startsWith(sha))
                    .findFirst()
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Commit not found matching SHA '" + request.identifier() + "'"));
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Must provide artifactId or commitSha identifier");
    }

    private PullRequest resolvePullRequest(ManualLinkRequest request, List<UUID> connectedRepoIds) {
        if (request.artifactId() != null) {
            return pullRequestRepository.findById(request.artifactId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pull request not found"));
        }
        if (request.identifier() != null && !request.identifier().isBlank()) {
            String idStr = request.identifier().trim().replace("#", "");
            try {
                int prNum = Integer.parseInt(idStr);
                return pullRequestRepository.findAllByRepositoryIdInOrderByCreatedAtDesc(connectedRepoIds, PageRequest.of(0, 100)).stream()
                        .filter(pr -> pr.getPrNumber() == prNum)
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pull request #" + prNum + " not found"));
            } catch (NumberFormatException ex) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid PR number: " + request.identifier());
            }
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Must provide artifactId or prNumber identifier");
    }

    private ConnectedRepository getCachedRepo(UUID repoId, Map<UUID, ConnectedRepository> cache) {
        if (repoId == null) return null;
        return cache.computeIfAbsent(repoId, id -> connectedRepositoryRepository.findById(id).orElse(null));
    }

    private Instant parseInstant(String text) {
        if (text == null || text.isBlank()) {
            return Instant.now();
        }
        try {
            return Instant.parse(text);
        } catch (Exception ex) {
            return Instant.now();
        }
    }
}
