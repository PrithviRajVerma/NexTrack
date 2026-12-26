package com.nextrack.shared.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

/**
 * Sends transactional emails via the Brevo HTTP API (https://api.brevo.com/v3/smtp/email).
 * Falls back to structured logging when BREVO_API_KEY is not configured (e.g. local dev/tests).
 */
@Service
public class BrevoEmailService {

    private static final Logger log = LoggerFactory.getLogger(BrevoEmailService.class);
    private static final String BREVO_EMAILS_URL = "https://api.brevo.com/v3/smtp/email";

    private final RestClient restClient;
    private final String apiKey;
    private final String fromEmail;
    private final String fromName;

    public BrevoEmailService(
            @Value("${nextrack.mail.brevo-api-key:}") String apiKey,
            @Value("${nextrack.mail.from-email:}") String fromEmail,
            @Value("${nextrack.mail.from-name:NexTrack}") String fromName
    ) {
        this.restClient = RestClient.builder().build();
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.fromEmail = fromEmail != null ? fromEmail.trim() : "";
        this.fromName = (fromName != null && !fromName.isBlank()) ? fromName.trim() : "NexTrack";
    }

    public boolean isConfigured() {
        return !apiKey.isBlank() && !fromEmail.isBlank();
    }

    public boolean sendInvitationEmail(
            String toEmail,
            String inviterName,
            String workspaceName,
            String projectName,
            String roleLabel,
            String acceptUrl
    ) {
        String targetScope = projectName != null && !projectName.isBlank()
                ? projectName + " (" + workspaceName + ")"
                : workspaceName;

        String subject = inviterName + " invited you to join " + targetScope + " on NexTrack";
        String html = buildInvitationHtml(inviterName, targetScope, roleLabel, acceptUrl);

        if (!isConfigured()) {
            log.info("[Brevo Mock] BREVO_API_KEY or BREVO_FROM_EMAIL not set. Invite for {} to {} -> {}", toEmail, targetScope, acceptUrl);
            return false;
        }

        try {
            restClient.post()
                    .uri(BREVO_EMAILS_URL)
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of(
                            "sender", Map.of("name", fromName, "email", fromEmail),
                            "to", List.of(Map.of("email", toEmail)),
                            "subject", subject,
                            "htmlContent", html
                    ))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Sent invitation email via Brevo to {} for {}", toEmail, targetScope);
            return true;
        } catch (Exception ex) {
            log.error("Failed to send invitation email via Brevo to {}: {}", toEmail, ex.getMessage());
            return false;
        }
    }

    private String buildInvitationHtml(String inviterName, String targetScope, String roleLabel, String acceptUrl) {
        String safeInviter = escapeHtml(inviterName);
        String safeScope = escapeHtml(targetScope);
        String safeRole = escapeHtml(roleLabel);
        String safeUrl = escapeHtml(acceptUrl);

        return """
                <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;background:#0C0F15;color:#E7EAF0;border-radius:12px;border:1px solid #222935;">
                  <div style="display:flex;align-items:center;gap:10px;margin-bottom:24px;">
                    <span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:7px;background:#5457CD;color:#FFFFFF;font-weight:700;font-size:12px;">NT</span>
                    <span style="font-weight:700;font-size:16px;color:#FFFFFF;margin-left:8px;">NexTrack</span>
                  </div>
                  <h2 style="margin:0 0 12px;font-size:20px;color:#FFFFFF;">You're invited to collaborate</h2>
                  <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#B7BFCD;">
                    <strong style="color:#FFFFFF;">%s</strong> invited you to join <strong style="color:#FFFFFF;">%s</strong> as <strong style="color:#C8CBFF;">%s</strong>.
                  </p>
                  <a href="%s" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#5457CD;color:#FFFFFF;font-weight:600;font-size:14px;text-decoration:none;">
                    Accept Invitation
                  </a>
                  <p style="margin:24px 0 0;font-size:12px;color:#99A3B5;">
                    This invitation expires in 7 days. If the button doesn't work, copy this link:<br/>
                    <span style="color:#A9ADFF;word-break:break-all;">%s</span>
                  </p>
                </div>
                """.formatted(safeInviter, safeScope, safeRole, safeUrl, safeUrl);
    }

    private String escapeHtml(String value) {
        if (value == null) return "";
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
