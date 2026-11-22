package com.nextrack.development.domain.entity;

import jakarta.persistence.*;
import org.springframework.data.domain.Persistable;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "issue_deployments")
@IdClass(IssueDeploymentId.class)
public class IssueDeployment implements Persistable<IssueDeploymentId> {

    @Id
    @Column(name = "issue_id", nullable = false)
    private UUID issueId;

    @Id
    @Column(name = "deployment_id", nullable = false)
    private UUID deploymentId;

    @Column(name = "link_type", nullable = false, length = 32)
    private String linkType = "AUTO_EXTRACTED";

    @Column(name = "linked_at", nullable = false)
    private Instant linkedAt = Instant.now();

    @Transient
    private boolean isNew = true;

    protected IssueDeployment() {
        this.isNew = false;
    }

    public IssueDeployment(UUID issueId, UUID deploymentId, String linkType) {
        this.issueId = issueId;
        this.deploymentId = deploymentId;
        this.linkType = linkType != null ? linkType : "AUTO_EXTRACTED";
        this.linkedAt = Instant.now();
        this.isNew = true;
    }

    @Override
    public IssueDeploymentId getId() {
        return new IssueDeploymentId(issueId, deploymentId);
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    @PostPersist
    @PostLoad
    void markNotNew() {
        this.isNew = false;
    }

    public UUID getIssueId() { return issueId; }
    public UUID getDeploymentId() { return deploymentId; }
    public String getLinkType() { return linkType; }
    public Instant getLinkedAt() { return linkedAt; }
}
