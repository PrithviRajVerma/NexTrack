package com.nextrack.workspace.api.dto.request;

import com.nextrack.workspace.domain.entity.WorkspaceRole;
import jakarta.validation.constraints.NotNull;

public record UpdateWorkspaceMemberRoleRequest(@NotNull WorkspaceRole role) {}
