package com.nextrack.development.domain.entity;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

public class IssueBuildId implements Serializable {

    private UUID issueId;
    private UUID buildId;

    public IssueBuildId() {}

    public IssueBuildId(UUID issueId, UUID buildId) {
        this.issueId = issueId;
        this.buildId = buildId;
    }

    public UUID getIssueId() { return issueId; }
    public UUID getBuildId() { return buildId; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof IssueBuildId that)) return false;
        return Objects.equals(issueId, that.issueId) && Objects.equals(buildId, that.buildId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(issueId, buildId);
    }
}
