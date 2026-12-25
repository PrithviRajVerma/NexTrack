package com.nextrack.shared.security;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface UserDirectoryPort {

    Map<UUID, UserSummary> getUserSummaries(Collection<UUID> userIds);

    record UserSummary(UUID id, String displayName, String email) {}
}
