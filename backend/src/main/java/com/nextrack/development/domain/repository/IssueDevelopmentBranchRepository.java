package com.nextrack.development.domain.repository;

import com.nextrack.development.domain.entity.IssueDevelopmentBranch;
import com.nextrack.development.domain.entity.IssueDevelopmentBranchId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface IssueDevelopmentBranchRepository extends JpaRepository<IssueDevelopmentBranch, IssueDevelopmentBranchId> {
    List<IssueDevelopmentBranch> findAllByIssueId(UUID issueId);
    List<IssueDevelopmentBranch> findAllByIssueIdIn(Collection<UUID> issueIds);
    List<IssueDevelopmentBranch> findAllByBranchId(UUID branchId);
    boolean existsByIssueIdAndBranchId(UUID issueId, UUID branchId);
    void deleteByIssueIdAndBranchId(UUID issueId, UUID branchId);
}
