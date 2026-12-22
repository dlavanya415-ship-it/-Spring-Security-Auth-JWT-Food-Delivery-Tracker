package com.foodtracker.api;

import com.foodtracker.api.dto.DeliveryDtos.SecuritySummaryResponse;
import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.service.DeliveryRepository;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class AdminSecurityController {

    private final EffectiveTrackerConfig config;
    private final DeliveryRepository repository;

    public AdminSecurityController(EffectiveTrackerConfig config, DeliveryRepository repository) {
        this.config = config;
        this.repository = repository;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "datasetCount", repository.count()
        );
    }

    @GetMapping("/admin/security-summary")
    @PreAuthorize("hasRole('ADMIN')")
    public SecuritySummaryResponse securitySummary() {
        return new SecuritySummaryResponse(
                repository.count(),
                config.defaultPageSize(),
                config.maxPageSize(),
                config.maxQueryLength(),
                config.jwtIssuer(),
                config.jwtAudience(),
                config.jwtTtlSeconds(),
                config.jwtClockSkewSeconds(),
                config.minSecretBytes(),
                config.secretEnvVar(),
                config.allowedRoles().stream().sorted().toList(),
                config.configSource(),
                Math.round((repository.getLastSeedTimeNanos() / 1_000_000.0) * 1000.0) / 1000.0,
                config.seedBudgetMs(),
                config.filterBudgetMs(),
                config.jwtVerifyBudgetMs()
        );
    }
}
