import { RoleName, TRACKER_CONFIG } from '../data/trackerConfig';
import { ApiErrorPayload, buildApiError } from './jwtCrypto';

export type DeliveryStatus =
  | 'PREPARING'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'DELAYED'
  | 'CANCELLED';

export const ALL_STATUSES: DeliveryStatus[] = [
  'PREPARING',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
  'DELAYED',
  'CANCELLED',
];

export interface DeliveryRecord {
  id: string;
  customerId: string;
  courierId: string;
  restaurant: string;
  zone: string;
  status: DeliveryStatus;
  orderTotalCents: number;
  etaMinutes: number;
  updatedAt: string;
  searchIndex: string;
}

export interface SearchResult {
  items: DeliveryRecord[];
  page: number;
  pageSize: number;
  totalMatches: number;
  totalPages: number;
  scopedAccess: string;
  sanitization: {
    appliedQuery: string;
    controlCharsRemoved: number;
    pageClamped: boolean;
    pageSizeClamped: boolean;
  };
  timings: {
    seedMs: number;
    filterMs: number;
    seedBudgetMs: number;
    filterBudgetMs: number;
  };
}

export interface PrincipalContext {
  subject: string;
  role: RoleName;
  customerId?: string;
  courierId?: string;
}

const RESTAURANTS = [
  'Saffron Kitchen', 'Harbor Noodle House', 'Oakwood Grill', 'Bento Express',
  'Cedar Pizza Co.', 'Market Taco Stand', 'Green Leaf Bowls', 'Riverfront Dumplings',
  'Brick Oven Bakery', 'Lotus Curry Room', 'Pier Fish Bar', 'Mesa Grill',
];

const ZONES = [
  'Northgate', 'Downtown', 'Harborfront', 'Midtown',
  'Eastside', 'Westend', 'University', 'Southpark',
];

// Deterministic Mulberry32 PRNG for reproducible 40,000-record dataset generation.
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]+/g;
const DELIVERY_ID_REGEX = /^DLV-\d{6}$/;
const ENTITY_ID_REGEX = /^[A-Z]{4}-\d{4}$/;

export class DeliveryStore {
  private records: DeliveryRecord[] = [];
  private indexById = new Map<string, DeliveryRecord>();
  public seedTimeMs = 0;

  seed(count = TRACKER_CONFIG.dataset.size, seedValue = TRACKER_CONFIG.dataset.seed): number {
    const start = performance.now();
    const rng = createRng(seedValue);
    const baseMs = Date.parse('2026-12-22T12:00:00Z');
    const next: DeliveryRecord[] = new Array(count);
    const nextMap = new Map<string, DeliveryRecord>();

    for (let i = 0; i < count; i += 1) {
      const id = `DLV-${String(i + 1).padStart(6, '0')}`;
      const customerId = `CUST-${String((i % 500) + 1).padStart(4, '0')}`;
      const courierId = `COUR-${String((i % 120) + 1).padStart(4, '0')}`;
      const restaurant = RESTAURANTS[Math.floor(rng() * RESTAURANTS.length)];
      const zone = ZONES[Math.floor(rng() * ZONES.length)];
      const status = ALL_STATUSES[Math.floor(rng() * ALL_STATUSES.length)];
      const orderTotalCents = 1200 + Math.floor(rng() * 9800);
      const etaMinutes = status === 'DELIVERED' || status === 'CANCELLED' ? 0 : 8 + Math.floor(rng() * 45);
      const updatedAt = new Date(baseMs - Math.floor(rng() * 86_400) * 1000).toISOString();
      const searchIndex = `${id} ${customerId} ${courierId} ${restaurant} ${zone} ${status}`.toLowerCase();

      const rec: DeliveryRecord = {
        id,
        customerId,
        courierId,
        restaurant,
        zone,
        status,
        orderTotalCents,
        etaMinutes,
        updatedAt,
        searchIndex,
      };
      next[i] = rec;
      nextMap.set(id, rec);
    }

    this.records = next;
    this.indexById = nextMap;
    this.seedTimeMs = Number((performance.now() - start).toFixed(3));
    return this.seedTimeMs;
  }

  getCount(): number {
    return this.records.length;
  }

  findById(
    principal: PrincipalContext,
    rawId: string
  ): { ok: true; record: DeliveryRecord } | { ok: false; error: ApiErrorPayload } {
    const cleaned = rawId.replace(CONTROL_CHAR_REGEX, '').trim();
    const path = `/api/v1/deliveries/${cleaned || rawId}`;
    if (!DELIVERY_ID_REGEX.test(cleaned)) {
      return {
        ok: false,
        error: buildApiError(400, 'INVALID_INPUT', 'Delivery ID format must match DLV-000000', path),
      };
    }

    const record = this.indexById.get(cleaned);
    if (!record) {
      return {
        ok: false,
        error: buildApiError(404, 'DELIVERY_NOT_FOUND', 'Delivery record not found', path),
      };
    }

    const isPrivileged = principal.role === 'ROLE_DISPATCHER' || principal.role === 'ROLE_ADMIN';
    if (!isPrivileged) {
      if (principal.role === 'ROLE_CUSTOMER') {
        if (!principal.customerId || record.customerId !== principal.customerId) {
          return {
            ok: false,
            error: buildApiError(403, 'IDOR_FORBIDDEN', "Customers cannot access another customer's delivery", path),
          };
        }
      } else if (principal.role === 'ROLE_COURIER') {
        if (!principal.courierId || record.courierId !== principal.courierId) {
          return {
            ok: false,
            error: buildApiError(403, 'IDOR_FORBIDDEN', 'Couriers cannot access unassigned deliveries', path),
          };
        }
      }
    }

    return { ok: true, record };
  }

