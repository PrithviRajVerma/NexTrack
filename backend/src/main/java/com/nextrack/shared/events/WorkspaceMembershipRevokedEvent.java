package com.nextrack.shared.events;

import java.util.UUID;

public record WorkspaceMembershipRevokedEvent(UUID workspaceId, UUID userId) {}
