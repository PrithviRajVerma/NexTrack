package com.nextrack.development.domain.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "builds", uniqueConstraints = {
        @UniqueConstraint(name = "uq_build_repo_ext", columnNames = {"repository_id", "external_build_id"})
})
public class Build {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "repository_id", nullable = false)
    private UUID repositoryId;

    @Column(name = "external_build_id", nullable = false, length = 128)
    private String externalBuildId;

    @Column(name = "build_number", nullable = false)
    private Long buildNumber;

    @Column(name = "pipeline_name", nullable = false)
    private String pipelineName;

    @Column(name = "commit_sha", nullable = false, length = 64)
    private String commitSha;

    @Column(name = "branch_name")
    private String branchName;

    @Column(nullable = false, length = 32)
    private String status; // QUEUED, IN_PROGRESS, SUCCESS, FAILED, CANCELLED

    @Column(name = "build_url", length = 512)
    private String buildUrl;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "duration_seconds")
    private Integer durationSeconds;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    protected Build() {}

    public Build(
            UUID repositoryId,
            String externalBuildId,
            Long buildNumber,
            String pipelineName,
            String commitSha,
            String branchName,
            String status,
            String buildUrl,
            Instant startedAt,
            Instant completedAt,
            Integer durationSeconds
    ) {
        this.repositoryId = repositoryId;
        this.externalBuildId = externalBuildId;
        this.buildNumber = buildNumber;
        this.pipelineName = pipelineName;
        this.commitSha = commitSha;
        this.branchName = branchName;
        this.status = status;
        this.buildUrl = buildUrl;
        this.startedAt = startedAt;
        this.completedAt = completedAt;
        this.durationSeconds = durationSeconds;
        this.createdAt = Instant.now();
        this.updatedAt = Instant.now();
    }

    public void updateStatus(
            String status,
            String buildUrl,
            Instant startedAt,
            Instant completedAt,
            Integer durationSeconds
    ) {
        this.status = status;
        if (buildUrl != null && !buildUrl.isBlank()) {
            this.buildUrl = buildUrl;
        }
        if (startedAt != null) {
            this.startedAt = startedAt;
        }
        if (completedAt != null) {
            this.completedAt = completedAt;
        }
        if (durationSeconds != null) {
            this.durationSeconds = durationSeconds;
        }
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getRepositoryId() { return repositoryId; }
    public String getExternalBuildId() { return externalBuildId; }
    public Long getBuildNumber() { return buildNumber; }
    public String getPipelineName() { return pipelineName; }
    public String getCommitSha() { return commitSha; }
    public String getBranchName() { return branchName; }
    public String getStatus() { return status; }
    public String getBuildUrl() { return buildUrl; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public Integer getDurationSeconds() { return durationSeconds; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
