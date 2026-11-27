# ⚡ NexTrack

> **High-Performance Issue Tracking & Software Development Management Platform**  
> *A production-grade, modular monolith built with Java 21, Spring Boot 3, PostgreSQL, React, and TypeScript.*

---

## 🌟 Overview

**NexTrack** is a modern project-management and software development tracking platform inspired by Linear's keyboard-centric, high-performance user experience and Jira's deep developer ecosystem integration.

Unlike conventional lightweight Kanban tools, NexTrack bridges the gap between project management and actual software delivery:
- **Jira-Inspired Development Module:** First-class traceability linking branches, commits, pull requests, CI/CD builds, and deployments directly to project issues via GitHub App integration.
- **Asynchronous Webhook Inbox Pattern:** High-throughput webhook ingestion decoupling untrusted external telemetry dispatches from relational database processing using a 2-phase claim/lease lifecycle with row-level locking (`FOR UPDATE SKIP LOCKED`).
- **Atomic Concurrency Controls:** Atomic row counter increment guaranteeing monotonically increasing issue numbering (`NT-101`) without table locks, paired with `@Version` optimistic locking for safe concurrent issue collaboration.
- **Modular Monolith Architecture:** Explicit domain module boundaries (`identity`, `workspace`, `project`, `issue`, `workflow`, `development`, `notification`, `audit`) communicating via typed public interfaces and domain events, ready for smooth future evolution without microservice network penalties.

---

## 📐 Architecture Specification

The complete, frozen engineering design specification and architectural decision records (ADRs) are documented in:
📄 **[`architecture.md`](./architecture.md)**

For step-by-step development tracking across all 12 phases, see:
📋 **[`implementation.md`](./implementation.md)**

### Key Technical Patterns
1. **GitHub App Primary Integration:** Installation-based authentication with RS256 JWTs and ephemeral in-memory cached tokens (50-min TTL), eliminating personal access token risks.
2. **Pre-Parsing HMAC-SHA256 Verification:** `WebhookSignatureFilter` enforces bounded streaming (max 2 MB limit) and validates raw request bytes prior to JSON parsing, preventing DoS and deserialization vulnerabilities.
3. **2-Phase Decoupled Worker Transactions:** Background workers claim inbox records via `SKIP LOCKED` and an ownership token (`lease_owner_token`), safely processing events in isolated transactions and rolling back on lease expiration to prevent stale overwrites.
4. **Validated Issue Workflow State Machine:** Fixed v1 state transition rules (`BACKLOG` → `TO_DO` → `IN_PROGRESS` → `IN_REVIEW` → `DONE`) with comprehensive audit event logging.
5. **Linear Dial-Theme Design System:** Accessible, dark-mode-first aesthetic with high-density task lists, interactive drag-and-drop boards, and instant keyboard navigation.

---

## 🎨 UI & Design Previews

The repository includes design mockups and theme prototypes:
- **Design Screen Previews:** View [`preview-designs.html`](./preview-designs.html) or browse the [`screens/`](./screens) directory.
- **Linear Dial Dark Theme:** Located in [`ui-linear-dark/`](./ui-linear-dark).

---

## 🗺️ Implementation Roadmap

NexTrack follows a phased engineering roadmap — **All Phases Completed & Verified** ✅:
- **Phase 0:** Baseline & Design Freeze (Architecture spec, 12 ADRs, interactive prototype SPA) `COMPLETED` ✅
- **Phase 1:** Backend & Frontend Scaffolding (Spring Boot 3, Java 21, Vite/React, Docker Compose, Flyway) `COMPLETED` ✅
- **Phase 2:** Multi-tenant workspace management, RBAC, and RS256 JWT refresh token rotation `COMPLETED` ✅
- **Phase 2.5:** Federated Multi-Provider OAuth2 (GitHub & Google OAuth2, AES cookie state, account linking) `COMPLETED` ✅
- **Phase 3:** Issue aggregate, atomic monotonic issue numbering (`NT-101`), and optimistic locking `COMPLETED` ✅
- **Phase 4:** Validated issue workflow state machine (5-state FSM), comments & audit logging `COMPLETED` ✅
- **Phase 5:** End-to-end Issue Board UI with optimistic React updates and conflict rollback `COMPLETED` ✅
- **Phase 6:** In-app notifications & Transactional Outbox pattern with `SKIP LOCKED` worker `COMPLETED` ✅
- **Phase 7:** Search, filtering, and rich file attachments with magic-byte validation `COMPLETED` ✅
- **Phase 8:** Development Module & GitHub App Webhook Inbox with raw-byte HMAC filter & 2-phase claim `COMPLETED` ✅
- **Phase 9:** Automatic issue-key extraction, branch/commit/PR tracking & manual linking `COMPLETED` ✅
- **Phase 10:** CI/CD build & deployment telemetry pipeline tracking GitHub Actions workflows `COMPLETED` ✅
- **Phase 11:** ShedLock distributed locks, 10k seed runner, Prometheus/Grafana, and k6 benchmark suite `COMPLETED` ✅

---

## 🚀 Quickstart & Deployment Guide

NexTrack is fully containerized and production-ready. You can run the entire platform with a single command.

### 1. One-Click Containerized Production Deployment
```bash
# Build and run PostgreSQL, Backend, Frontend (Nginx), Prometheus, and Grafana
docker compose up -d --build
```
Once started:
- **Frontend SPA:** [http://localhost:3000](http://localhost:3000) (Proxies API requests through Nginx to backend)
- **Backend API & Actuator:** [http://localhost:8080](http://localhost:8080)
- **Prometheus Metrics:** [http://localhost:9090](http://localhost:9090)
- **Grafana Dashboard:** [http://localhost:3001](http://localhost:3001) (`admin` / `admin`)

### 2. Local Development Mode
```bash
# Start PostgreSQL database container
make db

# In terminal 1: Run Spring Boot backend (Flyway automatically migrates schema)
make backend

# In terminal 2: Run React Vite dev server
make frontend
```

### 3. High-Throughput Demo Data Seeder (10,000+ Issues)
Populate 10,000 issues, 10 users, 2 workspaces, 3 projects, 1,000 commits, 200 PRs, and 150 builds/deployments:
```bash
make seed
# Or run with Gradle argument:
cd backend && ./gradlew bootRun --args='--spring.profiles.active=local,seed'
```

### 4. Running the Automated Test Suite
```bash
# Run all 111 backend unit, architectural, and Testcontainers integration tests
make test
```

### 5. Running Load Benchmarks (k6)
```bash
./scripts/load-tests/run-benchmarks.sh
```

---

## 📄 License

This project is licensed under the MIT License.
