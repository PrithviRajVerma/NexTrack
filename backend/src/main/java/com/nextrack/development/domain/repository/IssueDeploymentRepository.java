package com.nextrack.development.domain.repository;

import com.nextrack.development.domain.entity.IssueDeployment;
import com.nextrack.development.domain.entity.IssueDeploymentId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface IssueDeploymentRepository extends JpaRepository<IssueDeployment, IssueDeploymentId> {
    List<IssueDeployment> findAllByIssueId(UUID issueId);
    List<IssueDeployment> findAllByIssueIdIn(Collection<UUID> issueIds);
    boolean existsByIssueIdAndDeploymentId(UUID issueId, UUID deploymentId);
    void deleteByIssueIdAndDeploymentId(UUID issueId, UUID deploymentId);
}
