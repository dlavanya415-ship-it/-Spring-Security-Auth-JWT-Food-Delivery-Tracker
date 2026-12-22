# Level 20 Food Delivery Tracker — Spring Security Auth & JWT

A production-ready **Java 21 / Spring Boot 3.3.5 / Maven / JJWT 0.12.6** REST API securing a 40,000-record food delivery tracker with stateless HMAC-SHA256 JWT authentication, role-based access control (RBAC), horizontal IDOR ownership protection, strict input sanitization, structured JSON error responses without stack traces, and `System.nanoTime()` performance timing budgets.

This workspace also includes an interactive **React + Vite verification console** (`src/App.tsx`) for inspecting every Java file, testing real HS256 JWT signing/verification/tampering via the Web Crypto API, exploring the 40,000-record dataset with live RBAC and IDOR simulation, and running an interactive security assertion suite directly in the browser.

---

## 1. Quick Start (`run.sh`)

```bash
# Make executable (first time)
chmod +x run.sh

# Option A: Test, package, and run with your own signing secret (>= 32 bytes)
export JWT_SIGNING_SECRET="$(openssl rand -base64 48)"
./run.sh

# Option B: Local development with an ephemeral per-session secret
USE_EPHEMERAL_DEV_SECRET=true ./run.sh

# Option C: Run JUnit 5 suite only
./run.sh test

# Option D: Test and package JAR without starting the server
./run.sh package
```

To enable the optional local login endpoint (`POST /api/v1/auth/login`) for manual `curl` testing:

```bash
export DEV_LOGIN_ENABLED=true
export DEMO_AUTH_PASSWORD="replace-with-local-dev-password-12plus"
./run.sh
```

> **Note:** No signing secret or demo password is ever hardcoded in `application.properties`, `security-tracker.config.json`, `ci.yml`, or test code. Tests generate a fresh 48-byte `SecureRandom` secret per run.

---

## 2. Configuration Sources

Runtime settings are loaded from `src/main/resources/application.properties` and overridden by `config/security-tracker.config.json` (verified inside the working directory to prevent path traversal):

| Setting | Source Key (`security-tracker.config.json`) | Configured Value | Purpose |
| --- | --- | --- | --- |
| Dataset Size | `dataset.size` | `40000` | Deterministic seeded delivery records |
| Default Page Size | `pagination.defaultPageSize` | `25` | Applied when `pageSize` is omitted |
| Max Page Size | `pagination.maxPageSize` | `100` | Upper bound for pagination clamping |
| Max Query Length | `validation.maxQueryLength` | `120` | Rejects oversized `q` inputs with `400` |
| Seed Timing Budget | `timingBudgetsMs.seed` | `1500 ms` | Max allowed time to seed 40,000 records |
| Filter Timing Budget | `timingBudgetsMs.filter` | `150 ms` | Max allowed time to filter + paginate 40k |
| JWT Verify Budget | `timingBudgetsMs.jwtVerify` | `25 ms` | Max allowed time to verify HS256 JWT |
| JWT Issuer | `jwt.issuer` | `food-delivery-tracker-auth` | Required `iss` claim |
| JWT Audience | `jwt.audience` | `food-delivery-tracker-api` | Required `aud` claim |
| JWT TTL | `jwt.ttlSeconds` | `900 s` (15 min) | Short-lived access token lifetime |
| JWT Clock Skew | `jwt.clockSkewSeconds` | `30 s` | Bounded leeway for `exp` / `nbf` |
| Min Secret Size | `jwt.minSecretBytes` | `32 bytes` (256 bits) | Fail-fast startup check for HS256 |
| Signing Secret Env | `jwt.secretEnvVar` | `JWT_SIGNING_SECRET` | Environment variable name |

---

## 3. REST API & RBAC Matrix

| Method & Endpoint | Allowed Roles | Ownership / Scoping Rule |
| --- | --- | --- |
| `GET /api/v1/health` | Public | Returns `{ status: "UP", datasetCount: 40000 }` |
| `POST /api/v1/auth/login` | Public (env-gated) | Disabled unless `DEV_LOGIN_ENABLED=true` and `DEMO_AUTH_PASSWORD` (>= 12 chars) is set; BCrypt cost 12 |
| `GET /api/v1/deliveries` | `CUSTOMER`, `COURIER`, `DISPATCHER`, `ADMIN` | Customers scoped to their `customerId` claim (`403 IDOR_FORBIDDEN` if querying another); couriers scoped to `courierId`; dispatchers/admins see all |
| `GET /api/v1/deliveries/{id}` | `CUSTOMER`, `COURIER`, `DISPATCHER`, `ADMIN` | Rejects cross-customer and unassigned-courier reads with `403 IDOR_FORBIDDEN` |
| `PATCH /api/v1/deliveries/{id}/status` | `COURIER`, `DISPATCHER`, `ADMIN` | Customers rejected with `403`; couriers restricted to assigned deliveries; rejects unknown JSON properties |
| `GET /api/v1/admin/security-summary` | `ADMIN` | Returns non-secret config metadata, role list, dataset count, and budgets (never exposes secret) |

Every authenticated delivery response includes `System.nanoTime()` timing headers:
- `X-Seed-Time-Ms`
- `X-Filter-Time-Ms`
- `X-Jwt-Verify-Time-Ms`

