package com.foodtracker.domain;

public enum DeliveryStatus {
    PREPARING,
    PICKED_UP,
    IN_TRANSIT,
    DELIVERED,
    DELAYED,
    CANCELLED;

    public static DeliveryStatus fromString(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String normalized = value.trim().toUpperCase();
        for (DeliveryStatus status : values()) {
            if (status.name().equals(normalized)) {
                return status;
            }
        }
        throw new IllegalArgumentException("Unsupported delivery status value");
    }
}
