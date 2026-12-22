package com.foodtracker.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tracker")
public class TrackerProperties {

    private final Config config = new Config();
    private final Dataset dataset = new Dataset();
    private final Pagination pagination = new Pagination();
    private final Validation validation = new Validation();
    private final TimingBudgets timingBudgets = new TimingBudgets();
    private final Jwt jwt = new Jwt();
    private final Auth auth = new Auth();

    public Config getConfig() {
        return config;
    }

    public Dataset getDataset() {
        return dataset;
    }

    public Pagination getPagination() {
        return pagination;
    }

    public Validation getValidation() {
        return validation;
    }

    public TimingBudgets getTimingBudgets() {
        return timingBudgets;
    }

    public Jwt getJwt() {
        return jwt;
    }

    public Auth getAuth() {
        return auth;
    }

    public static class Config {
        private String jsonPath = "config/security-tracker.config.json";

        public String getJsonPath() {
            return jsonPath;
        }

        public void setJsonPath(String jsonPath) {
            this.jsonPath = jsonPath;
        }
    }

    public static class Dataset {
        private int size = 40_000;
        private long seed = 20261222L;

        public int getSize() {
            return size;
        }

        public void setSize(int size) {
            this.size = size;
        }

        public long getSeed() {
            return seed;
        }

        public void setSeed(long seed) {
            this.seed = seed;
        }
    }

    public static class Pagination {
        private int defaultPageSize = 25;
        private int maxPageSize = 100;

        public int getDefaultPageSize() {
            return defaultPageSize;
        }

        public void setDefaultPageSize(int defaultPageSize) {
            this.defaultPageSize = defaultPageSize;
        }

        public int getMaxPageSize() {
            return maxPageSize;
        }

        public void setMaxPageSize(int maxPageSize) {
            this.maxPageSize = maxPageSize;
        }
    }

    public static class Validation {
        private int maxQueryLength = 120;

        public int getMaxQueryLength() {
            return maxQueryLength;
        }

        public void setMaxQueryLength(int maxQueryLength) {
            this.maxQueryLength = maxQueryLength;
        }
    }

    public static class TimingBudgets {
        private long seedMs = 1500L;
        private long filterMs = 150L;
        private long jwtVerifyMs = 25L;

        public long getSeedMs() {
            return seedMs;
        }

        public void setSeedMs(long seedMs) {
            this.seedMs = seedMs;
        }

        public long getFilterMs() {
            return filterMs;
        }

        public void setFilterMs(long filterMs) {
            this.filterMs = filterMs;
        }

        public long getJwtVerifyMs() {
            return jwtVerifyMs;
        }

        public void setJwtVerifyMs(long jwtVerifyMs) {
            this.jwtVerifyMs = jwtVerifyMs;
        }
    }

    public static class Jwt {
        private String issuer = "food-delivery-tracker-auth";
        private String audience = "food-delivery-tracker-api";
        private long ttlSeconds = 900L;
        private long clockSkewSeconds = 30L;
        private int minSecretBytes = 32;
        private String signingSecret = "";

        public String getIssuer() {
            return issuer;
        }

        public void setIssuer(String issuer) {
            this.issuer = issuer;
        }

        public String getAudience() {
            return audience;
        }

        public void setAudience(String audience) {
            this.audience = audience;
        }

        public long getTtlSeconds() {
            return ttlSeconds;
        }

        public void setTtlSeconds(long ttlSeconds) {
            this.ttlSeconds = ttlSeconds;
        }

        public long getClockSkewSeconds() {
            return clockSkewSeconds;
        }

        public void setClockSkewSeconds(long clockSkewSeconds) {
            this.clockSkewSeconds = clockSkewSeconds;
        }

        public int getMinSecretBytes() {
            return minSecretBytes;
        }

        public void setMinSecretBytes(int minSecretBytes) {
            this.minSecretBytes = minSecretBytes;
        }

        public String getSigningSecret() {
            return signingSecret;
        }

        public void setSigningSecret(String signingSecret) {
            this.signingSecret = signingSecret;
        }
    }

    public static class Auth {
        private boolean devLoginEnabled = false;
        private String demoPassword = "";

        public boolean isDevLoginEnabled() {
            return devLoginEnabled;
        }

        public void setDevLoginEnabled(boolean devLoginEnabled) {
            this.devLoginEnabled = devLoginEnabled;
        }

        public String getDemoPassword() {
            return demoPassword;
        }

        public void setDemoPassword(String demoPassword) {
            this.demoPassword = demoPassword;
        }
    }
}
