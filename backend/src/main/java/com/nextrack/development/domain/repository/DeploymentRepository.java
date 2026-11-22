package com.nextrack.development.domain.repository;

import com.nextrack.development.domain.entity.Deployment;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DeploymentRepository extends JpaRepository<Deployment, UUID> {

    Optional<Deployment> findByRepositoryIdAndExternalDeploymentId(UUID repositoryId, String externalDeploymentId);

    List<Deployment> findAllByRepositoryIdInOrderByCreatedAtDesc(List<UUID> repositoryIds, Pageable pageable);

    long countByRepositoryIdInAndStatus(List<UUID> repositoryIds, String status);
}
