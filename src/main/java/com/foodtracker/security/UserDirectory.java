package com.foodtracker.security;

import com.foodtracker.config.TrackerProperties;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class UserDirectory {

    public record UserAccount(
            String username,
            String passwordHash,
            Set<Role> roles,
            String customerId,
            String courierId
    ) {}

    private final Map<String, UserAccount> accounts;

    public UserDirectory(TrackerProperties props, PasswordEncoder passwordEncoder) {
        String configuredPassword = props.getAuth().getDemoPassword();
        if (!props.getAuth().isDevLoginEnabled() || configuredPassword == null || configuredPassword.length() < 12) {
            this.accounts = Map.of();
            return;
        }
        String hash = passwordEncoder.encode(configuredPassword);
        this.accounts = Map.of(
                "alice.customer", new UserAccount("alice.customer", hash, Set.of(Role.ROLE_CUSTOMER), "CUST-0001", null),
                "bob.customer", new UserAccount("bob.customer", hash, Set.of(Role.ROLE_CUSTOMER), "CUST-0002", null),
                "sam.courier", new UserAccount("sam.courier", hash, Set.of(Role.ROLE_COURIER), null, "COUR-0001"),
                "maya.dispatcher", new UserAccount("maya.dispatcher", hash, Set.of(Role.ROLE_DISPATCHER), null, null),
                "root.admin", new UserAccount("root.admin", hash, Set.of(Role.ROLE_ADMIN), null, null)
        );
    }

    public Optional<UserAccount> findByUsername(String username) {
        if (username == null || username.isBlank()) {
            return Optional.empty();
        }
        return Optional.ofNullable(accounts.get(username.trim().toLowerCase()));
    }
}
