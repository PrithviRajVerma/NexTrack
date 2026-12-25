package com.nextrack.identity.application.service;

import com.nextrack.identity.domain.entity.User;
import com.nextrack.identity.domain.entity.UserStatus;
import com.nextrack.identity.domain.repository.UserRepository;
import com.nextrack.shared.security.UserDirectoryPort;
import org.springframework.modulith.NamedInterface;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@NamedInterface
@Service
public class AuthService implements UserDirectoryPort {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final RefreshTokenService refreshTokenService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            RefreshTokenService refreshTokenService
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.refreshTokenService = refreshTokenService;
    }

    @Transactional
    public AuthResult register(String email, String displayName, String rawPassword) {
        String normalizedEmail = email.toLowerCase().trim();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new IllegalArgumentException("User with this email already exists");
        }

        String passwordHash = passwordEncoder.encode(rawPassword);
        User user = new User(normalizedEmail, displayName, passwordHash);
        user = userRepository.save(user);

        String accessToken = jwtTokenService.generateAccessToken(user.getId(), user.getEmail(), user.getDisplayName());
        RefreshTokenService.RotationResult refresh = refreshTokenService.createRefreshToken(user.getId());

        return new AuthResult(accessToken, refresh.rawToken(), user);
    }

    @Transactional
    public AuthResult login(String email, String rawPassword) {
        String normalizedEmail = email.toLowerCase().trim();
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Account is disabled or pending verification");
        }

        if (!passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throw new IllegalArgumentException("Invalid email or password");
        }

        String accessToken = jwtTokenService.generateAccessToken(user.getId(), user.getEmail(), user.getDisplayName());
        RefreshTokenService.RotationResult refresh = refreshTokenService.createRefreshToken(user.getId());

        return new AuthResult(accessToken, refresh.rawToken(), user);
    }

    @Transactional(noRollbackFor = SecurityException.class)
    public AuthResult refresh(String rawRefreshToken) {
        RefreshTokenService.RotationResult rotation = refreshTokenService.rotateRefreshToken(rawRefreshToken);
        User user = userRepository.findById(rotation.userId())
                .orElseThrow(() -> new IllegalStateException("Associated user no longer exists"));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new IllegalStateException("Account is disabled");
        }

        String newAccessToken = jwtTokenService.generateAccessToken(user.getId(), user.getEmail(), user.getDisplayName());
        return new AuthResult(newAccessToken, rotation.rawToken(), user);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            refreshTokenService.revokeToken(rawRefreshToken);
        }
    }

    @Transactional(readOnly = true)
    public String getUserDisplayName(UUID userId) {
        if (userId == null) return "User";
        return userRepository.findById(userId).map(User::getDisplayName).orElse("User");
    }

    @Override
    @Transactional(readOnly = true)
    public Map<UUID, UserSummary> getUserSummaries(Collection<UUID> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(
                        User::getId,
                        u -> new UserSummary(u.getId(), u.getDisplayName(), u.getEmail())
                ));
    }

    public record AuthResult(String accessToken, String refreshToken, User user) {}
}
