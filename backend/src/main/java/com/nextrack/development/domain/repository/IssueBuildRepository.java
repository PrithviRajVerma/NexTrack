package com.nextrack.development.domain.repository;

import com.nextrack.development.domain.entity.IssueBuild;
import com.nextrack.development.domain.entity.IssueBuildId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface IssueBuildRepository extends JpaRepository<IssueBuild, IssueBuildId> {
    List<IssueBuild> findAllByIssueId(UUID issueId);
    List<IssueBuild> findAllByIssueIdIn(Collection<UUID> issueIds);
    boolean existsByIssueIdAndBuildId(UUID issueId, UUID buildId);
    void deleteByIssueIdAndBuildId(UUID issueId, UUID buildId);
}
