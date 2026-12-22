package com.foodtracker.service;

import com.foodtracker.config.TrackerConfigLoader.EffectiveTrackerConfig;
import com.foodtracker.domain.DeliveryRecord;
import com.foodtracker.domain.DeliveryStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.locks.ReentrantReadWriteLock;
import org.springframework.stereotype.Repository;

@Repository
public class DeliveryRepository {

    private static final String[] RESTAURANTS = {
            "Saffron Kitchen", "Harbor Noodle House", "Oakwood Grill", "Bento Express",
            "Cedar Pizza Co.", "Market Taco Stand", "Green Leaf Bowls", "Riverfront Dumplings",
            "Brick Oven Bakery", "Lotus Curry Room", "Pier Fish Bar", "Mesa Grill"
    };

    private static final String[] ZONES = {
            "Northgate", "Downtown", "Harborfront", "Midtown",
            "Eastside", "Westend", "University", "Southpark"
    };

    private static final DeliveryStatus[] STATUSES = DeliveryStatus.values();

    private final EffectiveTrackerConfig config;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private final List<DeliveryRecord> records = new ArrayList<>();
    private final Map<String, Integer> indexById = new HashMap<>();
    private volatile long lastSeedTimeNanos;

    public DeliveryRepository(EffectiveTrackerConfig config) {
        this.config = config;
        seedDeterministic(config.datasetSize(), config.datasetSeed());
    }

    public long seedDeterministic(int count, long seed) {
        long startNanos = System.nanoTime();
        Random rng = new Random(seed);
        Instant baseTime = Instant.parse("2026-12-22T12:00:00Z");

        List<DeliveryRecord> nextRecords = new ArrayList<>(count);
        Map<String, Integer> nextIndex = new HashMap<>(count * 2);

        for (int i = 0; i < count; i++) {
            String id = String.format("DLV-%06d", i + 1);
            String customerId = String.format("CUST-%04d", (i % 500) + 1);
            String courierId = String.format("COUR-%04d", (i % 120) + 1);
            String restaurant = RESTAURANTS[rng.nextInt(RESTAURANTS.length)];
            String zone = ZONES[rng.nextInt(ZONES.length)];
            DeliveryStatus status = STATUSES[rng.nextInt(STATUSES.length)];
            int orderTotalCents = 1200 + rng.nextInt(9800);
            int etaMinutes = status == DeliveryStatus.DELIVERED || status == DeliveryStatus.CANCELLED
                    ? 0 : 8 + rng.nextInt(45);
            Instant updatedAt = baseTime.minusSeconds((long) rng.nextInt(86_400));
            String searchIndex = (id + " " + customerId + " " + courierId + " " + restaurant + " " + zone + " " + status.name())
                    .toLowerCase(Locale.ROOT);

            nextRecords.add(new DeliveryRecord(
                    id, customerId, courierId, restaurant, zone, status, orderTotalCents, etaMinutes, updatedAt, searchIndex
            ));
            nextIndex.put(id, i);
        }

        lock.writeLock().lock();
        try {
            records.clear();
            records.addAll(nextRecords);
            indexById.clear();
            indexById.putAll(nextIndex);
            lastSeedTimeNanos = System.nanoTime() - startNanos;
        } finally {
            lock.writeLock().unlock();
        }
        return lastSeedTimeNanos;
    }

    public int count() {
        lock.readLock().lock();
        try {
            return records.size();
        } finally {
            lock.readLock().unlock();
        }
    }

    public long getLastSeedTimeNanos() {
        return lastSeedTimeNanos;
    }

    public DeliveryRecord findById(String deliveryId) {
        lock.readLock().lock();
        try {
            Integer idx = indexById.get(deliveryId);
            return idx != null ? records.get(idx) : null;
        } finally {
            lock.readLock().unlock();
        }
    }

    public record FilterResult(
            List<DeliveryRecord> pageItems,
            int totalMatches,
            long filterTimeNanos
    ) {}

    public FilterResult search(
            String normalizedQuery,
            DeliveryStatus statusFilter,
            String scopedCustomerId,
            String scopedCourierId,
            int page,
            int pageSize
    ) {
        long startNanos = System.nanoTime();
        String needle = normalizedQuery == null ? "" : normalizedQuery.toLowerCase(Locale.ROOT);
        int offset = Math.multiplyExact(page, pageSize);

        List<DeliveryRecord> pageItems = new ArrayList<>(pageSize);
        int totalMatches = 0;

        lock.readLock().lock();
        try {
            for (DeliveryRecord record : records) {
                if (scopedCustomerId != null && !record.customerId().equals(scopedCustomerId)) {
                    continue;
                }
                if (scopedCourierId != null && !record.courierId().equals(scopedCourierId)) {
                    continue;
                }
                if (statusFilter != null && record.status() != statusFilter) {
                    continue;
                }
                if (!needle.isEmpty() && !record.searchIndex().contains(needle)) {
                    continue;
                }
                if (totalMatches >= offset && pageItems.size() < pageSize) {
                    pageItems.add(record);
                }
                totalMatches++;
            }
        } finally {
            lock.readLock().unlock();
        }

        long elapsedNanos = System.nanoTime() - startNanos;
        return new FilterResult(pageItems, totalMatches, elapsedNanos);
    }

    public DeliveryRecord updateStatus(String deliveryId, DeliveryStatus newStatus) {
        lock.writeLock().lock();
        try {
            Integer idx = indexById.get(deliveryId);
            if (idx == null) {
                return null;
            }
            DeliveryRecord updated = records.get(idx).withStatus(newStatus, Instant.now());
            records.set(idx, updated);
            return updated;
        } finally {
            lock.writeLock().unlock();
        }
    }
}
