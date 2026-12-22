package com.foodtracker.service;

import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.domain.DeliveryStatus;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

@Service
public class InputValidationService {

    private static final Pattern CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}]+");
    private static final Pattern MULTI_SPACE = Pattern.compile("\\s{2,}");
    private static final Pattern DELIVERY_ID_PATTERN = Pattern.compile("^DLV-\\d{6}$");
    private static final Pattern ENTITY_ID_PATTERN = Pattern.compile("^[A-Z]{4}-\\d{4}$");

    private final EffectiveTrackerConfig config;

    public InputValidationService(EffectiveTrackerConfig config) {
        this.config = config;
    }

    public record ValidatedQuery(
            String sanitizedQuery,
            int controlCharsRemoved,
            int page,
            int pageSize,
            boolean pageClamped,
            boolean pageSizeClamped,
            DeliveryStatus statusFilter,
            String customerIdFilter,
            String courierIdFilter
    ) {}

    public ValidatedQuery validateDeliverySearch(
            String rawQuery,
            Integer rawPage,
            Integer rawPageSize,
            String rawStatus,
            String rawCustomerId,
            String rawCourierId
    ) {
        String sanitizedQuery = "";
        int controlCharsRemoved = 0;

        if (rawQuery != null) {
            if (rawQuery.length() > config.maxQueryLength()) {
                throw new IllegalArgumentException(
                        "Query exceeds maximum allowed length of " + config.maxQueryLength() + " characters"
                );
            }
            String withoutControls = CONTROL_CHARS.matcher(rawQuery).replaceAll("");
            controlCharsRemoved = rawQuery.length() - withoutControls.length();
            sanitizedQuery = MULTI_SPACE.matcher(withoutControls.trim()).replaceAll(" ");
        }

        int requestedPage = rawPage != null ? rawPage : 0;
        int clampedPage = Math.max(0, requestedPage);
        boolean pageClamped = requestedPage != clampedPage;

        int requestedSize = rawPageSize != null ? rawPageSize : config.defaultPageSize();
        int clampedSize = Math.max(1, Math.min(config.maxPageSize(), requestedSize));
        boolean pageSizeClamped = requestedSize != clampedSize;

        DeliveryStatus status = null;
        if (rawStatus != null && !rawStatus.isBlank()) {
            String cleanStatus = stripControlsAndTrim(rawStatus, 32);
            status = DeliveryStatus.fromString(cleanStatus);
        }

        String customerId = null;
        if (rawCustomerId != null && !rawCustomerId.isBlank()) {
            customerId = validateEntityId(rawCustomerId, "customerId");
        }

        String courierId = null;
        if (rawCourierId != null && !rawCourierId.isBlank()) {
            courierId = validateEntityId(rawCourierId, "courierId");
        }

        return new ValidatedQuery(
                sanitizedQuery,
                controlCharsRemoved,
                clampedPage,
                clampedSize,
                pageClamped,
                pageSizeClamped,
                status,
                customerId,
                courierId
        );
    }

    public String validateDeliveryId(String rawDeliveryId) {
        if (rawDeliveryId == null || rawDeliveryId.isBlank()) {
            throw new IllegalArgumentException("Delivery ID must not be blank");
        }
        String cleaned = stripControlsAndTrim(rawDeliveryId, 24);
        if (!DELIVERY_ID_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException("Delivery ID format must match DLV-000000");
        }
        return cleaned;
    }

    public String requireNonBlankField(String rawValue, String fieldName, int maxLength) {
        if (rawValue == null) {
            throw new IllegalArgumentException(fieldName + " is required");
        }
        if (rawValue.length() > maxLength) {
            throw new IllegalArgumentException(fieldName + " exceeds maximum length of " + maxLength);
        }
        String cleaned = CONTROL_CHARS.matcher(rawValue).replaceAll("").trim();
        if (cleaned.isEmpty()) {
            throw new IllegalArgumentException(fieldName + " must not be blank");
        }
        return cleaned;
    }

    private String validateEntityId(String rawId, String fieldName) {
        String cleaned = stripControlsAndTrim(rawId, 24).toUpperCase();
        if (!ENTITY_ID_PATTERN.matcher(cleaned).matches()) {
            throw new IllegalArgumentException(fieldName + " format is invalid");
        }
        return cleaned;
    }

    private String stripControlsAndTrim(String value, int maxLen) {
        if (value.length() > maxLen) {
            throw new IllegalArgumentException("Parameter exceeds maximum allowed length");
        }
        return CONTROL_CHARS.matcher(value).replaceAll("").trim();
    }
}
