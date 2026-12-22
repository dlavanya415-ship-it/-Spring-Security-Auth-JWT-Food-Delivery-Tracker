package com.foodtracker.config;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class TrackerConfigLoader {

    public record EffectiveTrackerConfig(
            int datasetSize,
            long datasetSeed,
            int defaultPageSize,
            int maxPageSize,
            int maxQueryLength,
            long seedBudgetMs,
            long filterBudgetMs,
            long jwtVerifyBudgetMs,
            String jwtIssuer,
            String jwtAudience,
            long jwtTtlSeconds,
            long jwtClockSkewSeconds,
            int minSecretBytes,
            String secretEnvVar,
            Set<String> allowedRoles,
            String configSource
    ) {
        public void validate() {
            if (datasetSize < 1 || datasetSize > 500_000) {
                throw new IllegalStateException("datasetSize must be between 1 and 500000");
            }
            if (defaultPageSize < 1 || maxPageSize < defaultPageSize || maxPageSize > 1000) {
                throw new IllegalStateException("Invalid pagination limits: require 1 <= defaultPageSize <= maxPageSize <= 1000");
            }
            if (maxQueryLength < 8 || maxQueryLength > 512) {
                throw new IllegalStateException("maxQueryLength must be between 8 and 512");
            }
            if (seedBudgetMs <= 0 || filterBudgetMs <= 0 || jwtVerifyBudgetMs <= 0) {
                throw new IllegalStateException("All timing budgets must be positive milliseconds");
            }
            if (jwtIssuer == null || jwtIssuer.isBlank()) {
                throw new IllegalStateException("jwtIssuer must not be blank");
            }
            if (jwtAudience == null || jwtAudience.isBlank()) {
                throw new IllegalStateException("jwtAudience must not be blank");
            }
            if (jwtTtlSeconds < 30 || jwtTtlSeconds > 86_400) {
                throw new IllegalStateException("jwtTtlSeconds must be between 30 and 86400");
            }
            if (jwtClockSkewSeconds < 0 || jwtClockSkewSeconds > 300) {
                throw new IllegalStateException("jwtClockSkewSeconds must be between 0 and 300");
            }
            if (minSecretBytes < 32) {
                throw new IllegalStateException("minSecretBytes must be at least 32 bytes (256 bits) for HS256");
            }
            if (allowedRoles == null || allowedRoles.isEmpty()) {
                throw new IllegalStateException("allowedRoles must not be empty");
            }
        }
    }

    private record JsonConfigFile(
            DatasetSection dataset,
            PaginationSection pagination,
            ValidationSection validation,
            TimingBudgetsSection timingBudgets,
            JwtSection jwt,
            List<String> roles
    ) {}

    private record DatasetSection(Integer size, Long seed) {}
    private record PaginationSection(Integer defaultPageSize, Integer maxPageSize) {}
    private record ValidationSection(Integer maxQueryLength) {}
    private record TimingBudgetsSection(Long seed, Long filter, Long jwtVerify) {}
    private record JwtSection(
            String issuer,
            String audience,
            Long ttlSeconds,
            Long clockSkewSeconds,
            Integer minSecretBytes,
            String secretEnvVar
    ) {}

    @Bean
    public EffectiveTrackerConfig effectiveTrackerConfig(TrackerProperties props) {
        String configuredPath = props.getConfig().getJsonPath();
        JsonConfigFile json = loadJsonIfPresent(configuredPath);

        String source = json != null ? "application.properties + " + configuredPath : "application.properties";

        int datasetSize = json != null && json.dataset() != null && json.dataset().size() != null
                ? json.dataset().size() : props.getDataset().getSize();
        long datasetSeed = json != null && json.dataset() != null && json.dataset().seed() != null
                ? json.dataset().seed() : props.getDataset().getSeed();
        int defaultPageSize = json != null && json.pagination() != null && json.pagination().defaultPageSize() != null
                ? json.pagination().defaultPageSize() : props.getPagination().getDefaultPageSize();
        int maxPageSize = json != null && json.pagination() != null && json.pagination().maxPageSize() != null
                ? json.pagination().maxPageSize() : props.getPagination().getMaxPageSize();
        int maxQueryLength = json != null && json.validation() != null && json.validation().maxQueryLength() != null
                ? json.validation().maxQueryLength() : props.getValidation().getMaxQueryLength();
        long seedBudgetMs = json != null && json.timingBudgets() != null && json.timingBudgets().seed() != null
                ? json.timingBudgets().seed() : props.getTimingBudgets().getSeedMs();
        long filterBudgetMs = json != null && json.timingBudgets() != null && json.timingBudgets().filter() != null
                ? json.timingBudgets().filter() : props.getTimingBudgets().getFilterMs();
        long jwtVerifyBudgetMs = json != null && json.timingBudgets() != null && json.timingBudgets().jwtVerify() != null
                ? json.timingBudgets().jwtVerify() : props.getTimingBudgets().getJwtVerifyMs();
        String jwtIssuer = json != null && json.jwt() != null && json.jwt().issuer() != null
                ? json.jwt().issuer() : props.getJwt().getIssuer();
        String jwtAudience = json != null && json.jwt() != null && json.jwt().audience() != null
                ? json.jwt().audience() : props.getJwt().getAudience();
        long jwtTtlSeconds = json != null && json.jwt() != null && json.jwt().ttlSeconds() != null
                ? json.jwt().ttlSeconds() : props.getJwt().getTtlSeconds();
        long jwtClockSkewSeconds = json != null && json.jwt() != null && json.jwt().clockSkewSeconds() != null
                ? json.jwt().clockSkewSeconds() : props.getJwt().getClockSkewSeconds();
        int minSecretBytes = json != null && json.jwt() != null && json.jwt().minSecretBytes() != null
                ? json.jwt().minSecretBytes() : props.getJwt().getMinSecretBytes();
        String secretEnvVar = json != null && json.jwt() != null && json.jwt().secretEnvVar() != null
                ? json.jwt().secretEnvVar() : "JWT_SIGNING_SECRET";

        Set<String> allowedRoles = json != null && json.roles() != null && !json.roles().isEmpty()
                ? Set.copyOf(json.roles())
                : Set.of("ROLE_CUSTOMER", "ROLE_COURIER", "ROLE_DISPATCHER", "ROLE_ADMIN");

        EffectiveTrackerConfig effective = new EffectiveTrackerConfig(
                datasetSize,
                datasetSeed,
                defaultPageSize,
                maxPageSize,
                maxQueryLength,
                seedBudgetMs,
                filterBudgetMs,
                jwtVerifyBudgetMs,
                jwtIssuer,
                jwtAudience,
                jwtTtlSeconds,
                jwtClockSkewSeconds,
                minSecretBytes,
                secretEnvVar,
                allowedRoles,
                source
        );
        effective.validate();
        return effective;
    }

    @Bean
    public byte[] validatedJwtSecretBytes(TrackerProperties props, EffectiveTrackerConfig config) {
        String rawSecret = props.getJwt().getSigningSecret();
        if (rawSecret == null || rawSecret.isBlank()) {
            String envValue = System.getenv(config.secretEnvVar());
            rawSecret = envValue != null ? envValue : "";
        }
        return validateSecret(rawSecret, config.minSecretBytes(), config.secretEnvVar());
    }

    public static byte[] validateSecret(String secret, int minSecretBytes, String envVarName) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(
                    "Missing JWT signing secret. Set environment variable " + envVarName + " with at least " + minSecretBytes + " UTF-8 bytes."
            );
        }
        byte[] secretBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < minSecretBytes) {
            throw new IllegalStateException(
                    "JWT signing secret in " + envVarName + " is too short (" + secretBytes.length + " bytes). Minimum required: " + minSecretBytes + " bytes."
            );
        }
        return secretBytes;
    }

    private JsonConfigFile loadJsonIfPresent(String configuredPath) {
        if (configuredPath == null || configuredPath.isBlank()) {
            return null;
        }
        // Restrict external JSON config path inside the working directory to prevent path traversal.
        Path baseDir = Path.of(".").toAbsolutePath().normalize();
        Path resolved = baseDir.resolve(configuredPath).normalize();
        if (!resolved.startsWith(baseDir)) {
            throw new IllegalStateException("External config path escapes application base directory");
        }
        if (!Files.exists(resolved)) {
            return null;
        }
        ObjectMapper safeMapper = new ObjectMapper()
                .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, true);
        try {
            return safeMapper.readValue(resolved.toFile(), JsonConfigFile.class);
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to parse security tracker config JSON", ex);
        }
    }
}
