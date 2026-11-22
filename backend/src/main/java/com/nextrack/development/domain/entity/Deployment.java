package com.nextrack.development.domain.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "deployments", uniqueConstraints = {
        @UniqueConstraint(name = "uq_deploy_repo_ext", columnNames = {"repository_id", "external_deployment_id"})
})
public class Deployment {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "repository_id", nullable = false)
    private UUID repositoryId;

    @Column(name = "external_deployment_id", nullable = false, length = 128)
    private String externalDeploymentId;

    @Column(nullable = false, length = 64)
    private String environment; // DEVELOPMENT, STAGING, PRODUCTION

    @Column(name = "commit_sha", nullable = false, length = 64)
    private String commitSha;

    @Column(nullable = false, length = 32)
    private String status; // QUEUED, IN_PROGRESS, SUCCESS, FAILED, CANCELLED

    @Column(name = "deployment_url", length = 512)
    private String deploymentUrl;

    @Column(name = "deployed_by")
    private String deployedBy;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    protected Deployment() {}

    public Deployment(
            UUID repositoryId,
            String externalDeploymentId,
            String environment,
            String commitSha,
            String status,
            String deploymentUrl,
            String deployedBy,
            Instant startedAt,
            Instant completedAt
    ) {
        this.repositoryId = repositoryId;
        this.externalDeploymentId = externalDeploymentId;
        this.environment = environment != null ? environment.toUpperCase() : "DEVELOPMENT";
        this.commitSha = commitSha;
        this.status = status;
        this.deploymentUrl = deploymentUrl;
        this.deployedBy = deployedBy;
        this.startedAt = startedAt;
        this.completedAt = completedAt;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public void updateStatus(
            String status,
            String deploymentUrl,
            Instant completedAt
    ) {
        this.status = status;
        if (deploymentUrl != null && !deploymentUrl.isBlank()) {
            this.deploymentUrl = deploymentUrl;
        }
        if (completedAt != null) {
            this.completedAt = completedAt;
        }
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getRepositoryId() { return repositoryId; }
    public String getExternalDeploymentId() { return externalDeploymentId; }
    public String getEnvironment() { return environment; }
    public String getCommitSha() { return commitSha; }
    public String getStatus() { return status; }
    public String getDeploymentUrl() { return deploymentUrl; }
    public String getDeployedBy() { return deployedBy; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
