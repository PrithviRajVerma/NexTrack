package com.nextrack.shared.security;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

public interface UserDirectoryPort {

    Map<UUID, UserSummary> getUserSummaries(Collection<UUID> userIds);

    Optional<UserSummary> findByEmail(String email);

    record UserSummary(UUID id, String displayName, String email) {}
}
