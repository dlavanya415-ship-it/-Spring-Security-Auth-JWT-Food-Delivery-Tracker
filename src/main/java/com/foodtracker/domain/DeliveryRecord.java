package com.foodtracker.domain;

import java.time.Instant;

public record DeliveryRecord(
        String id,
        String customerId,
        String courierId,
        String restaurant,
        String zone,
        DeliveryStatus status,
        int orderTotalCents,
        int etaMinutes,
        Instant updatedAt,
        String searchIndex
) {
    public DeliveryRecord withStatus(DeliveryStatus newStatus, Instant updatedAt) {
        return new DeliveryRecord(
                id,
                customerId,
                courierId,
                restaurant,
                zone,
                newStatus,
                orderTotalCents,
                newStatus == DeliveryStatus.DELIVERED ? 0 : etaMinutes,
                updatedAt,
                searchIndex
        );
    }
}
