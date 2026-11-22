package com.nextrack.shared.seed;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Phase 11: Production-grade Demo Seed Data Runner.
 * Generates 10,000+ realistic issues, comments, commits, pull requests,
 * builds, and deployments across multi-tenant workspaces and projects.
 *
 * Uses raw JDBC batching (1000 rows/batch) to complete within seconds.
 */
@Component
@ConditionalOnExpression("${nextrack.seed.enabled:false} || '${spring.profiles.active:}'.contains('seed')")
public class DemoSeedRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSeedRunner.class);

    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate transactionTemplate;
    private final PasswordEncoder passwordEncoder;

    public DemoSeedRunner(
            JdbcTemplate jdbcTemplate,
            TransactionTemplate transactionTemplate,
            PasswordEncoder passwordEncoder
    ) {
        this.jdbcTemplate = jdbcTemplate;
        this.transactionTemplate = transactionTemplate;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(ApplicationArguments args) {
        log.info("Checking if Demo Seed Data is required...");

        Integer userCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM users WHERE email = 'admin@nextrack.io'",
                Integer.class
        );

        if (userCount != null && userCount > 0) {
            log.info("Demo Seed Data already present in database. Skipping generation.");
            return;
        }

        log.info("Starting high-throughput Demo Seed Runner for 10,000+ issues...");
        long startTime = System.currentTimeMillis();

        transactionTemplate.executeWithoutResult(status -> {
            seedAllData();
        });

        long duration = System.currentTimeMillis() - startTime;
        log.info("Successfully seeded 10,000+ issues, telemetry, and git artifacts in {} ms!", duration);
    }

    /**
     * Programmatically seeds all records in an active transaction.
     */
    public void seedAllData() {
        Instant now = Instant.now();
        String encodedPassword = passwordEncoder.encode("Password123!");

        // 1. Seed 10 Users
        List<UUID> userIds = new ArrayList<>();
        String[] emails = {
                "admin@nextrack.io", "lead@nextrack.io", "dev1@nextrack.io",
                "dev2@nextrack.io", "dev3@nextrack.io", "qa1@nextrack.io",
                "qa2@nextrack.io", "pm@nextrack.io", "designer@nextrack.io",
                "viewer@nextrack.io"
        };
        String[] names = {
                "Alice Admin", "Bob TechLead", "Charlie SeniorDev",
                "Diana BackendDev", "Evan FrontendDev", "Fiona QAEngineer",
                "George AutomationQA", "Hannah ProductManager", "Ian UIDesigner",
                "Julia Stakeholder"
        };

        for (int i = 0; i < emails.length; i++) {
            UUID userId = UUID.randomUUID();
            userIds.add(userId);
            jdbcTemplate.update(
                    "INSERT INTO users (id, email, display_name, password_hash, status, created_at, updated_at) " +
                            "VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)",
                    userId, emails[i], names[i], encodedPassword, Timestamp.from(now), Timestamp.from(now)
            );
        }

        // 2. Seed 2 Workspaces
        UUID wsNextGen = UUID.randomUUID();
        UUID wsAcme = UUID.randomUUID();

        jdbcTemplate.update(
                "INSERT INTO workspaces (id, name, slug, owner_user_id, created_at) VALUES (?, ?, ?, ?, ?)",
                wsNextGen, "NextGen Tech Corp", "nextgen-tech", userIds.get(0), Timestamp.from(now)
        );
        jdbcTemplate.update(
                "INSERT INTO workspaces (id, name, slug, owner_user_id, created_at) VALUES (?, ?, ?, ?, ?)",
                wsAcme, "Acme Enterprise", "acme-enterprise", userIds.get(1), Timestamp.from(now)
        );

        // Workspace Memberships
        for (int i = 0; i < userIds.size(); i++) {
            String role = (i == 0) ? "OWNER" : (i == 1) ? "ADMIN" : "MEMBER";
            jdbcTemplate.update(
                    "INSERT INTO workspace_memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)",
                    wsNextGen, userIds.get(i), role, Timestamp.from(now)
            );
            jdbcTemplate.update(
                    "INSERT INTO workspace_memberships (workspace_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)",
                    wsAcme, userIds.get(i), (i == 1) ? "OWNER" : role, Timestamp.from(now)
            );
        }

        // 3. Seed 3 Projects
        UUID projCore = UUID.randomUUID();
        UUID projMob = UUID.randomUUID();
        UUID projInfra = UUID.randomUUID();

        jdbcTemplate.update(
                "INSERT INTO projects (id, workspace_id, name, project_key, description, created_by, created_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?)",
                projCore, wsNextGen, "Core Platform", "CORE", "Distributed event platform & API layer", userIds.get(0), Timestamp.from(now)
        );
        jdbcTemplate.update(
                "INSERT INTO projects (id, workspace_id, name, project_key, description, created_by, created_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?)",
                projMob, wsNextGen, "Mobile Client", "MOB", "Cross-platform mobile client for iOS and Android", userIds.get(0), Timestamp.from(now)
        );
        jdbcTemplate.update(
                "INSERT INTO projects (id, workspace_id, name, project_key, description, created_by, created_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, ?)",
                projInfra, wsAcme, "Infrastructure & Ops", "INFRA", "Terraform & Kubernetes cluster orchestrations", userIds.get(1), Timestamp.from(now)
        );

        // Project Memberships
        for (UUID uid : userIds) {
            jdbcTemplate.update(
                    "INSERT INTO project_memberships (project_id, user_id, role, joined_at) VALUES (?, ?, 'CONTRIBUTOR', ?)",
                    projCore, uid, Timestamp.from(now)
            );
            jdbcTemplate.update(
                    "INSERT INTO project_memberships (project_id, user_id, role, joined_at) VALUES (?, ?, 'CONTRIBUTOR', ?)",
                    projMob, uid, Timestamp.from(now)
            );
            jdbcTemplate.update(
                    "INSERT INTO project_memberships (project_id, user_id, role, joined_at) VALUES (?, ?, 'CONTRIBUTOR', ?)",
                    projInfra, uid, Timestamp.from(now)
            );
        }

        // Project counters
        jdbcTemplate.update("INSERT INTO project_issue_counters (project_id, last_issue_number) VALUES (?, ?)", projCore, 6000L);
        jdbcTemplate.update("INSERT INTO project_issue_counters (project_id, last_issue_number) VALUES (?, ?)", projMob, 2500L);
        jdbcTemplate.update("INSERT INTO project_issue_counters (project_id, last_issue_number) VALUES (?, ?)", projInfra, 1500L);

        // 4. Batch Seed 10,000 Issues
        // 6000 for CORE, 2500 for MOB, 1500 for INFRA
        List<UUID> sampleIssueIds = new ArrayList<>();

        seedProjectIssues(projCore, "CORE", 6000, userIds, sampleIssueIds, now);
        seedProjectIssues(projMob, "MOB", 2500, userIds, sampleIssueIds, now);
        seedProjectIssues(projInfra, "INFRA", 1500, userIds, sampleIssueIds, now);

        // 5. Seed 500+ Comments
        seedComments(sampleIssueIds, userIds, now);

        // 6. Seed Git Repositories, Commits, PRs, Builds, Deployments
        seedDevelopmentArtifacts(wsNextGen, projCore, userIds, sampleIssueIds, now);
    }

    private void seedProjectIssues(
            UUID projectId,
            String projectKey,
            int count,
            List<UUID> userIds,
            List<UUID> sampleIssueIds,
            Instant now
    ) {
        String[] actions = {
                "Implement", "Optimize", "Fix race condition in", "Refactor", "Add telemetry for",
                "Harden security boundaries for", "Scale throughput of", "Resolve memory leak in",
                "Integrate webhook provider for", "Upgrade schema migration in"
        };
        String[] components = {
                "OAuth2 Token Rotation", "Hikari Connection Pool", "Redis Distributed Cache",
                "WebSocket Notification Dispatcher", "Reactive Event Pipeline", "Rate Limiting Bucket",
                "Full-Text Search Indexing", "Audit Event Ingestion", "GitHub Webhook Inbox",
                "Docker Compose Orchestration", "CI/CD Deployment Gate", "JPA Composite Key Mapping"
        };
        String[] statuses = { "BACKLOG", "TO_DO", "IN_PROGRESS", "IN_REVIEW", "DONE" };
        String[] priorities = { "LOW", "MEDIUM", "HIGH", "URGENT" };
        String[] types = { "TASK", "BUG", "STORY", "EPIC" };
        Integer[] storyPoints = { 1, 2, 3, 5, 8, 13 };

        String insertSql = "INSERT INTO issues (id, project_id, issue_number, title, description, " +
                "issue_type, status, priority, reporter_id, assignee_id, due_date, story_points, version, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)";

        List<Object[]> batchArgs = new ArrayList<>(1000);

        for (int i = 1; i <= count; i++) {
            UUID issueId = UUID.randomUUID();
            if (sampleIssueIds.size() < 1000 && i <= 350) {
                sampleIssueIds.add(issueId);
            }

            String action = actions[i % actions.length];
            String component = components[(i / actions.length) % components.length];
            String title = String.format("[%s-%d] %s %s", projectKey, i, action, component);
            String description = String.format("Automated enterprise specification for %s issue #%d.", projectKey, i);

            String status = statuses[i % statuses.length];
            String priority = priorities[i % priorities.length];
            String type = types[i % types.length];
            Integer points = storyPoints[i % storyPoints.length];

            UUID reporter = userIds.get(i % userIds.size());
            UUID assignee = (i % 5 == 0) ? null : userIds.get((i + 1) % userIds.size());

            Instant createdAt = now.minus(count - i, ChronoUnit.MINUTES);
            Instant dueDate = now.plus(7 + (i % 30), ChronoUnit.DAYS);

            batchArgs.add(new Object[]{
                    issueId, projectId, (long) i, title, description,
                    type, status, priority, reporter, assignee,
                    Timestamp.from(dueDate), points, Timestamp.from(createdAt), Timestamp.from(createdAt)
            });

            if (batchArgs.size() == 1000) {
                jdbcTemplate.batchUpdate(insertSql, batchArgs);
                batchArgs.clear();
            }
        }

        if (!batchArgs.isEmpty()) {
            jdbcTemplate.batchUpdate(insertSql, batchArgs);
            batchArgs.clear();
        }
    }

    private void seedComments(List<UUID> sampleIssueIds, List<UUID> userIds, Instant now) {
        String insertSql = "INSERT INTO comments (id, issue_id, author_id, body, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?)";
        List<Object[]> batchArgs = new ArrayList<>();

        String[] commentSnippets = {
                "Reviewed the changes, the EXPLAIN ANALYZE shows an Index Scan instead of Seq Scan. Looking great!",
                "Identified potential lock contention under high concurrency. Adding retry backoff.",
                "Merged to main branch, CI pipeline build succeeded in 140s.",
                "Verification completed on staging cluster. All 108 unit tests green.",
                "Blocked pending PR review from backend lead."
        };

        for (int i = 0; i < Math.min(600, sampleIssueIds.size() * 2); i++) {
            UUID commentId = UUID.randomUUID();
            UUID issueId = sampleIssueIds.get(i % sampleIssueIds.size());
            UUID authorId = userIds.get((i + 2) % userIds.size());
            String body = commentSnippets[i % commentSnippets.length];
            Instant createdAt = now.minus(500 - i, ChronoUnit.MINUTES);

            batchArgs.add(new Object[]{
                    commentId, issueId, authorId, body, Timestamp.from(createdAt), Timestamp.from(createdAt)
            });

            if (batchArgs.size() == 200) {
                jdbcTemplate.batchUpdate(insertSql, batchArgs);
                batchArgs.clear();
            }
        }

        if (!batchArgs.isEmpty()) {
            jdbcTemplate.batchUpdate(insertSql, batchArgs);
            batchArgs.clear();
        }
    }

    private void seedDevelopmentArtifacts(
            UUID workspaceId,
            UUID projectId,
            List<UUID> userIds,
            List<UUID> sampleIssueIds,
            Instant now
    ) {
        // 1. Installation & Connected Repository
        UUID installId = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO integration_installations (id, workspace_id, provider, installation_id, account_name, created_at) " +
                        "VALUES (?, ?, 'GITHUB', 109922, 'nextgen-tech', ?)",
                installId, workspaceId, Timestamp.from(now)
        );

        UUID repoId = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO connected_repositories (id, installation_id, provider, external_repo_id, name, full_name, html_url, default_branch, is_active, created_at) " +
                        "VALUES (?, ?, 'GITHUB', '987654321', 'platform-core', 'nextgen-tech/platform-core', 'https://github.com/nextgen-tech/platform-core', 'main', true, ?)",
                repoId, installId, Timestamp.from(now)
        );

        jdbcTemplate.update(
                "INSERT INTO project_connected_repositories (project_id, repository_id, connected_by, connected_at) VALUES (?, ?, ?, ?)",
                projectId, repoId, userIds.get(0), Timestamp.from(now)
        );

        UUID branchId = UUID.randomUUID();
        jdbcTemplate.update(
                "INSERT INTO development_branches (id, repository_id, name, last_commit_sha, created_at, updated_at) " +
                        "VALUES (?, ?, 'main', ?, ?, ?)",
                branchId, repoId, String.format("%040x", 1000), Timestamp.from(now), Timestamp.from(now)
        );

        // 2. 1,000+ Commits & Issue Commits
        String commitSql = "INSERT INTO development_commits (id, repository_id, commit_sha, message, author_name, author_email, commit_url, committed_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        String issueCommitSql = "INSERT INTO issue_development_commits (issue_id, commit_id, link_type, linked_at) " +
                "VALUES (?, ?, 'AUTO_EXTRACTED', ?)";

        List<Object[]> commitBatch = new ArrayList<>(1000);
        List<Object[]> issueCommitBatch = new ArrayList<>(1000);

        for (int i = 1; i <= 1000; i++) {
            UUID commitId = UUID.randomUUID();
            String sha = String.format("%040x", i);
            String msg = String.format("CORE-%d: High throughput event pipeline iteration %d", (i % 350) + 1, i);
            String author = "Alice Admin";
            String email = "admin@nextrack.io";
            String url = "https://github.com/nextgen-tech/platform-core/commit/" + sha;
            Instant committedAt = now.minus(1000 - i, ChronoUnit.MINUTES);

            commitBatch.add(new Object[]{ commitId, repoId, sha, msg, author, email, url, Timestamp.from(committedAt) });

            if (i <= sampleIssueIds.size()) {
                UUID issueId = sampleIssueIds.get(i - 1);
                issueCommitBatch.add(new Object[]{ issueId, commitId, Timestamp.from(committedAt) });
            }
        }

        jdbcTemplate.batchUpdate(commitSql, commitBatch);
        jdbcTemplate.batchUpdate(issueCommitSql, issueCommitBatch);

        // 3. 200 Pull Requests & Issue PRs
        String prSql = "INSERT INTO pull_requests (id, repository_id, provider_pr_id, pr_number, title, description, source_branch, target_branch, pr_url, status, review_status, is_draft, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, 'main', ?, ?, 'APPROVED', false, ?, ?)";
        String issuePrSql = "INSERT INTO issue_pull_requests (issue_id, pull_request_id, link_type, linked_at) " +
                "VALUES (?, ?, 'AUTO_EXTRACTED', ?)";

        List<Object[]> prBatch = new ArrayList<>(200);
        List<Object[]> issuePrBatch = new ArrayList<>(200);

        for (int i = 1; i <= 200; i++) {
            UUID prId = UUID.randomUUID();
            String title = String.format("feat(core): [CORE-%d] Distributed queue synchronization", i);
            String desc = "Resolves issue and introduces ShedLock coordination.";
            String sourceBranch = "feature/CORE-" + i + "-queue-lock";
            String prUrl = "https://github.com/nextgen-tech/platform-core/pull/" + i;
            String status = (i % 3 == 0) ? "MERGED" : (i % 5 == 0) ? "CLOSED" : "OPEN";
            Instant prTime = now.minus(200 - i, ChronoUnit.HOURS);

            prBatch.add(new Object[]{
                    prId, repoId, (long) (1000 + i), (long) i, title, desc, sourceBranch, prUrl,
                    status, Timestamp.from(prTime), Timestamp.from(prTime)
            });

            if (i <= sampleIssueIds.size()) {
                UUID issueId = sampleIssueIds.get(i - 1);
                issuePrBatch.add(new Object[]{ issueId, prId, Timestamp.from(prTime) });
            }
        }

        jdbcTemplate.batchUpdate(prSql, prBatch);
        jdbcTemplate.batchUpdate(issuePrSql, issuePrBatch);

        // 4. Builds & Issue Builds
        String buildSql = "INSERT INTO builds (id, repository_id, external_build_id, build_number, pipeline_name, commit_sha, branch_name, status, build_url, started_at, completed_at, duration_seconds) " +
                "VALUES (?, ?, ?, ?, 'CI Build & Integration Tests', ?, 'main', ?, ?, ?, ?, ?)";
        String issueBuildSql = "INSERT INTO issue_builds (issue_id, build_id, link_type, linked_at) " +
                "VALUES (?, ?, 'AUTO_EXTRACTED', ?)";

        List<Object[]> buildBatch = new ArrayList<>(100);
        List<Object[]> issueBuildBatch = new ArrayList<>(100);

        for (int i = 1; i <= 100; i++) {
            UUID buildId = UUID.randomUUID();
            String externalId = "run-" + (20000 + i);
            String sha = String.format("%040x", i);
            String status = (i % 10 == 0) ? "FAILED" : "SUCCESS";
            String url = "https://github.com/nextgen-tech/platform-core/actions/runs/" + externalId;
            Instant startedAt = now.minus(100 - i, ChronoUnit.HOURS);
            Instant completedAt = startedAt.plus(120 + (i % 60), ChronoUnit.SECONDS);

            buildBatch.add(new Object[]{
                    buildId, repoId, externalId, (long) i, sha, status, url,
                    Timestamp.from(startedAt), Timestamp.from(completedAt), 120 + (i % 60)
            });

            if (i <= sampleIssueIds.size()) {
                UUID issueId = sampleIssueIds.get(i - 1);
                issueBuildBatch.add(new Object[]{ issueId, buildId, Timestamp.from(completedAt) });
            }
        }

        jdbcTemplate.batchUpdate(buildSql, buildBatch);
        jdbcTemplate.batchUpdate(issueBuildSql, issueBuildBatch);

        // 5. Deployments & Issue Deployments
        String depSql = "INSERT INTO deployments (id, repository_id, external_deployment_id, environment, commit_sha, status, deployment_url, deployed_by, started_at, completed_at) " +
                "VALUES (?, ?, ?, ?, ?, 'SUCCESS', ?, 'release-bot', ?, ?)";
        String issueDepSql = "INSERT INTO issue_deployments (issue_id, deployment_id, link_type, linked_at) " +
                "VALUES (?, ?, 'AUTO_EXTRACTED', ?)";

        List<Object[]> depBatch = new ArrayList<>(50);
        List<Object[]> issueDepBatch = new ArrayList<>(50);

        for (int i = 1; i <= 50; i++) {
            UUID depId = UUID.randomUUID();
            String extId = "deploy-" + (5000 + i);
            String env = (i % 3 == 0) ? "PRODUCTION" : (i % 2 == 0) ? "STAGING" : "DEVELOPMENT";
            String sha = String.format("%040x", i);
            String url = "https://" + env.toLowerCase() + ".nextrack.io";
            Instant started = now.minus(50 - i, ChronoUnit.HOURS);
            Instant completed = started.plus(45, ChronoUnit.SECONDS);

            depBatch.add(new Object[]{
                    depId, repoId, extId, env, sha, url, Timestamp.from(started), Timestamp.from(completed)
            });

            if (i <= sampleIssueIds.size()) {
                UUID issueId = sampleIssueIds.get(i - 1);
                issueDepBatch.add(new Object[]{ issueId, depId, Timestamp.from(completed) });
            }
        }

        jdbcTemplate.batchUpdate(depSql, depBatch);
        jdbcTemplate.batchUpdate(issueDepSql, issueDepBatch);
    }
}
