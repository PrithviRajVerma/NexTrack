package com.nextrack.development;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nextrack.development.api.dto.DevelopmentDtos.*;
import com.nextrack.development.domain.repository.BuildRepository;
import com.nextrack.development.domain.repository.DeploymentRepository;
import com.nextrack.identity.api.dto.request.RegisterRequest;
import com.nextrack.identity.api.dto.response.AuthResponse;
import com.nextrack.issue.api.dto.request.CreateIssueRequest;
import com.nextrack.issue.api.dto.response.IssueResponse;
import com.nextrack.issue.domain.entity.IssuePriority;
import com.nextrack.issue.domain.entity.IssueType;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class BuildAndDeploymentIntegrationTests {

    private static final String TEST_SECRET = "cicd_telemetry_test_secret_999";

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("nextrack_cicd_test")
            .withUsername("cicd_user")
            .withPassword("cicd_pass");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "25");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("nextrack.integrations.github.webhook.secret", () -> TEST_SECRET);
        registry.add("nextrack.integrations.github.webhook.worker-delay-ms", () -> "3600000");
        registry.add("nextrack.outbox.fixed-delay-ms", () -> "3600000");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BuildRepository buildRepository;

    @Autowired
    private DeploymentRepository deploymentRepository;

    @Autowired
    private com.nextrack.development.application.service.WebhookInboxWorker webhookInboxWorker;

    private void runInboxWorker() {
        int processed;
        do {
            processed = webhookInboxWorker.processBatchOnce();
        } while (processed > 0);
    }

    private String computeHmac(String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(TEST_SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return "sha256=" + HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    @DisplayName("Should ingest GitHub workflow_run and deployment_status events and correlate to issues")
    void shouldIngestBuildsAndDeploymentsAndCorrelateToIssues() throws Exception {
        // 1. Setup User, Workspace, Project, Issue
        AuthResponse auth = registerUser("devops.lead@example.com", "DevOps Lead", "Password123!");
        WorkspaceResponse workspace = createWorkspace(auth.accessToken(), "DevOps Corp", "devops-corp");
        ProjectResponse project = createProject(auth.accessToken(), workspace.id(), "Pipeline Project", "CICD");
        IssueResponse issue = createIssue(auth.accessToken(), project.id(), "Add GitHub Actions Workflow", "CI/CD setup");

        InstallationResponse install = registerInstallation(auth.accessToken(), workspace.id(), 776655L, "devops-corp-org");
        ConnectedRepositoryResponse repo = connectRepo(auth.accessToken(), install.id(), "repo-cicd-1", "backend-service", "devops-corp-org/backend-service");
        linkRepoToProject(auth.accessToken(), project.id(), repo.id());

        // 2. Ingest commit referencing CICD-1
        String commitSha = "f00baa0000000000000000000000000000000001";
        String pushPayload = """
            {
                "ref": "refs/heads/feature/CICD-1-pipelines",
                "after": "%s",
                "repository": {
                    "id": "repo-cicd-1",
                    "full_name": "devops-corp-org/backend-service"
                },
                "commits": [
                    {
                        "id": "%s",
                        "message": "CICD-1: Configure build matrix and deployment manifest",
                        "timestamp": "2026-11-20T01:00:00Z",
                        "url": "https://github.com/devops-corp-org/backend-service/commit/%s",
                        "author": { "name": "DevOps", "email": "devops@example.com" }
                    }
                ]
            }
            """.formatted(commitSha, commitSha, commitSha);

        sendWebhook("push", pushPayload);
        runInboxWorker();

        // 3. Ingest GitHub Actions workflow_run webhook (Dual-field mapping: status=completed, conclusion=success -> SUCCESS)
        String workflowPayload = """
            {
                "action": "completed",
                "repository": {
                    "id": "repo-cicd-1",
                    "full_name": "devops-corp-org/backend-service"
                },
                "workflow_run": {
                    "id": 88112233,
                    "name": "CI Build & Integration Tests",
                    "run_number": 104,
                    "head_sha": "%s",
                    "head_branch": "feature/CICD-1-pipelines",
                    "status": "completed",
                    "conclusion": "success",
                    "html_url": "https://github.com/devops-corp-org/backend-service/actions/runs/88112233",
                    "run_started_at": "2026-11-20T01:05:00Z",
                    "updated_at": "2026-11-20T01:08:30Z"
                }
            }
            """.formatted(commitSha);

        sendWebhook("workflow_run", workflowPayload);
        runInboxWorker();

        // 4. Ingest deployment_status webhook (Environment = PRODUCTION, state = success)
        String deploymentPayload = """
            {
                "action": "created",
                "repository": {
                    "id": "repo-cicd-1",
                    "full_name": "devops-corp-org/backend-service"
                },
                "deployment": {
                    "id": 994411,
                    "sha": "%s",
                    "environment": "production",
                    "creator": { "login": "release-bot" },
                    "created_at": "2026-11-20T01:10:00Z"
                },
                "deployment_status": {
                    "id": 552211,
                    "state": "success",
                    "target_url": "https://production.nextrack.io",
                    "created_at": "2026-11-20T01:12:00Z"
                }
            }
            """.formatted(commitSha);

        sendWebhook("deployment_status", deploymentPayload);
        runInboxWorker();

        // 5. Verify Issue Development response contains builds and deployments correlated to CICD-1
        MvcResult devResult = mockMvc.perform(get("/api/v1/issues/{id}/development", issue.id())
                        .header("Authorization", "Bearer " + auth.accessToken()))
                .andExpect(status().isOk())
                .andReturn();

        IssueDevelopmentResponse devResponse = objectMapper.readValue(
                devResult.getResponse().getContentAsString(),
                IssueDevelopmentResponse.class
        );

        assertThat(devResponse.builds()).hasSize(1);
        LinkedBuildResponse build = devResponse.builds().get(0);
        assertThat(build.pipelineName()).isEqualTo("CI Build & Integration Tests");
        assertThat(build.buildNumber()).isEqualTo(104L);
        assertThat(build.status()).isEqualTo("SUCCESS");
        assertThat(build.durationSeconds()).isEqualTo(210);
        assertThat(build.buildUrl()).isEqualTo("https://github.com/devops-corp-org/backend-service/actions/runs/88112233");

        assertThat(devResponse.deployments()).hasSize(1);
        LinkedDeploymentResponse deployment = devResponse.deployments().get(0);
        assertThat(deployment.environment()).isEqualTo("PRODUCTION");
        assertThat(deployment.status()).isEqualTo("SUCCESS");
        assertThat(deployment.deployedBy()).isEqualTo("release-bot");
        assertThat(deployment.deploymentUrl()).isEqualTo("https://production.nextrack.io");

        // 6. Verify Project Development Overview metrics
        mockMvc.perform(get("/api/v1/projects/{projectId}/development/overview", project.id())
                        .header("Authorization", "Bearer " + auth.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.totalBuilds").value(1))
                .andExpect(jsonPath("$.summary.successfulBuilds").value(1))
                .andExpect(jsonPath("$.summary.failedBuilds").value(0))
                .andExpect(jsonPath("$.summary.totalDeployments").value(1))
                .andExpect(jsonPath("$.recentBuilds[0].status").value("SUCCESS"))
                .andExpect(jsonPath("$.recentDeployments[0].environment").value("PRODUCTION"));
    }

    @Test
    @DisplayName("Should accurately map dual-field status combinations (failure, cancelled, in_progress)")
    void shouldMapDualFieldStatusCombinations() throws Exception {
        AuthResponse auth = registerUser("tester.cicd@example.com", "Tester CI", "Password123!");
        WorkspaceResponse workspace = createWorkspace(auth.accessToken(), "Test Corp", "test-corp");
        ProjectResponse project = createProject(auth.accessToken(), workspace.id(), "Matrix Project", "MAT");

        InstallationResponse install = registerInstallation(auth.accessToken(), workspace.id(), 443322L, "matrix-corp");
        ConnectedRepositoryResponse repo = connectRepo(auth.accessToken(), install.id(), "repo-mat-1", "service", "matrix-corp/service");
        linkRepoToProject(auth.accessToken(), project.id(), repo.id());

        // Failed build
        String failPayload = """
            {
                "action": "completed",
                "repository": { "id": "repo-mat-1", "full_name": "matrix-corp/service" },
                "workflow_run": {
                    "id": 1001,
                    "name": "Lint & Validate",
                    "run_number": 1,
                    "head_sha": "abc100",
                    "status": "completed",
                    "conclusion": "failure",
                    "run_started_at": "2026-11-20T01:20:00Z",
                    "updated_at": "2026-11-20T01:21:00Z"
                }
            }
            """;
        sendWebhook("workflow_run", failPayload);
        runInboxWorker();
        assertThat(buildRepository.findByRepositoryIdAndExternalBuildId(repo.id(), "1001"))
                .get().extracting(com.nextrack.development.domain.entity.Build::getStatus).isEqualTo("FAILED");

        // Cancelled build
        String cancelPayload = """
            {
                "action": "completed",
                "repository": { "id": "repo-mat-1", "full_name": "matrix-corp/service" },
                "workflow_run": {
                    "id": 1002,
                    "name": "Integration Matrix",
                    "run_number": 2,
                    "head_sha": "abc101",
                    "status": "completed",
                    "conclusion": "cancelled",
                    "run_started_at": "2026-11-20T01:22:00Z",
                    "updated_at": "2026-11-20T01:22:30Z"
                }
            }
            """;
        sendWebhook("workflow_run", cancelPayload);
        runInboxWorker();
        assertThat(buildRepository.findByRepositoryIdAndExternalBuildId(repo.id(), "1002"))
                .get().extracting(com.nextrack.development.domain.entity.Build::getStatus).isEqualTo("CANCELLED");

        // In-progress build
        String inProgressPayload = """
            {
                "action": "in_progress",
                "repository": { "id": "repo-mat-1", "full_name": "matrix-corp/service" },
                "workflow_run": {
                    "id": 1003,
                    "name": "End-to-End Cypress",
                    "run_number": 3,
                    "head_sha": "abc102",
                    "status": "in_progress",
                    "conclusion": null,
                    "run_started_at": "2026-11-20T01:25:00Z"
                }
            }
            """;
        sendWebhook("workflow_run", inProgressPayload);
        runInboxWorker();
        assertThat(buildRepository.findByRepositoryIdAndExternalBuildId(repo.id(), "1003"))
                .get().extracting(com.nextrack.development.domain.entity.Build::getStatus).isEqualTo("IN_PROGRESS");
    }

    private void sendWebhook(String eventType, String payload) throws Exception {
        mockMvc.perform(post("/api/v1/integrations/github/webhooks")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("X-GitHub-Delivery", UUID.randomUUID().toString())
                        .header("X-GitHub-Event", eventType)
                        .header("X-Hub-Signature-256", computeHmac(payload))
                        .content(payload))
                .andExpect(status().isAccepted());
    }

    private AuthResponse registerUser(String email, String name, String password) throws Exception {
        RegisterRequest req = new RegisterRequest(email, name, password);
        MvcResult res = mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), AuthResponse.class);
    }

    private WorkspaceResponse createWorkspace(String token, String name, String slug) throws Exception {
        CreateWorkspaceRequest req = new CreateWorkspaceRequest(name, slug);
        MvcResult res = mockMvc.perform(post("/api/v1/workspaces")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), WorkspaceResponse.class);
    }

    private ProjectResponse createProject(String token, UUID workspaceId, String name, String key) throws Exception {
        CreateProjectRequest req = new CreateProjectRequest(name, key, "Test Description");
        MvcResult res = mockMvc.perform(post("/api/v1/workspaces/{id}/projects", workspaceId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), ProjectResponse.class);
    }

    private IssueResponse createIssue(String token, UUID projectId, String title, String description) throws Exception {
        CreateIssueRequest req = new CreateIssueRequest(
                title, description, IssueType.TASK, IssuePriority.HIGH, null, null, null
        );
        MvcResult res = mockMvc.perform(post("/api/v1/projects/{projectId}/issues", projectId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), IssueResponse.class);
    }

    private InstallationResponse registerInstallation(String token, UUID workspaceId, Long installId, String account) throws Exception {
        CreateInstallationRequest req = new CreateInstallationRequest(installId, account, "ALL", "{}");
        MvcResult res = mockMvc.perform(post("/api/v1/workspaces/{id}/integrations/github", workspaceId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), InstallationResponse.class);
    }

    private ConnectedRepositoryResponse connectRepo(String token, UUID installId, String extId, String name, String fullName) throws Exception {
        ConnectRepositoryRequest req = new ConnectRepositoryRequest(
                extId, name, fullName, "https://github.com/" + fullName, "main"
        );
        MvcResult res = mockMvc.perform(post("/api/v1/integrations/github/installations/{id}/repositories", installId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readValue(res.getResponse().getContentAsString(), ConnectedRepositoryResponse.class);
    }

    private void linkRepoToProject(String token, UUID projectId, UUID repoId) throws Exception {
        ProjectRepositoryLinkRequest req = new ProjectRepositoryLinkRequest(repoId);
        mockMvc.perform(post("/api/v1/projects/{id}/repositories/link", projectId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isNoContent());
    }
}