---

## 4. Measured Timings & Budgets

Java 21 / Maven are not installed inside the generator sandbox, so JVM measurements are intentionally **not fabricated** below. Run `./run.sh test` on any Java 21 + Maven host (or push to GitHub Actions) to capture authoritative JVM `System.nanoTime()` timings from `target/surefire-reports/`.

| Operation | Configured Budget | JVM Measurement (`System.nanoTime()`) | How to Measure |
| --- | --- | --- | --- |
| Seed 40,000 records | `< 1500 ms` | Run `./run.sh test` | `DeliverySecurityIntegrationTest#seedsFortyThousandRecordsWithinTimingBudget` |
| Filter + paginate 40,000 records | `< 150 ms` | Run `./run.sh test` | `X-Filter-Time-Ms` header assertion |
| HS256 JWT verify & claim validation | `< 25 ms` | Run `./run.sh test` | `JwtTokenServiceAndConfigTest#verifiesValidTokenWithinTimingBudget` |

---

## 5. Security Check Report

- **Secret hygiene:** `JWT_SIGNING_SECRET` is loaded strictly from the environment via `application.properties` (`${JWT_SIGNING_SECRET:}`) and validated at boot for a minimum of 32 UTF-8 bytes. Missing or short secrets fail fast before Tomcat binds port 8080. Zero secrets are hardcoded in source files, tests, CI YAML, or admin summary responses.
- **Claim validation & algorithm pinning:** `JwtTokenService` verifies HMAC-SHA256 signatures using JJWT 0.12.6 `Keys.hmacShaKeyFor(...)`, enforces `header.alg == "HS256"` (blocking `alg: none` and algorithm confusion), requires exact `iss` and `aud`, validates `exp`/`nbf` with bounded 30-second clock skew, requires non-blank `sub`, and allowlists `roles` against configured `Role` enum values.
- **IDOR protection:** Customer list queries and single-record reads verify the authenticated `JwtPrincipal.customerId()` claim. Attempts to request another customer's `DLV-XXXXXX` record or pass `?customerId=CUST-XXXX` for a different tenant fail closed with `403 IDOR_FORBIDDEN`. Couriers are similarly restricted to their assigned `courierId`.
- **Safe deserialization:** `spring.jackson.deserialization.fail-on-unknown-properties=true` and `TrackerConfigLoader`'s dedicated `ObjectMapper` both reject unexpected fields. Default typing is never enabled. All domain DTOs are immutable Java 21 `record` types.
- **Input validation:** `InputValidationService` rejects queries exceeding `maxQueryLength` (`120`), strips ASCII control characters (`[\p{Cntrl}]+`), normalizes whitespace, validates `DLV-\d{6}` / `[A-Z]{4}-\d{4}` formats, allowlists `DeliveryStatus`, and clamps `page` (`>= 0`) and `pageSize` (`1..100`) while reporting clamping flags.
- **Structured error sanitization:** `GlobalApiExceptionHandler` and `SecurityErrorWriter` emit uniform JSON (`timestamp`, `status`, `errorCode`, `message`, `path`, `requestId`, `details`) for `400`, `401`, `403`, `405`, and `500`. `server.error.include-stacktrace=never` ensures stack traces, exception class names, and internals are never returned.
- **Stateless session & HTTP headers:** `SessionCreationPolicy.STATELESS`, deny-by-default `.anyRequest().denyAll()`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, and `X-Frame-Options: DENY`.
- **Path confinement:** `TrackerConfigLoader` normalizes the external JSON config path against the working directory base path and rejects any path traversal attempt.

---

## 6. Design Notes & Trade-offs

- **HS256 vs RS256/EdDSA:** HS256 keeps single-service deployment simple and ultra-fast (sub-millisecond verification). For multi-service architectures where downstream verifiers should not possess signing rights, migrating to asymmetric RS256/ES256 with a JWKS endpoint is the recommended next step.
- **In-memory 40,000-record dataset with `ReentrantReadWriteLock`:** Enables deterministic seeding, zero external DB setup for unit/CI testing, and thread-safe concurrent reads with `O(1)` ID lookup (`HashMap`) and linear pre-indexed substring search (`searchIndex`). At >250k records or multi-instance horizontal scaling, replace `DeliveryRepository` with PostgreSQL + parameterized SQL/FTS indexes.
- **Stateless JWT without server-side revocation list:** Maximizes read throughput and eliminates shared session storage at the trade-off that compromised tokens remain valid until `exp` (mitigated via short 15-minute TTL). High-security deployments can add a Redis-backed `jti` denylist for immediate revocation.
- **Clamping pagination vs rejecting out-of-bounds `pageSize`:** Clamping `page` and `pageSize` improves client ergonomics while protecting memory/CPU bounds; clamping events are surfaced explicitly in the `sanitization` response object so callers know limits were enforced. Oversized text queries are strictly rejected (`400`) rather than truncated so filters never silently change meaning.
- **Dev login endpoint gating:** `POST /api/v1/auth/login` defaults to `false` (`403 AUTH_LOGIN_DISABLED`) so production deployments cannot accidentally expose static credentials. Production environments should pair this service with an external OIDC/OAuth2 identity provider.
