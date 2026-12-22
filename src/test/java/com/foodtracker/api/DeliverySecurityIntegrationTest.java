package com.foodtracker.api;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.security.JwtTokenService;
import com.foodtracker.security.Role;
import com.foodtracker.service.DeliveryRepository;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class DeliverySecurityIntegrationTest {

    private static final String TEST_SECRET = generateEphemeralSecret();

    private static String generateEphemeralSecret() {
        byte[] bytes = new byte[48];
        new SecureRandom().nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    @DynamicPropertySource
    static void registerDynamicProperties(DynamicPropertyRegistry registry) {
        registry.add("tracker.jwt.signing-secret", () -> TEST_SECRET);
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtTokenService jwtTokenService;

    @Autowired
    private DeliveryRepository repository;

    @Autowired
    private EffectiveTrackerConfig config;

    @Test
    void seedsFortyThousandRecordsWithinTimingBudget() {
        assertEquals(40_000, repository.count());
        long nanos = repository.seedDeterministic(config.datasetSize(), config.datasetSeed());
        double ms = nanos / 1_000_000.0;
        assertTrue(ms < config.seedBudgetMs(),
                () -> "Seed exceeded budget: " + ms + "ms > " + config.seedBudgetMs() + "ms");
    }

    @Test
    void missingOrMalformedJwtReturnsStructured401WithoutStackTrace() throws Exception {
        MvcResult missing = mockMvc.perform(get("/api/v1/deliveries"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.errorCode").value("AUTH_REQUIRED"))
                .andExpect(jsonPath("$.requestId").isNotEmpty())
                .andReturn();
        assertNoStackTrace(missing.getResponse().getContentAsString());

        MvcResult malformed = mockMvc.perform(get("/api/v1/deliveries")
                        .header(HttpHeaders.AUTHORIZATION, "Basic dXNlcjpwYXNz"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_SCHEME_INVALID"))
                .andReturn();
        assertNoStackTrace(malformed.getResponse().getContentAsString());
    }

    @Test
    void expiredAndTamperedJwtReturn401() throws Exception {
        String expired = jwtTokenService.issueTokenWithCustomLifetime(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null, -120
        ).token();

        mockMvc.perform(get("/api/v1/deliveries")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + expired))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_TOKEN_EXPIRED"));

        String valid = jwtTokenService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        ).token();
        String tampered = valid.substring(0, valid.length() - 2) + "XX";

        mockMvc.perform(get("/api/v1/deliveries")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tampered))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH_TOKEN_INVALID"));
    }

    @Test
    void enforcesRoleBasedAccessControl() throws Exception {
        String customerToken = jwtTokenService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        ).token();

        mockMvc.perform(get("/api/v1/admin/security-summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));

        mockMvc.perform(patch("/api/v1/deliveries/DLV-000001/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"DELIVERED\"}"))
                .andExpect(status().isForbidden());

        String adminToken = jwtTokenService.issueToken(
                "root.admin", Set.of(Role.ROLE_ADMIN), null, null
        ).token();

        MvcResult adminRes = mockMvc.perform(get("/api/v1/admin/security-summary")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.datasetSize").value(40_000))
                .andExpect(jsonPath("$.secretEnvVar").value("JWT_SIGNING_SECRET"))
                .andReturn();
        assertTrue(!adminRes.getResponse().getContentAsString().contains(TEST_SECRET),
                "Signing secret must never appear in admin summary response");
    }

    @Test
    void preventsHorizontalIdorOnCustomerReads() throws Exception {
        String aliceToken = jwtTokenService.issueToken(
                "alice.customer", Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null
        ).token();

        // DLV-000001 belongs to CUST-0001
        mockMvc.perform(get("/api/v1/deliveries/DLV-000001")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerId").value("CUST-0001"));

        // DLV-000002 belongs to CUST-0002 -> must return 403 IDOR_FORBIDDEN
        mockMvc.perform(get("/api/v1/deliveries/DLV-000002")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("IDOR_FORBIDDEN"));

        // Filter override attempt via customerId query parameter -> must return 403
        mockMvc.perform(get("/api/v1/deliveries")
                        .param("customerId", "CUST-0002")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + aliceToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("IDOR_FORBIDDEN"));
    }

    @Test
    void validatesOversizedQueryStripsControlCharsAndClampsPaginationWithinBudget() throws Exception {
        String dispatcherToken = jwtTokenService.issueToken(
                "maya.dispatcher", Set.of(Role.ROLE_DISPATCHER), null, null
        ).token();

        String oversized = "a".repeat(config.maxQueryLength() + 10);
        MvcResult oversizedRes = mockMvc.perform(get("/api/v1/deliveries")
                        .param("q", oversized)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + dispatcherToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("INVALID_INPUT"))
                .andReturn();
        assertNoStackTrace(oversizedRes.getResponse().getContentAsString());

        MvcResult clampedRes = mockMvc.perform(get("/api/v1/deliveries")
                        .param("q", "Saffron\u0000\u0007")
                        .param("page", "-5")
                        .param("pageSize", "9999")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + dispatcherToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(config.maxPageSize()))
                .andExpect(jsonPath("$.items", hasSize(config.maxPageSize())))
                .andExpect(jsonPath("$.sanitization.appliedQuery").value("Saffron"))
                .andExpect(jsonPath("$.sanitization.controlCharsRemoved").value(2))
                .andExpect(jsonPath("$.sanitization.pageClamped").value(true))
                .andExpect(jsonPath("$.sanitization.pageSizeClamped").value(true))
                .andReturn();

        double filterMs = Double.parseDouble(clampedRes.getResponse().getHeader("X-Filter-Time-Ms"));
        double verifyMs = Double.parseDouble(clampedRes.getResponse().getHeader("X-Jwt-Verify-Time-Ms"));
        assertTrue(filterMs < config.filterBudgetMs(),
                () -> "Filter exceeded budget: " + filterMs + "ms > " + config.filterBudgetMs() + "ms");
        assertTrue(verifyMs < config.jwtVerifyBudgetMs(),
                () -> "JWT verify exceeded budget: " + verifyMs + "ms > " + config.jwtVerifyBudgetMs() + "ms");
    }

    @Test
    void rejectsUnknownJsonFieldsDuringDeserialization() throws Exception {
        String adminToken = jwtTokenService.issueToken(
                "root.admin", Set.of(Role.ROLE_ADMIN), null, null
        ).token();

        mockMvc.perform(patch("/api/v1/deliveries/DLV-000001/status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"IN_TRANSIT\",\"unexpectedField\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("MALFORMED_REQUEST_BODY"));
    }

    private void assertNoStackTrace(String body) {
        assertTrue(!body.contains("at com.foodtracker.") && !body.contains("Exception") && !body.contains("stackTrace"),
                "API error response must not leak stack traces or exception class names");
    }
}
