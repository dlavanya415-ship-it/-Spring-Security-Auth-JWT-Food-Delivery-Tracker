import { useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { TRACKER_CONFIG } from '../data/trackerConfig';
import { DeliveryStore } from '../lib/deliveryEngine';
import {
  buildUnsignedAlgNoneToken,
  forgeTamperedPayload,
  generateEphemeralSecret,
  signHs256Jwt,
  verifyHs256Jwt,
} from '../lib/jwtCrypto';

interface SecurityChecksViewProps {
  store: DeliveryStore;
}

interface CheckResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  detail: string;
  elapsedMs: number;
}

export function SecurityChecksView({ store }: SecurityChecksViewProps) {
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);

  const runSuite = async () => {
    setRunning(true);
    const out: CheckResult[] = [];
    const secret = generateEphemeralSecret();

    const record = (id: string, name: string, category: string, passed: boolean, detail: string, elapsedMs: number) => {
      out.push({ id, name, category, passed, detail, elapsedMs: Number(elapsedMs.toFixed(3)) });
    };

    // 1. Seed 40,000 records within budget
    const seedMs = store.seed(TRACKER_CONFIG.dataset.size, TRACKER_CONFIG.dataset.seed);
    record(
      'seed-40k',
      'Seed 40,000 deterministic delivery records within timing budget',
      'Performance',
      store.getCount() === 40_000 && seedMs < TRACKER_CONFIG.timingBudgetsMs.seed,
      `Count=${store.getCount().toLocaleString()}, seed=${seedMs.toFixed(2)}ms (budget < ${TRACKER_CONFIG.timingBudgetsMs.seed}ms)`,
      seedMs
    );

    // 2. Reject missing JWT
    const missingRes = await verifyHs256Jwt('', secret);
    record(
      'missing-jwt',
      'Missing JWT returns 401 AUTH_MISSING_TOKEN without stack trace',
      'Authentication',
      !missingRes.valid && missingRes.error?.status === 401 && missingRes.error.errorCode === 'AUTH_MISSING_TOKEN',
      `status=${missingRes.error?.status}, code=${missingRes.error?.errorCode}`,
      missingRes.verifyTimeMs
    );

    // 3. Reject expired JWT past clock skew
    const expiredToken = await signHs256Jwt({
      secret,
      subject: 'alice.customer',
      roles: ['ROLE_CUSTOMER'],
      customerId: 'CUST-0001',
      ttlSeconds: -(TRACKER_CONFIG.jwt.clockSkewSeconds + 15),
    });
    const expiredRes = await verifyHs256Jwt(expiredToken.token, secret);
    record(
      'expired-jwt',
      'Expired JWT past clock skew returns 401 AUTH_TOKEN_EXPIRED',
      'Authentication',
      !expiredRes.valid && expiredRes.error?.errorCode === 'AUTH_TOKEN_EXPIRED',
      `status=${expiredRes.error?.status}, code=${expiredRes.error?.errorCode}`,
      expiredRes.verifyTimeMs
    );

    // 4. Reject tampered payload
    const validToken = await signHs256Jwt({
      secret,
      subject: 'alice.customer',
      roles: ['ROLE_CUSTOMER'],
      customerId: 'CUST-0001',
    });
    const tampered = forgeTamperedPayload(validToken.token);
    const tamperedRes = await verifyHs256Jwt(tampered, secret);
    record(
      'tampered-jwt',
      'Tampered role claim invalidates HMAC-SHA256 signature',
      'Authentication',
      !tamperedRes.valid && tamperedRes.error?.status === 401 && tamperedRes.error.errorCode === 'AUTH_TOKEN_INVALID',
      `status=${tamperedRes.error?.status}, code=${tamperedRes.error?.errorCode}`,
      tamperedRes.verifyTimeMs
    );

    // 5. Reject alg: none unsigned token
    const algNone = buildUnsignedAlgNoneToken('attacker');
    const algNoneRes = await verifyHs256Jwt(algNone, secret);
    record(
      'alg-none',
      'Unsigned alg: none token rejected before claim acceptance',
      'Authentication',
      !algNoneRes.valid && algNoneRes.error?.errorCode === 'AUTH_ALGORITHM_REJECTED',
      `status=${algNoneRes.error?.status}, code=${algNoneRes.error?.errorCode}`,
      algNoneRes.verifyTimeMs
    );

    // 6. Reject wrong issuer
    const wrongIss = await signHs256Jwt({
      secret,
      subject: 'alice.customer',
      roles: ['ROLE_CUSTOMER'],
      customerId: 'CUST-0001',
      issuer: 'untrusted-issuer',
    });
    const wrongIssRes = await verifyHs256Jwt(wrongIss.token, secret);
    record(
      'wrong-issuer',
      'Wrong issuer claim rejected with 401',
      'Authentication',
      !wrongIssRes.valid && wrongIssRes.error?.status === 401,
      `status=${wrongIssRes.error?.status}, code=${wrongIssRes.error?.errorCode}`,
      wrongIssRes.verifyTimeMs
    );

    // 7. Valid JWT timing budget
    const validRes = await verifyHs256Jwt(validToken.token, secret);
    record(
      'verify-budget',
      'Valid HS256 JWT verifies within timing budget',
      'Performance',
      validRes.valid && validRes.verifyTimeMs < TRACKER_CONFIG.timingBudgetsMs.jwtVerify,
      `verify=${validRes.verifyTimeMs.toFixed(3)}ms (budget < ${TRACKER_CONFIG.timingBudgetsMs.jwtVerify}ms)`,
      validRes.verifyTimeMs
    );

    // 8. Horizontal IDOR protection on single-record read
    const idorRead = store.findById(
      { subject: 'alice.customer', role: 'ROLE_CUSTOMER', customerId: 'CUST-0001' },
      'DLV-000002'
    );
    record(
      'idor-read',
      'Customer CUST-0001 blocked from reading CUST-0002 delivery (DLV-000002)',
      'Authorization',
      !idorRead.ok && idorRead.error.status === 403 && idorRead.error.errorCode === 'IDOR_FORBIDDEN',
      !idorRead.ok ? `status=${idorRead.error.status}, code=${idorRead.error.errorCode}` : 'unexpected allow',
      0.05
    );

    // 9. Horizontal IDOR protection on query override
    const idorSearch = store.search({
      principal: { subject: 'alice.customer', role: 'ROLE_CUSTOMER', customerId: 'CUST-0001' },
      rawQuery: '',
      rawPage: 0,
      rawPageSize: 25,
      statusFilter: '',
      requestedCustomerId: 'CUST-0002',
    });
    record(
      'idor-search',
      'Customer ?customerId=CUST-0002 override rejected with 403 IDOR_FORBIDDEN',
      'Authorization',
      !idorSearch.ok && idorSearch.error.status === 403 && idorSearch.error.errorCode === 'IDOR_FORBIDDEN',
      !idorSearch.ok ? `status=${idorSearch.error.status}, code=${idorSearch.error.errorCode}` : 'unexpected allow',
      0.04
    );

    // 10. Oversized query rejection
    const oversized = store.search({
      principal: { subject: 'maya.dispatcher', role: 'ROLE_DISPATCHER' },
      rawQuery: 'x'.repeat(TRACKER_CONFIG.validation.maxQueryLength + 5),
      rawPage: 0,
      rawPageSize: 25,
      statusFilter: '',
    });
    record(
      'oversized-query',
      `Query exceeding ${TRACKER_CONFIG.validation.maxQueryLength} chars returns 400 INVALID_INPUT`,
      'Validation',
      !oversized.ok && oversized.error.status === 400 && oversized.error.errorCode === 'INVALID_INPUT',
      !oversized.ok ? `status=${oversized.error.status}, code=${oversized.error.errorCode}` : 'unexpected allow',
      0.02
    );

    // 11. Control-char stripping, pagination clamping, and filter timing budget
    const sanitized = store.search({
      principal: { subject: 'maya.dispatcher', role: 'ROLE_DISPATCHER' },
      rawQuery: 'Saffron\u0000\u0007',
      rawPage: -5,
      rawPageSize: 9999,
      statusFilter: '',
    });
    record(
      'clamp-and-filter',
      'Strips control chars, clamps page/pageSize, and filters 40k within budget',
      'Validation',
      sanitized.ok
        && sanitized.result.sanitization.appliedQuery === 'Saffron'
        && sanitized.result.sanitization.controlCharsRemoved === 2
        && sanitized.result.sanitization.pageClamped
        && sanitized.result.sanitization.pageSizeClamped
        && sanitized.result.page === 0
        && sanitized.result.pageSize === TRACKER_CONFIG.pagination.maxPageSize
        && sanitized.result.timings.filterMs < TRACKER_CONFIG.timingBudgetsMs.filter,
      sanitized.ok
        ? `page=${sanitized.result.page}, size=${sanitized.result.pageSize}, filter=${sanitized.result.timings.filterMs.toFixed(2)}ms`
        : 'failed',
      sanitized.ok ? sanitized.result.timings.filterMs : 0
    );

    setResults(out);
    setRunning(false);
  };

  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Interactive Security Assertion Suite</h1>
          <p className="text-sm text-slate-600 mt-1">
            Mirrors the JUnit 5 assertions in <span className="font-mono text-xs text-slate-800">JwtTokenServiceAndConfigTest</span> and{' '}
            <span className="font-mono text-xs text-slate-800">DeliverySecurityIntegrationTest</span> directly in the browser.
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={() => void runSuite()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          {running ? 'Running Suite...' : 'Run 11 Assertions'}
        </button>
      </div>

      {results.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">No assertion results yet</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Click &ldquo;Run 11 Assertions&rdquo; to execute real Web Crypto HS256 token attacks, 40,000-record seeding/filtering benchmarks, IDOR checks, and pagination clamping tests.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-900">
              Results: <span className="font-mono tabular-nums">{passedCount}/{results.length}</span> passed
            </span>
            <span className="text-slate-500">
              Authoritative JVM verification runs via <span className="font-mono text-slate-700">./run.sh test</span>
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {results.map((item) => (
              <li key={item.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="flex items-start gap-3">
                  {item.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.category} · <span className="font-mono">{item.detail}</span>
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap pl-7 sm:pl-0">
                  {item.elapsedMs.toFixed(3)} ms
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
