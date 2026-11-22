package com.nextrack.development.domain.repository;

import com.nextrack.development.domain.entity.Build;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface BuildRepository extends JpaRepository<Build, UUID> {

    Optional<Build> findByRepositoryIdAndExternalBuildId(UUID repositoryId, String externalBuildId);

    List<Build> findAllByRepositoryIdInOrderByCreatedAtDesc(List<UUID> repositoryIds, Pageable pageable);

    long countByRepositoryIdInAndStatus(List<UUID> repositoryIds, String status);
}
