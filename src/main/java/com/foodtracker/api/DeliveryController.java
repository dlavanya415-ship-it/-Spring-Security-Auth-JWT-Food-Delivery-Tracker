package com.foodtracker.api;

import com.foodtracker.api.dto.DeliveryDtos.DeliveryResponse;
import com.foodtracker.api.dto.DeliveryDtos.PagedDeliveryResponse;
import com.foodtracker.api.dto.DeliveryDtos.UpdateStatusRequest;
import com.foodtracker.security.JwtPrincipal;
import com.foodtracker.service.DeliveryService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/deliveries")
public class DeliveryController {

    private final DeliveryService deliveryService;

    public DeliveryController(DeliveryService deliveryService) {
        this.deliveryService = deliveryService;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('CUSTOMER', 'COURIER', 'DISPATCHER', 'ADMIN')")
    public ResponseEntity<PagedDeliveryResponse> listDeliveries(
            @AuthenticationPrincipal JwtPrincipal principal,
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "page", required = false) Integer page,
            @RequestParam(name = "pageSize", required = false) Integer pageSize,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "customerId", required = false) String customerId,
            @RequestParam(name = "courierId", required = false) String courierId
    ) {
        PagedDeliveryResponse response = deliveryService.listDeliveries(
                principal, query, page, pageSize, status, customerId, courierId
        );
        return ResponseEntity.ok()
                .header("X-Seed-Time-Ms", String.format("%.3f", response.timings().seedMs()))
                .header("X-Filter-Time-Ms", String.format("%.3f", response.timings().filterMs()))
                .header("X-Jwt-Verify-Time-Ms", String.format("%.3f", response.timings().jwtVerifyMs()))
                .body(response);
    }

    @GetMapping("/{deliveryId}")
    @PreAuthorize("hasAnyRole('CUSTOMER', 'COURIER', 'DISPATCHER', 'ADMIN')")
    public ResponseEntity<DeliveryResponse> getDeliveryById(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable("deliveryId") String deliveryId
    ) {
        DeliveryResponse response = deliveryService.getDeliveryById(principal, deliveryId);
        return ResponseEntity.ok()
                .header("X-Jwt-Verify-Time-Ms", String.format("%.3f", principal.verifyTimeMs()))
                .body(response);
    }

    @PatchMapping("/{deliveryId}/status")
    @PreAuthorize("hasAnyRole('COURIER', 'DISPATCHER', 'ADMIN')")
    public ResponseEntity<DeliveryResponse> updateStatus(
            @AuthenticationPrincipal JwtPrincipal principal,
            @PathVariable("deliveryId") String deliveryId,
            @RequestBody UpdateStatusRequest request
    ) {
        DeliveryResponse response = deliveryService.updateDeliveryStatus(principal, deliveryId, request.status());
        return ResponseEntity.ok()
                .header("X-Jwt-Verify-Time-Ms", String.format("%.3f", principal.verifyTimeMs()))
                .body(response);
    }
}
