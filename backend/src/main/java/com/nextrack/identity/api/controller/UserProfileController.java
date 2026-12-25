package com.nextrack.identity.api.controller;

import com.nextrack.identity.api.dto.response.UserDto;
import com.nextrack.identity.api.mapper.UserMapper;
import com.nextrack.identity.application.service.AuthService;
import com.nextrack.identity.domain.entity.User;
import com.nextrack.shared.security.UserPrincipal;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/v1/users")
public class UserProfileController {

    private final AuthService authService;

    public UserProfileController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UserDto> uploadAvatar(
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        User updated = authService.updateAvatar(principal.id(), file);
        return ResponseEntity.ok(UserMapper.toDto(updated));
    }

    @GetMapping("/avatars/{key}")
    public ResponseEntity<Resource> getAvatar(@PathVariable String key) {
        InputStream stream = authService.loadAvatar(key);
        MediaType mediaType = key.endsWith(".png")
                ? MediaType.IMAGE_PNG
                : (key.endsWith(".gif") ? MediaType.IMAGE_GIF : MediaType.IMAGE_JPEG);

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic())
                .header("X-Content-Type-Options", "nosniff")
                .body(new InputStreamResource(stream));
    }
}
