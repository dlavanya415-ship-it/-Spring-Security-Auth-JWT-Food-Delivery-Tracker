package com.foodtracker.security;

import java.util.Set;

public record JwtPrincipal(
        String subject,
        Set<Role> roles,
        String customerId,
        String courierId,
        long verifyTimeNanos
) {
    public boolean hasRole(Role role) {
        return roles != null && roles.contains(role);
    }

    public boolean isPrivilegedOperator() {
        return hasRole(Role.ROLE_DISPATCHER) || hasRole(Role.ROLE_ADMIN);
    }

    public double verifyTimeMs() {
        return verifyTimeNanos / 1_000_000.0;
    }
}
