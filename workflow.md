# NexTrack — End-to-End Workflows & Verification Specification

This document catalogues every product and technical workflow that should exist in **NexTrack**, tracing each flow end-to-end across **Frontend (React + TypeScript)** → **Backend (Spring Boot 3 / Modular Monolith)** → **Database (PostgreSQL + Flyway)**, along with the audit status of each flow.

---

## Table of Contents
1. [Identity, Authentication & Session Lifecycle](#1-identity-authentication--session-lifecycle)
2. [Multi-Tenant Workspace & Project Management + RBAC](#2-multi-tenant-workspace--project-management--rbac)
3. [Issue Lifecycle, Atomic Numbering & Optimistic Concurrency](#3-issue-lifecycle-atomic-numbering--optimistic-concurrency)
4. [Collaboration: Comments, Attachments & Audit Trail](#4-collaboration-comments-attachments--audit-trail)
5. [In-App Notifications & Transactional Outbox](#5-in-app-notifications--transactional-outbox)
6. [GitHub App Integration, Webhook Inbox & Code/CI/CD Traceability](#6-github-app-integration-webhook-inbox--codeccd-traceability)
7. [System Health, Observability & Reverse Proxy Routing](#7-system-health-observability--reverse-proxy-routing)
8. [End-to-End Audit Findings (Bugs & Missing Flows)](#8-end-to-end-audit-findings-bugs--missing-flows)

---

## 1. Identity, Authentication & Session Lifecycle

### 1.1 Email & Password Registration
- **Frontend:** `LoginForm` (`mode === 'register'`) → `authApi.register({ email, displayName, password })` → `authStore.setAuth(user, accessToken)` → `navigate('/')`.
- **Backend:** `POST /api/v1/auth/register` (`AuthController#register` → `AuthService#register`)
  - Validates `RegisterRequest`, hashes password with `BCryptPasswordEncoder(12)`, creates `User`, issues RS256 access JWT (15m) + sets `HttpOnly`, `SameSite=Strict` `refresh_token` cookie (7d, path `/api/v1/auth`).
- **Database:** `users`, `refresh_tokens`.

### 1.2 Email & Password Login
- **Frontend:** `LoginForm` (`mode === 'login'`) → `authApi.login({ email, password })` → `authStore.setAuth(user, accessToken)` → `navigate('/')`.
- **Backend:** `POST /api/v1/auth/login` (`RateLimitingFilter` 5 req/min/IP → `AuthController#login` → `AuthService#login`)
  - Generic `401 Unauthorized` on unknown email or bad password (no enumeration).
- **Database:** `users`, `refresh_tokens`.

### 1.3 Silent Refresh Token Rotation & Theft Detection
- **Frontend:**
  - On app boot (`MainLayout` → `authStore.initAuth()`): calls `POST /api/v1/auth/refresh` using `withCredentials: true` cookie.
  - On `401` in `interceptors.ts`: queues concurrent failed requests, calls `POST /api/v1/auth/refresh`, updates stored token, replays queued requests.
- **Backend:** `POST /api/v1/auth/refresh` (`AuthController#refresh` → `AuthService#refresh` → `RefreshTokenService`)
  - Validates token hash, detects reuse of already-rotated token (revokes entire `family_id`), rotates token, returns new `AuthResponse` + `Set-Cookie`.
- **Database:** `refresh_tokens` (`token_hash`, `family_id`, `revoked`, `replaced_by_token_id`).

### 1.4 Logout & Session Teardown
- **Frontend:** `Header` → `authStore.logout()` → `POST /api/v1/auth/logout`, clears token/user, resets `projectStore` state, navigates to `/auth/login`.
- **Backend:** `POST /api/v1/auth/logout` → revokes refresh token family and expires `refresh_token` cookie (`maxAge=0`).
- **Database:** `refresh_tokens`.

### 1.5 Federated OAuth2 Login & Account Linking (GitHub & Google)
- **Frontend:**
  - `LoginForm` or `ProjectSettingsView` links to `/oauth2/authorization/google` or `/oauth2/authorization/github`.
  - Backend redirects to `/auth/callback` → `OAuthCallback` calls `authStore.refreshSession()` → navigates to `/` or `/auth/login?error=oauth2_failure`.
- **Backend:**
  - `HttpCookieOAuth2AuthorizationRequestRepository` (stateless encrypted cookie anti-CSRF `state`)
  - `CustomOAuth2UserService` + `OAuth2AuthService` (requires `email_verified = true` for auto-linking; provisions default personal workspace on initial OAuth2 registration)
  - `OAuth2AuthenticationSuccessHandler` / `OAuth2AuthenticationFailureHandler`
  - `GET /api/v1/auth/oauth2/identities` & `DELETE /api/v1/auth/oauth2/identities/{provider}` (blocks unlinking sole auth method).
- **Database:** `users`, `user_oauth_identities`, `workspaces`, `workspace_memberships`.

---

## 2. Multi-Tenant Workspace & Project Management + RBAC

### 2.1 Workspace Listing, Creation & Switching
- **Frontend:** `MainLayout` loads `projectStore.fetchWorkspacesAndProjects()`. `Header` dropdown switches workspace or opens Create Workspace modal (`projectStore.createWorkspace`).
- **Backend:** `GET /api/v1/workspaces`, `POST /api/v1/workspaces`, `GET /api/v1/workspaces/{id}` (`WorkspaceController` → `WorkspaceService`).
  - Creator automatically receives `WORKSPACE_ADMIN`. Duplicate slug rejected.
- **Database:** `workspaces`, `workspace_memberships`.

### 2.2 Workspace Member Management
- **Frontend:** `ProjectSettingsView` (`memberScope === 'WORKSPACE'`) lists members and invites users by UUID + role (`MEMBER`, `WORKSPACE_ADMIN`).
- **Backend:** `GET /api/v1/workspaces/{id}/members`, `POST /api/v1/workspaces/{id}/members`.
  - Requires `WORKSPACE_ADMIN` to invite.
- **Database:** `workspace_memberships` joined with `users` (display name, email).

### 2.3 Project Listing, Creation, Metadata Update & Switching
- **Frontend:** `Header` project dropdown switches project or creates project (`projectStore.createProject`). `ProjectSettingsView` edits project name, key, description and saves via `PATCH /api/v1/projects/{id}`.
- **Backend:**
  - `GET /api/v1/workspaces/{workspaceId}/projects`
  - `POST /api/v1/workspaces/{workspaceId}/projects` (validates `^[A-Z][A-Z0-9]{1,9}$`, assigns `PROJECT_ADMIN`, initializes `project_issue_counters`)
  - `GET /api/v1/projects/{id}`
  - `PATCH /api/v1/projects/{id}` (requires `PROJECT_ADMIN`, validates project key pattern & uniqueness)
- **Database:** `projects`, `project_memberships`, `project_issue_counters`.

### 2.4 Project Member Management
- **Frontend:** `ProjectSettingsView` (`memberScope === 'PROJECT'`) lists project members with display name/email and invites workspace members (`PROJECT_ADMIN`, `CONTRIBUTOR`, `VIEWER`).
- **Backend:** `GET /api/v1/projects/{id}/members`, `POST /api/v1/projects/{id}/members`.
  - Enforces workspace membership inheritance (`targetUserId` must belong to enclosing workspace).
- **Database:** `project_memberships`.

---

## 3. Issue Lifecycle, Atomic Numbering & Optimistic Concurrency

### 3.1 Issue Creation & Monotonic Numbering
- **Frontend:** `CreateIssueModal` (triggered from `KanbanBoard`, `BoardColumn`, `BacklogPlanningView`, or `C` shortcut) → `useBoard#createIssue`.
  - If `initialStatus` is `TO_DO` or `IN_PROGRESS`, transitions through valid FSM steps (`BACKLOG → TO_DO`, or `BACKLOG → TO_DO → IN_PROGRESS`) rather than invalid direct jumps.
  - Supports optional `assigneeId` from project members.
- **Backend:** `POST /api/v1/projects/{projectId}/issues` (`IssueController#createIssue` → `IssueService#createIssue`).
  - Validates `CONTRIBUTOR` or `PROJECT_ADMIN`, validates `assigneeId` is project member, atomically increments `project_issue_counters`, saves `Issue`, writes `ISSUE_CREATED` audit event, publishes `ISSUE_ASSIGNED` outbox event.
- **Database:** `project_issue_counters`, `issues`, `audit_events`, `outbox_events`.

### 3.2 Kanban Board View & Optimistic Drag-and-Drop Transitions
- **Frontend:** `KanbanBoard` → `useBoard` (`GET /api/v1/projects/{id}/board`) → `useIssueTransitions` (`POST /api/v1/issues/{id}/transitions`).
  - Optimistically moves card between columns; on `409 Conflict` or `400 Bad Request`, rolls back card to original column and shows toast.
- **Backend:**
  - `GET /api/v1/projects/{id}/board`: reads from `v_board_cards` view (zero N+1).
  - `POST /api/v1/issues/{id}/transitions`: checks `@Version`, validates `IssueStatusTransitionRule` (`BACKLOG ↔ TO_DO ↔ IN_PROGRESS ↔ IN_REVIEW ↔ DONE`, `DONE → IN_PROGRESS`, `BACKLOG/DONE → ARCHIVED`), saves, writes `STATUS_TRANSITION` audit event, publishes `ISSUE_STATUS_CHANGED` outbox event.
- **Database:** `v_board_cards`, `issues`, `audit_events`, `outbox_events`.

### 3.3 Issue Detail, Full Fetch & Partial Update (`PATCH`)
- **Frontend:** `IssueDetailModal` opens from `KanbanBoard` or `BacklogPlanningView`.
  - Fetches full issue (`GET /api/v1/issues/{id}`) so `description`, `assigneeId`, `dueDate`, `reporterId`, and `version` are always populated.
  - Allows editing `title`, `description`, `priority`, `issueType`, `storyPoints`, and `assigneeId` (from project members), sending `version` for optimistic locking.
- **Backend:** `GET /api/v1/issues/{id}`, `PATCH /api/v1/issues/{id}` (`IssueController#updateIssue` → `IssueService#updateIssue`).
  - Preserves existing `assigneeId` / `dueDate` / `storyPoints` when omitted (or allows explicit clearing when requested), checks `@Version` if supplied, validates assignee is project member, records audit/outbox events.
- **Database:** `issues`, `audit_events`, `outbox_events`.

### 3.4 Issue Search, Filtering & Bounded Pagination
- **Frontend:** `KanbanBoard` toolbar filters (search, priority, type, only with PRs) & `BacklogPlanningView` (search, type, sprint vs backlog grouping, quick create, quick transition).
- **Backend:** `GET /api/v1/projects/{id}/issues` with `IssueSpecification` and bounded `Pageable` (default 25, max 100).
- **Database:** `issues`.

---

## 4. Collaboration: Comments, Attachments & Audit Trail

### 4.1 Comments
- **Frontend:** `IssueDetailModal` Comments tab → `GET/POST/DELETE /api/v1/issues/{id}/comments`.
- **Backend:** `CommentController` → `CommentService`.
  - Verifies project access/contribution, soft-deletes via `deleted_at`, records `COMMENT_ADDED` / `COMMENT_DELETED` audit events, publishes `ISSUE_COMMENTED` outbox event.
- **Database:** `comments`, `audit_events`, `outbox_events`.

### 4.2 Audit History
- **Frontend:** `IssueDetailModal` History tab → `GET /api/v1/issues/{id}/history`.
- **Backend:** `IssueController#getIssueHistory` → `AuditService#getAuditHistory`.
- **Database:** `audit_events`.

### 4.3 Secure Attachments
- **Frontend:** `IssueDetailModal` Attachments tab → upload (<= 10 MB), list, download (`blob`), delete.
- **Backend:** `AttachmentController` → `AttachmentService`.
  - Enforces 10 MB limit, `FileMagicByteValidator` header check, opaque UUIDv4 storage key, SHA-256 checksum, compensating file delete if DB insert fails, project read/contribute checks, soft delete.
- **Database:** `attachments`, `audit_events` + local/S3 storage.

---

## 5. In-App Notifications & Transactional Outbox

### 5.1 Outbox Publishing & Worker Delivery
- **Backend:** `OutboxPublisher` writes `outbox_events` inside the business transaction (`ISSUE_ASSIGNED`, `ISSUE_STATUS_CHANGED`, `ISSUE_COMMENTED`).
- **Worker:** `OutboxWorker` (`@Scheduled` + `@SchedulerLock`) claims pending rows via `FOR UPDATE SKIP LOCKED`, creates idempotent `notifications` via `dedup_key`, retries with exponential backoff, marks `FAILED` after 5 attempts.
- **Database:** `outbox_events`, `notifications`, `shedlock`.

### 5.2 Notification Drawer UI
- **Frontend:** `Header` unread badge + `NotificationDrawer` (`useNotifications`, `useMarkNotificationRead`, `useMarkAllNotificationsRead`).
- **Backend:** `GET /api/v1/notifications`, `PATCH /api/v1/notifications/{id}/read`, `PATCH /api/v1/notifications/read-all`.
- **Database:** `notifications`.

---

## 6. GitHub App Integration, Webhook Inbox & Code/CI/CD Traceability

### 6.1 GitHub App Installation & Repository Sync
- **Frontend:** `GitHubIntegrationView` (`/settings/integrations`)
  - Displays `GET /api/v1/integrations/github/config` install URL, handles `?installation_id=...&state=...` callback, supports manual installation ID registration, syncs repositories, links/unlinks repositories to the active project.
- **Backend:** `DevelopmentController` → `DevelopmentService` & `GitHubAppAuthService`.
  - Enforces workspace/project membership and admin/contributor authorization on all integration and repository endpoints.
  - Uses RS256 GitHub App JWT exchanged for 50-minute cached installation tokens.
- **Database:** `integration_installations`, `connected_repositories`, `project_connected_repositories`.

### 6.2 Raw-Byte HMAC Webhook Ingestion & 2-Phase Inbox Worker
- **Backend:**
  - `WebhookSignatureFilter`: reads bounded stream (<= 2 MB, `413` if exceeded), verifies `X-Hub-Signature-256` against raw bytes (`401` on mismatch).
  - `WebhookIngestionController` (`POST /api/v1/integrations/github/webhooks`): validates `X-GitHub-Delivery` & JSON structure, deduplicates via `uq_webhook_provider_delivery` (`200` on duplicate, `202` on new).
  - `WebhookInboxWorker` (`@Scheduled` + `@SchedulerLock`): Phase 1 claims batch via `SKIP LOCKED` with 5-min `lease_owner_token`; Phase 2 processes each event in isolated transaction (`WebhookEventProcessor`), rolling back on stale lease, retrying with backoff, marking `FAILED` after 5 attempts.
  - `StuckEventSupervisor`: reclaims expired leases.
  - Dead-letter replay: `POST /api/v1/integrations/github/webhooks/inbox/{id}/retry` (Workspace Admin / authenticated admin) resets `FAILED` event to `PENDING` for immediate reprocessing.
- **Database:** `webhook_inbox_events`, `shedlock`.

### 6.3 Automatic Issue-Key Extraction & CI/CD Telemetry
- **Backend:** `IssueTraceabilityService` + `IssueKeyParser` (`\b([A-Z][A-Z0-9]{1,9})-(\d+)\b`):
  - `push` → `development_branches`, `development_commits`, `issue_development_branches`, `issue_development_commits`.
  - `pull_request` → `pull_requests`, `issue_pull_requests` (with out-of-order timestamp guard).
  - `workflow_run` → `builds`, `issue_builds`.
  - `deployment` / `deployment_status` → `deployments`, `issue_deployments`.
- **Frontend:** `ProjectDevelopmentView` (`/development`) & `IssueDevelopmentPanel` (inside `IssueDetailModal`).

### 6.4 Manual Artifact Linking & Candidate Search
- **Frontend:** `ManualLinkModal` searches unlinked candidates (`GET /api/v1/issues/{id}/development/candidates`) or accepts manual SHA/PR/branch, submits `POST /api/v1/issues/{id}/development/links`, handles `409 Conflict` / `404 Not Found`. `IssueDevelopmentPanel` supports unlinking (`DELETE /api/v1/issues/{id}/development/links/{linkType}/{targetId}`).
- **Backend:** `DevelopmentController` → `IssueTraceabilityService`.
- **Database:** `issue_development_branches`, `issue_development_commits`, `issue_pull_requests`.

---

## 7. System Health, Observability & Reverse Proxy Routing

- **Health Check:** `Header` queries `/actuator/health` (not `/api/v1/actuator/health`) to display live backend status (`LIVE` / `OFFLINE`).
- **Nginx Reverse Proxy (`frontend/nginx.conf`):** Must proxy `/api/`, `/actuator/`, `/oauth2/`, and `/login/oauth2/` to `backend:8080` so both REST APIs and OAuth2 handshakes work in containerized deployments.
- **Metrics:** Prometheus scrapes `/actuator/prometheus`; Grafana visualizes dashboards.

---

## 8. End-to-End Audit Findings (Bugs & Missing Flows)

The following gaps and bugs were identified during the end-to-end audit and are addressed in this codebase:

| # | Area | Severity | Issue Found | Fix Applied / Required |
|---|---|---|---|---|
| 1 | **Project Settings** | High | `ProjectSettingsView#handleSaveConfig` was a local no-op (`setIsSaved(true)`) and `PATCH /api/v1/projects/{id}` did not exist on backend. | Added `PATCH /api/v1/projects/{id}` (`UpdateProjectRequest`, `ProjectService#updateProject`) and wired `ProjectSettingsView` + `projectStore.updateProject` to persist changes to DB. |
| 2 | **Member Directory** | Medium | `ProjectMemberResponse` and `WorkspaceMemberResponse` omitted `userDisplayName` and `userEmail`, causing UI to render `Member (<uuid>)` and empty emails. | Enriched `ProjectMemberResponse` and `WorkspaceMemberResponse` with user display name and email from `users` table. |
| 3 | **Issue Detail & Update** | High | `IssueDetailModal` never fetched `GET /api/v1/issues/{id}`, so `description` was missing on edit; `Issue#updateDetails` overwrote `assigneeId` and `dueDate` with `null` when omitted from `PATCH`; no assignee selector existed in `CreateIssueModal` or `IssueDetailModal`; `UpdateIssueRequest` lacked `version` check. | Added `GET /api/v1/issues/{id}` fetch in `IssueDetailModal`; preserved omitted fields in `Issue#updateDetails` (with explicit `clearAssignee` / `assigneeId` support) + optional `version` optimistic lock check; added Assignee picker in `CreateIssueModal` & `IssueDetailModal`. |
| 4 | **Issue Creation FSM** | High | `CreateIssueModal` offered `IN_PROGRESS` as initial column, but `useBoard#createIssue` called `transitionIssue` (`BACKLOG → IN_PROGRESS`), which fails FSM (`400 WORKFLOW_TRANSITION_DENIED`), and `KanbanBoard` swallowed the error with a fake `'Issue Created (Local)'` toast. Also `CreateIssueModal` didn't sync `targetStatus` when `initialStatus` prop changed. | Updated `useBoard#createIssue` to step through `BACKLOG → TO_DO → IN_PROGRESS` when `IN_PROGRESS` is selected, removed fake success catch in `KanbanBoard` & `BacklogPlanningView`, and synced `targetStatus` in `CreateIssueModal`. |
| 5 | **Health Check Endpoint** | Medium | `Header.tsx` called `apiClient.get('/actuator/health')` which resolved to `/api/v1/actuator/health` (404/401) instead of `/actuator/health`. | Requested `/actuator/health` with `baseURL: ''` so Vite proxy & Nginx route it to Spring Boot Actuator. |
| 6 | **Nginx OAuth2 Proxy** | Medium | `frontend/nginx.conf` did not proxy `/oauth2/` or `/login/oauth2/` to `backend:8080`, breaking OAuth2 in Docker Compose. | Added `/oauth2/` and `/login/oauth2/` proxy locations in `frontend/nginx.conf`. |
| 7 | **Header Error Handling & Logout** | Medium | `Header.tsx` `handleCreateWorkspaceSubmit` and `handleCreateProjectSubmit` had no `catch` block (silent/unhandled errors), project key regex allowed leading digits (`^[A-Z0-9]{2,10}$` vs backend `^[A-Z][A-Z0-9]{1,9}$`), and `logout()` didn't reset `projectStore`. | Added error display in both modals, fixed project key regex, and reset `projectStore` on logout. |
| 8 | **Development Authorization & Dead-Letter Retry** | High | `DevelopmentController` endpoints (`registerInstallation`, `completeInstallationCallback`, `listInstallations`, `connectRepository`, `listRepositories`, `syncRepositories`, `linkRepository`, `unlinkRepository`, `listProjectRepositories`, `listRecentWebhookEvents`) lacked workspace/project membership authorization checks. Also `POST /api/v1/integrations/github/webhooks/inbox/{id}/retry` (documented in `architecture.md`) was missing. | Added workspace/project authorization checks in `DevelopmentController` / `DevelopmentService` and implemented `POST /api/v1/integrations/github/webhooks/inbox/{id}/retry` + retry button in `GitHubIntegrationView`. |
