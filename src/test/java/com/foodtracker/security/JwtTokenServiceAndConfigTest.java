package com.foodtracker.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.foodtracker.config.TrackerConfigLoader;
import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.config.TrackerProperties;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class JwtTokenServiceAndConfigTest {

    private EffectiveTrackerConfig config;
    private byte[] secretBytes;
    private JwtTokenService jwtTokenService;

    @BeforeEach
    void setUp() {
        TrackerProperties props = new TrackerProperties();
        TrackerConfigLoader loader = new TrackerConfigLoader();
        config = loader.effectiveTrackerConfig(props);

        // Generate a fresh 48-byte CSPRNG test key per run; zero hardcoded secrets.
        secretBytes = new byte[48];
        new SecureRandom().nextBytes(secretBytes);
        jwtTokenService = new JwtTokenService(secretBytes, config);
    }

    @Test
    void rejectsMissingOrShortSigningSecret() {
        assertThrows(IllegalStateException.class,
                () -> TrackerConfigLoader.validateSecret("", 32, "JWT_SIGNING_SECRET"));
        assertThrows(IllegalStateException.class,
                () -> TrackerConfigLoader.validateSecret("too-short-secret-16b", 32, "JWT_SIGNING_SECRET"));
    }

    @Test
    void verifiesValidTokenWithinTimingBudget() {
        JwtTokenService.IssuedToken issued = jwtTokenService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        );
        // Warm up once for realistic steady-state timing measurement
        jwtTokenService.parseAndValidate(issued.token());

        long start = System.nanoTime();
        JwtPrincipal principal = jwtTokenService.parseAndValidate(issued.token());
        double elapsedMs = (System.nanoTime() - start) / 1_000_000.0;

        assertEquals("alice.customer", principal.subject());
        assertEquals("CUST-0001", principal.customerId());
        assertTrue(principal.hasRole(Role.ROLE_CUSTOMER));
        assertTrue(elapsedMs < config.jwtVerifyBudgetMs(),
                () -> "JWT verify exceeded budget: " + elapsedMs + "ms > " + config.jwtVerifyBudgetMs() + "ms");
    }

    @Test
    void rejectsExpiredTokenPastClockSkew() {
        JwtTokenService.IssuedToken expired = jwtTokenService.issueTokenWithCustomLifetime(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null, -(config.jwtClockSkewSeconds() + 15)
        );
        ApiErrorException ex = assertThrows(ApiErrorException.class, () -> jwtTokenService.parseAndValidate(expired.token()));
        assertEquals(401, ex.getStatus());
        assertEquals("AUTH_TOKEN_EXPIRED", ex.getErrorCode());
    }

    @Test
    void rejectsTamperedPayloadAndSignature() {
        JwtTokenService.IssuedToken issued = jwtTokenService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        );
        String[] parts = issued.token().split("\\.");
        assertEquals(3, parts.length);

        String forgedPayloadJson = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8)
                .replace("ROLE_CUSTOMER", "ROLE_ADMIN");
        String forgedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(forgedPayloadJson.getBytes(StandardCharsets.UTF_8));
        String tamperedToken = parts[0] + "." + forgedPayload + "." + parts[2];

        ApiErrorException ex = assertThrows(ApiErrorException.class, () -> jwtTokenService.parseAndValidate(tamperedToken));
        assertEquals(401, ex.getStatus());
        assertEquals("AUTH_TOKEN_INVALID", ex.getErrorCode());
    }

    @Test
    void rejectsUnsignedAlgNoneToken() {
        String header = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String payload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"sub\":\"attacker\",\"iss\":\"food-delivery-tracker-auth\",\"aud\":\"food-delivery-tracker-api\",\"roles\":[\"ROLE_ADMIN\"]}"
                        .getBytes(StandardCharsets.UTF_8));
        String unsignedToken = header + "." + payload + ".";

        ApiErrorException ex = assertThrows(ApiErrorException.class, () -> jwtTokenService.parseAndValidate(unsignedToken));
        assertEquals(401, ex.getStatus());
    }

    @Test
    void rejectsWrongIssuerToken() {
        EffectiveTrackerConfig otherIssuerConfig = new EffectiveTrackerConfig(
                config.datasetSize(), config.datasetSeed(), config.defaultPageSize(), config.maxPageSize(),
                config.maxQueryLength(), config.seedBudgetMs(), config.filterBudgetMs(), config.jwtVerifyBudgetMs(),
                "untrusted-issuer", config.jwtAudience(), config.jwtTtlSeconds(), config.jwtClockSkewSeconds(),
                config.minSecretBytes(), config.secretEnvVar(), config.allowedRoles(), config.configSource()
        );
        JwtTokenService otherIssuerService = new JwtTokenService(secretBytes, otherIssuerConfig);
        String wrongIssuerToken = otherIssuerService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        ).token();

        ApiErrorException ex = assertThrows(ApiErrorException.class, () -> jwtTokenService.parseAndValidate(wrongIssuerToken));
        assertEquals(401, ex.getStatus());
    }
}
