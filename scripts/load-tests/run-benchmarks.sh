#!/usr/bin/env bash
# ==============================================================================
# NexTrack Phase 11: Repeatable k6 Benchmark Execution Script
# ==============================================================================
set -euo pipefail

API_BASE_URL="${API_BASE_URL:-http://localhost:8080}"
PROJECT_ID="${PROJECT_ID:-}"
AUTH_TOKEN="${AUTH_TOKEN:-}"
WEBHOOK_SECRET="${WEBHOOK_SECRET:-dev_webhook_secret_key_1234567890}"

echo "========================================================"
echo " NexTrack Phase 11 Performance Benchmark Suite"
echo " Target API: ${API_BASE_URL}"
echo "========================================================"

run_k6() {
  local script_file="$1"
  shift
  if command -v k6 &> /dev/null; then
    k6 run "$@" "$script_file"
  elif command -v docker &> /dev/null; then
    docker run --rm -i --net=host \
      -v "$(pwd)/scripts/load-tests:/scripts:ro" \
      grafana/k6:latest run "$@" "/scripts/$(basename "$script_file")"
  else
    echo "Error: Neither k6 nor docker is installed on this system." >&2
    exit 1
  fi
}

echo ""
echo "[1/2] Running Webhook Ingestion Load Benchmark (Target: < 30ms p95)..."
run_k6 "scripts/load-tests/webhook-ingestion.js" \
  -e API_BASE_URL="${API_BASE_URL}" \
  -e WEBHOOK_SECRET="${WEBHOOK_SECRET}"

if [ -n "${PROJECT_ID}" ] && [ -n "${AUTH_TOKEN}" ]; then
  echo ""
  echo "[2/2] Running Board Listing Load Benchmark on 10k Issues (Target: < 200ms p95)..."
  run_k6 "scripts/load-tests/board-listing.js" \
    -e API_BASE_URL="${API_BASE_URL}" \
    -e PROJECT_ID="${PROJECT_ID}" \
    -e AUTH_TOKEN="${AUTH_TOKEN}"
else
  echo ""
  echo "[2/2] Skipping Board Listing Benchmark: PROJECT_ID and AUTH_TOKEN not set."
  echo "      Run with: PROJECT_ID=<uuid> AUTH_TOKEN=<jwt> ./scripts/load-tests/run-benchmarks.sh"
fi

echo ""
echo "========================================================"
echo " Benchmarks Completed Successfully!"
echo "========================================================"
