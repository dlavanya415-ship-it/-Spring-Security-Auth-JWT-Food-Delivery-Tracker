package com.foodtracker.security;

import java.util.Arrays;
import java.util.Optional;

public enum Role {
    ROLE_CUSTOMER,
    ROLE_COURIER,
    ROLE_DISPATCHER,
    ROLE_ADMIN;

    public static Optional<Role> fromAuthority(String value) {
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        String normalized = value.trim();
        return Arrays.stream(values())
                .filter(role -> role.name().equals(normalized))
                .findFirst();
    }
}
