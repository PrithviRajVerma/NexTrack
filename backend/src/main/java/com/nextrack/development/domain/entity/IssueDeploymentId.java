package com.nextrack.development.domain.entity;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

public class IssueDeploymentId implements Serializable {

    private UUID issueId;
    private UUID deploymentId;

    public IssueDeploymentId() {}

    public IssueDeploymentId(UUID issueId, UUID deploymentId) {
        this.issueId = issueId;
        this.deploymentId = deploymentId;
    }

    public UUID getIssueId() { return issueId; }
    public UUID getDeploymentId() { return deploymentId; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof IssueDeploymentId that)) return false;
        return Objects.equals(issueId, that.issueId) && Objects.equals(deploymentId, that.deploymentId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(issueId, deploymentId);
    }
}
