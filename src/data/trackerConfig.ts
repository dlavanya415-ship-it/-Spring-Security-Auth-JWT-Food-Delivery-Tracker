import rawConfig from '../../config/security-tracker.config.json';

export interface TrackerConfig {
  dataset: {
    size: number;
    seed: number;
  };
  pagination: {
    defaultPageSize: number;
    maxPageSize: number;
  };
  validation: {
    maxQueryLength: number;
  };
  timingBudgetsMs: {
    seed: number;
    filter: number;
    jwtVerify: number;
  };
  jwt: {
    issuer: string;
    audience: string;
    ttlSeconds: number;
    clockSkewSeconds: number;
    minSecretBytes: number;
    secretEnvVar: string;
  };
  roles: RoleName[];
}

export type RoleName =
  | 'ROLE_CUSTOMER'
  | 'ROLE_COURIER'
  | 'ROLE_DISPATCHER'
  | 'ROLE_ADMIN';

export const TRACKER_CONFIG: TrackerConfig = rawConfig as TrackerConfig;
