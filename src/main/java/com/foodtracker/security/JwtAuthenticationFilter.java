package com.foodtracker.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String HEADER_JWT_VERIFY_MS = "X-Jwt-Verify-Time-Ms";
    public static final String ATTR_JWT_VERIFY_NANOS = "tracker.jwtVerifyNanos";
    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtTokenService jwtTokenService;
    private final SecurityErrorWriter errorWriter;

    public JwtAuthenticationFilter(JwtTokenService jwtTokenService, SecurityErrorWriter errorWriter) {
        this.jwtTokenService = jwtTokenService;
        this.errorWriter = errorWriter;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || authHeader.isBlank()) {
            filterChain.doFilter(request, response);
            return;
        }

        if (!authHeader.startsWith(BEARER_PREFIX)) {
            SecurityContextHolder.clearContext();
            errorWriter.write(
                    request,
                    response,
                    401,
                    "AUTH_SCHEME_INVALID",
                    "Authorization header must use the Bearer scheme"
            );
            return;
        }

        String token = authHeader.substring(BEARER_PREFIX.length()).trim();
        try {
            JwtPrincipal principal = jwtTokenService.parseAndValidate(token);
            List<SimpleGrantedAuthority> authorities = principal.roles().stream()
                    .map(role -> new SimpleGrantedAuthority(role.name()))
                    .toList();

            UsernamePasswordAuthenticationToken authentication =
                    new UsernamePasswordAuthenticationToken(principal, null, authorities);
            authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));

            SecurityContextHolder.getContext().setAuthentication(authentication);
            request.setAttribute(ATTR_JWT_VERIFY_NANOS, principal.verifyTimeNanos());
            response.setHeader(HEADER_JWT_VERIFY_MS, String.format("%.3f", principal.verifyTimeMs()));

            filterChain.doFilter(request, response);
        } catch (ApiErrorException ex) {
            SecurityContextHolder.clearContext();
            errorWriter.write(request, response, ex.getStatus(), ex.getErrorCode(), ex.getMessage());
        }
    }
}
