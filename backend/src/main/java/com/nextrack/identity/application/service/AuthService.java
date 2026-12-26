package com.nextrack.identity.application.service;

import com.nextrack.attachment.application.port.StorageAdapter;
import com.nextrack.attachment.application.service.FileMagicByteValidator;
import com.nextrack.identity.domain.entity.User;
import com.nextrack.identity.domain.entity.UserStatus;
import com.nextrack.identity.domain.repository.UserRepository;
import com.nextrack.shared.exception.DisallowedFileTypeException;
import com.nextrack.shared.exception.StorageOperationException;
import com.nextrack.shared.security.UserDirectoryPort;
import org.springframework.modulith.NamedInterface;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@NamedInterface
@Service
public class AuthService implements UserDirectoryPort {

    private static final long MAX_AVATAR_BYTES = 5 * 1024 * 1024L; // 5 MB
    private static final String AVATAR_URL_PREFIX = "/api/v1/users/avatars/";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final RefreshTokenService refreshTokenService;
    private final StorageAdapter storageAdapter;
    private final FileMagicByteValidator magicByteValidator;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            RefreshTokenService refreshTokenService,
            StorageAdapter storageAdapter,
            FileMagicByteValidator magicByteValidator
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.refreshTokenService = refreshTokenService;
        this.storageAdapter = storageAdapter;
        this.magicByteValidator = magicByteValidator;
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

    @Override
    @Transactional(readOnly = true)
    public Optional<UserSummary> findByEmail(String email) {
        if (email == null || email.isBlank()) {
            return Optional.empty();
        }
        return userRepository.findByEmailIgnoreCase(email.trim())
                .map(u -> new UserSummary(u.getId(), u.getDisplayName(), u.getEmail()));
    }

    @Transactional
    public User updateAvatar(UUID userId, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("Avatar file cannot be empty");
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            throw new MaxUploadSizeExceededException(MAX_AVATAR_BYTES);
        }

        byte[] headerBytes;
        try (InputStream in = file.getInputStream()) {
            headerBytes = in.readNBytes(4096);
        } catch (IOException e) {
            throw new StorageOperationException("Failed to read uploaded avatar", e);
        }

        FileMagicByteValidator.ValidationResult validation = magicByteValidator.validate(
                file.getOriginalFilename(),
                headerBytes,
                file.getSize()
        );
        if (!validation.detectedMimeType().startsWith("image/")) {
            throw new DisallowedFileTypeException("Avatar must be a PNG, JPEG, or GIF image");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        String ext = switch (validation.detectedMimeType()) {
            case "image/png" -> ".png";
            case "image/gif" -> ".gif";
            default -> ".jpg";
        };
        String key = UUID.randomUUID() + ext;
        String storageKey = "avatars/" + key;

        try (InputStream in = file.getInputStream()) {
            storageAdapter.store(storageKey, in, file.getSize());
        } catch (IOException e) {
            storageAdapter.delete(storageKey);
            throw new StorageOperationException("Failed to store avatar", e);
        }

        String previousAvatarUrl = user.getAvatarUrl();
        user.updateAvatarUrl(AVATAR_URL_PREFIX + key);
        User saved = userRepository.save(user);

        if (previousAvatarUrl != null && previousAvatarUrl.startsWith(AVATAR_URL_PREFIX)) {
            String oldKey = previousAvatarUrl.substring(AVATAR_URL_PREFIX.length());
            try {
                storageAdapter.delete("avatars/" + oldKey);
            } catch (Exception ignored) {
                // Best-effort cleanup of previous avatar
            }
        }

        return saved;
    }

    public InputStream loadAvatar(String key) {
        if (key == null || !key.matches("^[0-9a-fA-F-]+\\.(png|jpg|gif)$")) {
            throw new IllegalArgumentException("Invalid avatar key");
        }
        return storageAdapter.load("avatars/" + key);
    }

    public record AuthResult(String accessToken, String refreshToken, User user) {}
}
