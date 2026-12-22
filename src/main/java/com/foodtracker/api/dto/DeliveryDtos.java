package com.foodtracker.api.dto;

import com.foodtracker.domain.DeliveryRecord;
import com.foodtracker.domain.DeliveryStatus;
import java.time.Instant;
import java.util.List;

public final class DeliveryDtos {

    private DeliveryDtos() {}

    public record DeliveryResponse(
            String id,
            String customerId,
            String courierId,
            String restaurant,
            String zone,
            DeliveryStatus status,
            int orderTotalCents,
            int etaMinutes,
            Instant updatedAt
    ) {
        public static DeliveryResponse from(DeliveryRecord record) {
            return new DeliveryResponse(
                    record.id(),
                    record.customerId(),
                    record.courierId(),
                    record.restaurant(),
                    record.zone(),
                    record.status(),
                    record.orderTotalCents(),
                    record.etaMinutes(),
                    record.updatedAt()
            );
        }
    }

    public record TimingSummary(
            double seedMs,
            double filterMs,
            double jwtVerifyMs,
            long seedBudgetMs,
            long filterBudgetMs,
            long jwtVerifyBudgetMs
    ) {}

    public record SanitizationSummary(
            String appliedQuery,
            int controlCharsRemoved,
            boolean pageClamped,
            boolean pageSizeClamped
    ) {}

    public record PagedDeliveryResponse(
            List<DeliveryResponse> items,
            int page,
            int pageSize,
            int totalMatches,
            int totalPages,
            String scopedAccess,
            SanitizationSummary sanitization,
            TimingSummary timings
    ) {}

    public record UpdateStatusRequest(
            String status
    ) {}

    public record LoginRequest(
            String username,
            String password
    ) {}

    public record LoginResponse(
            String accessToken,
            String tokenType,
            Instant issuedAt,
            Instant expiresAt,
            String subject,
            List<String> roles
    ) {}

    public record SecuritySummaryResponse(
            int datasetSize,
            int defaultPageSize,
            int maxPageSize,
            int maxQueryLength,
            String jwtIssuer,
            String jwtAudience,
            long jwtTtlSeconds,
            long jwtClockSkewSeconds,
            int minSecretBytes,
            String secretEnvVar,
            List<String> allowedRoles,
            String configSource,
            double lastSeedTimeMs,
            long seedBudgetMs,
            long filterBudgetMs,
            long jwtVerifyBudgetMs
    ) {}
}