  search(params: {
    principal: PrincipalContext;
    rawQuery: string;
    rawPage: number;
    rawPageSize: number;
    statusFilter: DeliveryStatus | '';
    requestedCustomerId?: string;
    requestedCourierId?: string;
  }): { ok: true; result: SearchResult } | { ok: false; error: ApiErrorPayload } {
    const path = '/api/v1/deliveries';
    const maxLen = TRACKER_CONFIG.validation.maxQueryLength;

    if (params.rawQuery.length > maxLen) {
      return {
        ok: false,
        error: buildApiError(
          400,
          'INVALID_INPUT',
          `Query exceeds maximum allowed length of ${maxLen} characters`,
          path
        ),
      };
    }

    const withoutControls = params.rawQuery.replace(CONTROL_CHAR_REGEX, '');
    const controlCharsRemoved = params.rawQuery.length - withoutControls.length;
    const appliedQuery = withoutControls.trim().replace(/\s{2,}/g, ' ');

    const requestedPage = Number.isFinite(params.rawPage) ? Math.trunc(params.rawPage) : 0;
    const page = Math.max(0, requestedPage);
    const pageClamped = requestedPage !== page;

    const requestedSize = Number.isFinite(params.rawPageSize)
      ? Math.trunc(params.rawPageSize)
      : TRACKER_CONFIG.pagination.defaultPageSize;
    const pageSize = Math.max(1, Math.min(TRACKER_CONFIG.pagination.maxPageSize, requestedSize));
    const pageSizeClamped = requestedSize !== pageSize;

    let customerIdFilter: string | undefined;
    if (params.requestedCustomerId?.trim()) {
      const cleaned = params.requestedCustomerId.replace(CONTROL_CHAR_REGEX, '').trim().toUpperCase();
      if (!ENTITY_ID_REGEX.test(cleaned)) {
        return {
          ok: false,
          error: buildApiError(400, 'INVALID_INPUT', 'customerId format is invalid', path),
        };
      }
      customerIdFilter = cleaned;
    }

    let courierIdFilter: string | undefined;
    if (params.requestedCourierId?.trim()) {
      const cleaned = params.requestedCourierId.replace(CONTROL_CHAR_REGEX, '').trim().toUpperCase();
      if (!ENTITY_ID_REGEX.test(cleaned)) {
        return {
          ok: false,
          error: buildApiError(400, 'INVALID_INPUT', 'courierId format is invalid', path),
        };
      }
      courierIdFilter = cleaned;
    }

    const isPrivileged = params.principal.role === 'ROLE_DISPATCHER' || params.principal.role === 'ROLE_ADMIN';
    let scopedAccess = 'ALL_RECORDS';

    if (!isPrivileged) {
      if (params.principal.role === 'ROLE_CUSTOMER') {
        if (!params.principal.customerId) {
          return {
            ok: false,
            error: buildApiError(403, 'OWNERSHIP_CLAIM_MISSING', 'Customer identity claim is required', path),
          };
        }
        if (customerIdFilter && customerIdFilter !== params.principal.customerId) {
          return {
            ok: false,
            error: buildApiError(403, 'IDOR_FORBIDDEN', 'Customers may only query their own deliveries', path),
          };
        }
        customerIdFilter = params.principal.customerId;
        scopedAccess = `CUSTOMER_SCOPED:${customerIdFilter}`;
      } else if (params.principal.role === 'ROLE_COURIER') {
        if (!params.principal.courierId) {
          return {
            ok: false,
            error: buildApiError(403, 'OWNERSHIP_CLAIM_MISSING', 'Courier identity claim is required', path),
          };
        }
        if (courierIdFilter && courierIdFilter !== params.principal.courierId) {
          return {
            ok: false,
            error: buildApiError(403, 'IDOR_FORBIDDEN', 'Couriers may only query their assigned deliveries', path),
          };
        }
        courierIdFilter = params.principal.courierId;
        scopedAccess = `COURIER_SCOPED:${courierIdFilter}`;
      }
    }

    const start = performance.now();
    const needle = appliedQuery.toLowerCase();
    const offset = page * pageSize;
    const items: DeliveryRecord[] = [];
    let totalMatches = 0;

    for (let i = 0; i < this.records.length; i += 1) {
      const rec = this.records[i];
      if (customerIdFilter && rec.customerId !== customerIdFilter) continue;
      if (courierIdFilter && rec.courierId !== courierIdFilter) continue;
      if (params.statusFilter && rec.status !== params.statusFilter) continue;
      if (needle && !rec.searchIndex.includes(needle)) continue;
      if (totalMatches >= offset && items.length < pageSize) {
        items.push(rec);
      }
      totalMatches += 1;
    }

    const filterMs = Number((performance.now() - start).toFixed(3));
    const totalPages = totalMatches === 0 ? 0 : Math.ceil(totalMatches / pageSize);

    return {
      ok: true,
      result: {
        items,
        page,
        pageSize,
        totalMatches,
        totalPages,
        scopedAccess,
        sanitization: {
          appliedQuery,
          controlCharsRemoved,
          pageClamped,
          pageSizeClamped,
        },
        timings: {
          seedMs: this.seedTimeMs,
          filterMs,
          seedBudgetMs: TRACKER_CONFIG.timingBudgetsMs.seed,
          filterBudgetMs: TRACKER_CONFIG.timingBudgetsMs.filter,
        },
      },
    };
  }
}

export function formatCurrencyCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
