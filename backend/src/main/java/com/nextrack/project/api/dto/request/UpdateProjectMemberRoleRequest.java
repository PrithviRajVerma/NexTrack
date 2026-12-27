package com.nextrack.project.api.dto.request;

import com.nextrack.project.domain.entity.ProjectRole;
import jakarta.validation.constraints.NotNull;

public record UpdateProjectMemberRoleRequest(@NotNull ProjectRole role) {}
