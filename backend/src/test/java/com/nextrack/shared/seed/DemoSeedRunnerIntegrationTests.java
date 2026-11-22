package com.nextrack.shared.seed;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
class DemoSeedRunnerIntegrationTests {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("nextrack_seed_test")
            .withUsername("seed_user")
            .withPassword("seed_pass");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "25");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("nextrack.seed.enabled", () -> "true");
        registry.add("nextrack.outbox.fixed-delay-ms", () -> "3600000");
        registry.add("nextrack.integrations.github.webhook.worker-delay-ms", () -> "3600000");
    }

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("DemoSeedRunner populates 10,000+ realistic issues and associated telemetry accurately")
    void shouldSeedTenThousandIssuesAndTelemetry() {
        Integer userCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users", Integer.class);
        Integer workspaceCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM workspaces", Integer.class);
        Integer projectCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM projects", Integer.class);
        Integer issueCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM issues", Integer.class);
        Integer commentCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM comments", Integer.class);
        Integer commitCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM development_commits", Integer.class);
        Integer prCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM pull_requests", Integer.class);
        Integer buildCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM builds", Integer.class);
        Integer deployCount = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM deployments", Integer.class);

        assertThat(userCount).isEqualTo(10);
        assertThat(workspaceCount).isEqualTo(2);
        assertThat(projectCount).isEqualTo(3);
        assertThat(issueCount).isEqualTo(10000);
        assertThat(commentCount).isGreaterThanOrEqualTo(500);
        assertThat(commitCount).isEqualTo(1000);
        assertThat(prCount).isEqualTo(200);
        assertThat(buildCount).isEqualTo(100);
        assertThat(deployCount).isEqualTo(50);

        // Verify status distribution across all 5 FSM states
        for (String status : new String[]{"BACKLOG", "TO_DO", "IN_PROGRESS", "IN_REVIEW", "DONE"}) {
            Integer count = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM issues WHERE status = ?",
                    Integer.class,
                    status
            );
            assertThat(count).as("Count for status " + status).isGreaterThan(1000);
        }

        // Verify issue links
        Integer linkedCommits = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM issue_development_commits",
                Integer.class
        );
        Integer linkedPrs = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM issue_pull_requests",
                Integer.class
        );
        Integer linkedBuilds = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM issue_builds",
                Integer.class
        );
        Integer linkedDeployments = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM issue_deployments",
                Integer.class
        );

        assertThat(linkedCommits).isGreaterThan(0);
        assertThat(linkedPrs).isGreaterThan(0);
        assertThat(linkedBuilds).isGreaterThan(0);
        assertThat(linkedDeployments).isGreaterThan(0);
    }
}
