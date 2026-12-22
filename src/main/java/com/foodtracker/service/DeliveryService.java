package com.foodtracker.service;

import com.foodtracker.api.dto.DeliveryDtos.DeliveryResponse;
import com.foodtracker.api.dto.DeliveryDtos.PagedDeliveryResponse;
import com.foodtracker.api.dto.DeliveryDtos.SanitizationSummary;
import com.foodtracker.api.dto.DeliveryDtos.TimingSummary;
import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.domain.DeliveryRecord;
import com.foodtracker.domain.DeliveryStatus;
import com.foodtracker.security.ApiErrorException;
import com.foodtracker.security.JwtPrincipal;
import com.foodtracker.security.Role;
import com.foodtracker.service.DeliveryRepository.FilterResult;
import com.foodtracker.service.InputValidationService.ValidatedQuery;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class DeliveryService {

    private final DeliveryRepository repository;
    private final InputValidationService validator;
    private final EffectiveTrackerConfig config;

    public DeliveryService(
            DeliveryRepository repository,
            InputValidationService validator,
            EffectiveTrackerConfig config
    ) {
        this.repository = repository;
        this.validator = validator;
        this.config = config;
    }

    public PagedDeliveryResponse listDeliveries(
            JwtPrincipal principal,
            String rawQuery,
            Integer rawPage,
            Integer rawPageSize,
            String rawStatus,
            String rawCustomerId,
            String rawCourierId
    ) {
        ValidatedQuery q = validator.validateDeliverySearch(
                rawQuery, rawPage, rawPageSize, rawStatus, rawCustomerId, rawCourierId
        );

        String scopedCustomerId = q.customerIdFilter();
        String scopedCourierId = q.courierIdFilter();
        String scopeDescription = "ALL_RECORDS";

        if (!principal.isPrivilegedOperator()) {
            if (principal.hasRole(Role.ROLE_CUSTOMER)) {
                if (principal.customerId() == null || principal.customerId().isBlank()) {
                    throw new ApiErrorException(403, "OWNERSHIP_CLAIM_MISSING", "Customer identity claim is required");
                }
                if (q.customerIdFilter() != null && !q.customerIdFilter().equals(principal.customerId())) {
                    // Explicitly reject horizontal IDOR override attempts rather than silently leaking data.
                    throw new ApiErrorException(403, "IDOR_FORBIDDEN", "Customers may only query their own deliveries");
                }
                scopedCustomerId = principal.customerId();
                scopeDescription = "CUSTOMER_SCOPED:" + scopedCustomerId;
            } else if (principal.hasRole(Role.ROLE_COURIER)) {
                if (principal.courierId() == null || principal.courierId().isBlank()) {
                    throw new ApiErrorException(403, "OWNERSHIP_CLAIM_MISSING", "Courier identity claim is required");
                }
                if (q.courierIdFilter() != null && !q.courierIdFilter().equals(principal.courierId())) {
                    throw new ApiErrorException(403, "IDOR_FORBIDDEN", "Couriers may only query their assigned deliveries");
                }
                scopedCourierId = principal.courierId();
                scopeDescription = "COURIER_SCOPED:" + scopedCourierId;
            } else {
                throw new ApiErrorException(403, "ACCESS_DENIED", "Role is not authorized to list deliveries");
            }
        }

        FilterResult result = repository.search(
                q.sanitizedQuery(),
                q.statusFilter(),
                scopedCustomerId,
                scopedCourierId,
                q.page(),
                q.pageSize()
        );

        List<DeliveryResponse> items = result.pageItems().stream()
                .map(DeliveryResponse::from)
                .toList();

        int totalPages = result.totalMatches() == 0
                ? 0
                : (int) Math.ceil((double) result.totalMatches() / q.pageSize());

        TimingSummary timings = new TimingSummary(
                nanosToMs(repository.getLastSeedTimeNanos()),
                nanosToMs(result.filterTimeNanos()),
                nanosToMs(principal.verifyTimeNanos()),
                config.seedBudgetMs(),
                config.filterBudgetMs(),
                config.jwtVerifyBudgetMs()
        );

        SanitizationSummary sanitization = new SanitizationSummary(
                q.sanitizedQuery(),
                q.controlCharsRemoved(),
                q.pageClamped(),
                q.pageSizeClamped()
        );

        return new PagedDeliveryResponse(
                items,
                q.page(),
                q.pageSize(),
                result.totalMatches(),
                totalPages,
                scopeDescription,
                sanitization,
                timings
        );
    }

    public DeliveryResponse getDeliveryById(JwtPrincipal principal, String rawDeliveryId) {
        String deliveryId = validator.validateDeliveryId(rawDeliveryId);
        DeliveryRecord record = repository.findById(deliveryId);
        if (record == null) {
            throw new ApiErrorException(404, "DELIVERY_NOT_FOUND", "Delivery record not found");
        }
        enforceReadOwnership(principal, record);
        return DeliveryResponse.from(record);
    }

    public DeliveryResponse updateDeliveryStatus(JwtPrincipal principal, String rawDeliveryId, String rawStatus) {
        String deliveryId = validator.validateDeliveryId(rawDeliveryId);
        String cleanStatus = validator.requireNonBlankField(rawStatus, "status", 32);
        DeliveryStatus nextStatus = DeliveryStatus.fromString(cleanStatus);

        DeliveryRecord existing = repository.findById(deliveryId);
        if (existing == null) {
            throw new ApiErrorException(404, "DELIVERY_NOT_FOUND", "Delivery record not found");
        }

        if (!principal.isPrivilegedOperator()) {
            if (!principal.hasRole(Role.ROLE_COURIER)) {
                throw new ApiErrorException(403, "ACCESS_DENIED", "Only couriers, dispatchers, or admins may update status");
            }
            if (principal.courierId() == null || !existing.courierId().equals(principal.courierId())) {
                throw new ApiErrorException(403, "IDOR_FORBIDDEN", "Couriers may only update deliveries assigned to them");
            }
        }

        DeliveryRecord updated = repository.updateStatus(deliveryId, nextStatus);
        return DeliveryResponse.from(updated);
    }

    private void enforceReadOwnership(JwtPrincipal principal, DeliveryRecord record) {
        if (principal.isPrivilegedOperator()) {
            return;
        }
        if (principal.hasRole(Role.ROLE_CUSTOMER)) {
            if (principal.customerId() == null || !record.customerId().equals(principal.customerId())) {
                throw new ApiErrorException(403, "IDOR_FORBIDDEN", "Customers cannot access another customer's delivery");
            }
            return;
        }
        if (principal.hasRole(Role.ROLE_COURIER)) {
            if (principal.courierId() == null || !record.courierId().equals(principal.courierId())) {
                throw new ApiErrorException(403, "IDOR_FORBIDDEN", "Couriers cannot access unassigned deliveries");
            }
            return;
        }
        throw new ApiErrorException(403, "ACCESS_DENIED", "Role is not authorized to read this delivery");
    }

    private double nanosToMs(long nanos) {
        return Math.round((nanos / 1_000_000.0) * 1000.0) / 1000.0;
    }
}
