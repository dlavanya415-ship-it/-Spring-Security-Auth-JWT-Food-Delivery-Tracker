package com.foodtracker.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.foodtracker.api.dto.ApiErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

@Component
public class SecurityErrorWriter {

    private final ObjectMapper objectMapper;

    public SecurityErrorWriter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void write(
            HttpServletRequest request,
            HttpServletResponse response,
            int status,
            String errorCode,
            String message
    ) throws IOException {
        if (response.isCommitted()) {
            return;
        }
        String requestId = resolveRequestId(request);
        ApiErrorResponse payload = new ApiErrorResponse(
                Instant.now(),
                status,
                errorCode,
                message,
                request.getRequestURI(),
                requestId,
                Map.of()
        );
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader("X-Request-Id", requestId);
        objectMapper.writeValue(response.getWriter(), payload);
    }

    private String resolveRequestId(HttpServletRequest request) {
        String existing = request.getHeader("X-Request-Id");
        if (existing != null && existing.matches("^[a-zA-Z0-9_-]{8,64}$")) {
            return existing;
        }
        return UUID.randomUUID().toString();
    }
}
