package com.nextrack.invitation.api.controller;

import com.nextrack.invitation.api.dto.InvitationDtos.*;
import com.nextrack.invitation.application.service.InvitationService;
import com.nextrack.shared.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class InvitationController {

    private final InvitationService invitationService;

    public InvitationController(InvitationService invitationService) {
        this.invitationService = invitationService;
    }

    @PostMapping("/workspaces/{workspaceId}/invitations")
    public ResponseEntity<InvitationResponse> createInvitation(
            @PathVariable UUID workspaceId,
            @Valid @RequestBody CreateInvitationRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        InvitationResponse response = invitationService.createOrResendInvitation(
                workspaceId, request, principal.id()
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/workspaces/{workspaceId}/invitations")
    public ResponseEntity<List<InvitationResponse>> listPendingInvitations(
            @PathVariable UUID workspaceId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.listPendingInvitations(workspaceId, principal.id()));
    }

    @PostMapping("/workspaces/{workspaceId}/invitations/{invitationId}/resend")
    public ResponseEntity<InvitationResponse> resendInvitation(
            @PathVariable UUID workspaceId,
            @PathVariable UUID invitationId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.resendInvitation(workspaceId, invitationId, principal.id()));
    }

    @DeleteMapping("/workspaces/{workspaceId}/invitations/{invitationId}")
    public ResponseEntity<Void> revokeInvitation(
            @PathVariable UUID workspaceId,
            @PathVariable UUID invitationId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        invitationService.revokeInvitation(workspaceId, invitationId, principal.id());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/invitations/preview")
    public ResponseEntity<InvitationPreviewResponse> previewInvitation(@RequestParam String token) {
        return ResponseEntity.ok(invitationService.previewInvitation(token));
    }

    @PostMapping("/invitations/accept")
    public ResponseEntity<InvitationResponse> acceptInvitation(
            @Valid @RequestBody AcceptInvitationRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.acceptInvitation(
                request.token(), principal.id(), principal.email()
        ));
    }
}
