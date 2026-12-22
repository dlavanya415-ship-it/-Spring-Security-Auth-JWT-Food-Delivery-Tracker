package com.foodtracker.security;

import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.time.Instant;
import java.util.Collection;
import java.util.Date;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtTokenService {

    public static final String CLAIM_ROLES = "roles";
    public static final String CLAIM_CUSTOMER_ID = "customerId";
    public static final String CLAIM_COURIER_ID = "courierId";

    private final SecretKey signingKey;
    private final EffectiveTrackerConfig config;

    public JwtTokenService(byte[] validatedJwtSecretBytes, EffectiveTrackerConfig config) {
        this.signingKey = Keys.hmacShaKeyFor(validatedJwtSecretBytes);
        this.config = config;
    }

    public record IssuedToken(String token, Instant issuedAt, Instant expiresAt, String jti) {}

    public IssuedToken issueToken(String subject, Set<Role> roles, String customerId, String courierId) {
        return issueTokenWithCustomLifetime(subject, roles, customerId, courierId, config.jwtTtlSeconds());
    }

    public IssuedToken issueTokenWithCustomLifetime(
            String subject,
            Set<Role> roles,
            String customerId,
            String courierId,
            long ttlSeconds
    ) {
        if (subject == null || subject.isBlank()) {
            throw new IllegalArgumentException("JWT subject must not be blank");
        }
        if (roles == null || roles.isEmpty()) {
            throw new IllegalArgumentException("At least one role is required");
        }
        Instant now = Instant.now();
        Instant expiresAt = now.plusSeconds(ttlSeconds);
        String jti = UUID.randomUUID().toString();

        var builder = Jwts.builder()
                .id(jti)
                .issuer(config.jwtIssuer())
                .audience().add(config.jwtAudience()).and()
                .subject(subject.trim())
                .issuedAt(Date.from(now))
                .notBefore(Date.from(now.minusSeconds(1)))
                .expiration(Date.from(expiresAt))
                .claim(CLAIM_ROLES, roles.stream().map(Role::name).toList());

        if (customerId != null && !customerId.isBlank()) {
            builder.claim(CLAIM_CUSTOMER_ID, customerId.trim());
        }
        if (courierId != null && !courierId.isBlank()) {
            builder.claim(CLAIM_COURIER_ID, courierId.trim());
        }

        String token = builder.signWith(signingKey, Jwts.SIG.HS256).compact();
        return new IssuedToken(token, now, expiresAt, jti);
    }

    public JwtPrincipal parseAndValidate(String rawToken) {
        long startNanos = System.nanoTime();
        if (rawToken == null || rawToken.isBlank()) {
            throw new ApiErrorException(401, "AUTH_MISSING_TOKEN", "Authentication token is required");
        }
        String trimmed = rawToken.trim();
        if (trimmed.length() > 4096) {
            throw new ApiErrorException(401, "AUTH_TOKEN_INVALID", "Authentication token format is invalid");
        }

        try {
            Jws<Claims> parsed = Jwts.parser()
                    .verifyWith(signingKey)
                    .requireIssuer(config.jwtIssuer())
                    .requireAudience(config.jwtAudience())
                    .clockSkewSeconds(config.jwtClockSkewSeconds())
                    .build()
                    .parseSignedClaims(trimmed);

            // Enforce HS256 explicitly to eliminate algorithm confusion attacks.
            String algorithm = parsed.getHeader().getAlgorithm();
            if (!"HS256".equals(algorithm)) {
                throw new ApiErrorException(401, "AUTH_ALGORITHM_REJECTED", "Unsupported JWT signing algorithm");
            }

            Claims claims = parsed.getPayload();
            String subject = claims.getSubject();
            if (subject == null || subject.isBlank()) {
                throw new ApiErrorException(401, "AUTH_CLAIMS_INVALID", "Token subject claim is missing");
            }

            Set<Role> roles = extractAllowlistedRoles(claims.get(CLAIM_ROLES));
            if (roles.isEmpty()) {
                throw new ApiErrorException(401, "AUTH_CLAIMS_INVALID", "Token roles claim is missing or unrecognized");
            }

            String customerId = extractOptionalString(claims.get(CLAIM_CUSTOMER_ID));
            String courierId = extractOptionalString(claims.get(CLAIM_COURIER_ID));

            long elapsedNanos = System.nanoTime() - startNanos;
            return new JwtPrincipal(subject.trim(), Set.copyOf(roles), customerId, courierId, elapsedNanos);
        } catch (ExpiredJwtException ex) {
            throw new ApiErrorException(401, "AUTH_TOKEN_EXPIRED", "Authentication token has expired");
        } catch (ApiErrorException ex) {
            throw ex;
        } catch (JwtException | IllegalArgumentException ex) {
            throw new ApiErrorException(401, "AUTH_TOKEN_INVALID", "Authentication token could not be verified");
        }
    }

    private Set<Role> extractAllowlistedRoles(Object rawRoles) {
        if (!(rawRoles instanceof Collection<?> collection)) {
            return Set.of();
        }
        EnumSet<Role> parsed = EnumSet.noneOf(Role.class);
        for (Object item : collection) {
            if (item instanceof String roleStr) {
                Role.fromAuthority(roleStr)
                        .filter(role -> config.allowedRoles().contains(role.name()))
                        .ifPresent(parsed::add);
            }
        }
        return parsed;
    }

    private String extractOptionalString(Object value) {
        if (value instanceof String str && !str.isBlank()) {
            return str.trim();
        }
        return null;
    }

    public List<String> configuredRoles() {
        return config.allowedRoles().stream().sorted().toList();
    }
}
