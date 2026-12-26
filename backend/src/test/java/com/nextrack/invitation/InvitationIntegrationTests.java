package com.nextrack.invitation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nextrack.identity.api.dto.request.RegisterRequest;
import com.nextrack.identity.api.dto.response.AuthResponse;
import com.nextrack.invitation.api.dto.InvitationDtos.AcceptInvitationRequest;
import com.nextrack.invitation.api.dto.InvitationDtos.CreateInvitationRequest;
import com.nextrack.project.api.dto.request.CreateProjectRequest;
import com.nextrack.project.api.dto.response.ProjectResponse;
import com.nextrack.workspace.api.dto.request.CreateWorkspaceRequest;
import com.nextrack.workspace.api.dto.response.WorkspaceResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ActiveProfiles("test")
class InvitationIntegrationTests {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    @DisplayName("Jira-style email invitation: invite new user, preview, register, accept, and join workspace + project")
    void shouldInvitePreviewAndAcceptForNewUser() throws Exception {
        AuthResponse admin = register("admin.invite@example.com", "Admin User");
        WorkspaceResponse ws = createWorkspace(admin.accessToken(), "Invite Corp", "invite-corp");
        ProjectResponse prj = createProject(admin.accessToken(), ws.id(), "Core App", "CORE");

        CreateInvitationRequest req = new CreateInvitationRequest(
                "new.dev@example.com",
                "MEMBER",
                prj.id(),
                "CONTRIBUTOR"
        );

        MvcResult createRes = mockMvc.perform(post("/api/v1/workspaces/{id}/invitations", ws.id())
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.email").value("new.dev@example.com"))
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        String inviteUrl = createdJson.get("inviteUrl").asText();
        String token = inviteUrl.substring(inviteUrl.indexOf("token=") + 6);

        // Public preview endpoint
        mockMvc.perform(get("/api/v1/invitations/preview").param("token", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workspaceName").value("Invite Corp"))
                .andExpect(jsonPath("$.projectName").value("Core App"))
                .andExpect(jsonPath("$.email").value("new.dev@example.com"))
                .andExpect(jsonPath("$.userExists").value(false));

        // New user registers and accepts invitation
        AuthResponse newUser = register("new.dev@example.com", "New Dev");
        mockMvc.perform(post("/api/v1/invitations/accept")
                        .header("Authorization", "Bearer " + newUser.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new AcceptInvitationRequest(token))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"));

        // Verify user is now a member of the project
        mockMvc.perform(get("/api/v1/projects/{id}/members", prj.id())
                        .header("Authorization", "Bearer " + newUser.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.userEmail == 'new.dev@example.com')]").exists());
    }

    @Test
    @DisplayName("Should resend and revoke pending invitations")
    void shouldResendAndRevokeInvitation() throws Exception {
        AuthResponse admin = register("admin.revoke@example.com", "Admin Revoke");
        WorkspaceResponse ws = createWorkspace(admin.accessToken(), "Revoke Corp", "revoke-corp");

        CreateInvitationRequest req = new CreateInvitationRequest(
                "pending.user@example.com", "MEMBER", null, null
        );
        MvcResult createRes = mockMvc.perform(post("/api/v1/workspaces/{id}/invitations", ws.id())
                        .header("Authorization", "Bearer " + admin.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();

        UUID inviteId = UUID.fromString(objectMapper.readTree(createRes.getResponse().getContentAsString()).get("id").asText());

        // Resend generates a fresh token
        MvcResult resendRes = mockMvc.perform(post("/api/v1/workspaces/{id}/invitations/{invId}/resend", ws.id(), inviteId)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isOk())
                .andReturn();
        String newUrl = objectMapper.readTree(resendRes.getResponse().getContentAsString()).get("inviteUrl").asText();
        String newToken = newUrl.substring(newUrl.indexOf("token=") + 6);
        assertThat(newToken).isNotBlank();

        // Revoke
        mockMvc.perform(delete("/api/v1/workspaces/{id}/invitations/{invId}", ws.id(), inviteId)
                        .header("Authorization", "Bearer " + admin.accessToken()))
                .andExpect(status().isNoContent());

        // Previewing revoked token returns 410 Gone
        mockMvc.perform(get("/api/v1/invitations/preview").param("token", newToken))
                .andExpect(status().isGone());
    }

    private AuthResponse register(String email, String name) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RegisterRequest(email, name, "Password123!"))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class);
    }

    private WorkspaceResponse createWorkspace(String token, String name, String slug) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/workspaces")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateWorkspaceRequest(name, slug))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), WorkspaceResponse.class);
    }

    private ProjectResponse createProject(String token, UUID wsId, String name, String key) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/workspaces/{id}/projects", wsId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new CreateProjectRequest(name, key, null))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), ProjectResponse.class);
    }
}
