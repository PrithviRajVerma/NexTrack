package com.nextrack.project.api.controller;

import com.nextrack.project.api.dto.request.AddProjectMemberRequest;
import com.nextrack.project.api.dto.request.CreateProjectRequest;
import com.nextrack.project.api.dto.request.UpdateProjectMemberRoleRequest;
import com.nextrack.project.api.dto.request.UpdateProjectRequest;
import com.nextrack.project.api.dto.response.ProjectMemberResponse;
import com.nextrack.project.api.dto.response.ProjectResponse;
import com.nextrack.project.api.mapper.ProjectMapper;
import com.nextrack.project.application.service.ProjectService;
import com.nextrack.project.domain.entity.Project;
import com.nextrack.project.domain.entity.ProjectMembership;
import com.nextrack.shared.security.UserDirectoryPort;
import com.nextrack.shared.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class ProjectController {

    private final ProjectService projectService;
    private final UserDirectoryPort userDirectoryPort;

    public ProjectController(ProjectService projectService, UserDirectoryPort userDirectoryPort) {
        this.projectService = projectService;
        this.userDirectoryPort = userDirectoryPort;
    }

    @PostMapping("/workspaces/{workspaceId}/projects")
    public ResponseEntity<ProjectResponse> createProject(
            @PathVariable UUID workspaceId,
            @Valid @RequestBody CreateProjectRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Project project = projectService.createProject(
                workspaceId,
                request.name(),
                request.projectKey(),
                request.description(),
                principal.id()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(ProjectMapper.toResponse(project));
    }

    @GetMapping("/workspaces/{workspaceId}/projects")
    public ResponseEntity<List<ProjectResponse>> listProjectsInWorkspace(
            @PathVariable UUID workspaceId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        List<ProjectResponse> projects = projectService.listProjectsInWorkspace(workspaceId, principal.id()).stream()
                .map(ProjectMapper::toResponse)
                .toList();
        return ResponseEntity.ok(projects);
    }

    @GetMapping("/projects/{id}")
    public ResponseEntity<ProjectResponse> getProject(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Project project = projectService.getProject(id, principal.id());
        return ResponseEntity.ok(ProjectMapper.toResponse(project));
    }

    @PatchMapping("/projects/{id}")
    public ResponseEntity<ProjectResponse> updateProject(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateProjectRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Project project = projectService.updateProject(
                id,
                request.name(),
                request.projectKey(),
                request.description(),
                principal.id()
        );
        return ResponseEntity.ok(ProjectMapper.toResponse(project));
    }

    @GetMapping("/projects/{id}/members")
    public ResponseEntity<List<ProjectMemberResponse>> listMembers(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        List<ProjectMembership> memberships = projectService.listMembers(id, principal.id());
        Map<UUID, UserDirectoryPort.UserSummary> users = userDirectoryPort.getUserSummaries(
                memberships.stream().map(ProjectMembership::getUserId).toList()
        );
        List<ProjectMemberResponse> members = memberships.stream()
                .map(m -> {
                    UserDirectoryPort.UserSummary u = users.get(m.getUserId());
                    return ProjectMapper.toMemberResponse(
                            m,
                            u != null ? u.displayName() : null,
                            u != null ? u.email() : null
                    );
                })
                .toList();
        return ResponseEntity.ok(members);
    }

    @PostMapping("/projects/{id}/members")
    public ResponseEntity<ProjectMemberResponse> addMember(
            @PathVariable UUID id,
            @RequestBody AddProjectMemberRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        ProjectMembership membership = projectService.addProjectMember(
                id,
                request.userId(),
                request.role(),
                principal.id()
        );
        UserDirectoryPort.UserSummary u = userDirectoryPort.getUserSummaries(List.of(membership.getUserId()))
                .get(membership.getUserId());
        return ResponseEntity.status(HttpStatus.CREATED).body(ProjectMapper.toMemberResponse(
                membership,
                u != null ? u.displayName() : null,
                u != null ? u.email() : null
        ));
    }

    @PostMapping("/projects/{id}/archive")
    public ResponseEntity<ProjectResponse> archiveProject(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Project project = projectService.archiveProject(id, principal.id());
        return ResponseEntity.ok(ProjectMapper.toResponse(project));
    }

    @PatchMapping("/projects/{id}/members/{userId}")
    public ResponseEntity<ProjectMemberResponse> updateMemberRole(
            @PathVariable UUID id,
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateProjectMemberRoleRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        ProjectMembership membership = projectService.updateProjectMemberRole(
                id,
                userId,
                request.role(),
                principal.id()
        );
        UserDirectoryPort.UserSummary u = userDirectoryPort.getUserSummaries(List.of(membership.getUserId()))
                .get(membership.getUserId());
        return ResponseEntity.ok(ProjectMapper.toMemberResponse(
                membership,
                u != null ? u.displayName() : null,
                u != null ? u.email() : null
        ));
    }

    @DeleteMapping("/projects/{id}/members/{userId}")
    public ResponseEntity<Void> removeMember(
            @PathVariable UUID id,
            @PathVariable UUID userId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        projectService.removeProjectMember(id, userId, principal.id());
        return ResponseEntity.noContent().build();
    }
}
