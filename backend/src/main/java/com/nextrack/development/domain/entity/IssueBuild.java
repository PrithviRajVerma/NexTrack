package com.nextrack.development.domain.entity;

import jakarta.persistence.*;
import org.springframework.data.domain.Persistable;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "issue_builds")
@IdClass(IssueBuildId.class)
public class IssueBuild implements Persistable<IssueBuildId> {

    @Id
    @Column(name = "issue_id", nullable = false)
    private UUID issueId;

    @Id
    @Column(name = "build_id", nullable = false)
    private UUID buildId;

    @Column(name = "link_type", nullable = false, length = 32)
    private String linkType = "AUTO_EXTRACTED";

    @Column(name = "linked_at", nullable = false)
    private Instant linkedAt = Instant.now();

    @Transient
    private boolean isNew = true;

    protected IssueBuild() {
        this.isNew = false;
    }

    public IssueBuild(UUID issueId, UUID buildId, String linkType) {
        this.issueId = issueId;
        this.buildId = buildId;
        this.linkType = linkType != null ? linkType : "AUTO_EXTRACTED";
        this.linkedAt = Instant.now();
        this.isNew = true;
    }

    @Override
    public IssueBuildId getId() {
        return new IssueBuildId(issueId, buildId);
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
    public UUID getBuildId() { return buildId; }
    public String getLinkType() { return linkType; }
    public Instant getLinkedAt() { return linkedAt; }
}
