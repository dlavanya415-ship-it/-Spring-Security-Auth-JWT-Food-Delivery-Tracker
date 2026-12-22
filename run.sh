#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-all}"
APP_JAR="target/food-delivery-tracker-security-1.0.0.jar"
MIN_SECRET_BYTES=32

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: required command '$1' was not found in PATH." >&2
    exit 1
  fi
}

check_java_version() {
  require_cmd java
  local version
  version="$(java -version 2>&1 | awk -F '"' '/version/ {print $2}')"
  local major="${version%%.*}"
  if [[ "$major" -lt 21 ]]; then
    echo "Error: Java 21+ is required (found $version)." >&2
    exit 1
  fi
}

ensure_signing_secret() {
  if [[ -z "${JWT_SIGNING_SECRET:-}" ]]; then
    if [[ "$MODE" == "test" || "$MODE" == "package" ]]; then
      return 0
    fi
    if [[ "${USE_EPHEMERAL_DEV_SECRET:-false}" == "true" ]]; then
      require_cmd openssl
      export JWT_SIGNING_SECRET
      JWT_SIGNING_SECRET="$(openssl rand -base64 48)"
      echo "Info: generated ephemeral JWT_SIGNING_SECRET for local dev session."
    else
      echo "Error: JWT_SIGNING_SECRET must be set (min ${MIN_SECRET_BYTES} UTF-8 bytes)." >&2
      echo "Export JWT_SIGNING_SECRET or run: USE_EPHEMERAL_DEV_SECRET=true ./run.sh" >&2
      exit 1
    fi
  fi

  local secret_len
  secret_len="$(printf '%s' "$JWT_SIGNING_SECRET" | wc -c | tr -d ' ')"
  if [[ "$secret_len" -lt "$MIN_SECRET_BYTES" ]]; then
    echo "Error: JWT_SIGNING_SECRET is ${secret_len} bytes; minimum required is ${MIN_SECRET_BYTES} bytes." >&2
    exit 1
  fi
}

check_java_version
require_cmd mvn

case "$MODE" in
  test)
    echo "==> Running JUnit 5 test suite (40,000-record seed, JWT, RBAC, IDOR, validation)..."
    mvn -B test
    ;;
  package)
    echo "==> Running tests and packaging executable JAR..."
    mvn -B test package
    ;;
  all|run)
    ensure_signing_secret
    echo "==> Step 1/3: Running JUnit 5 tests..."
    mvn -B test
    echo "==> Step 2/3: Packaging Spring Boot JAR..."
    mvn -B package -DskipTests
    echo "==> Step 3/3: Starting Food Delivery Tracker Auth & JWT service..."
    exec java -jar "$APP_JAR"
    ;;
  *)
    echo "Usage: ./run.sh [all|test|package]" >&2
    exit 1
    ;;
esac
