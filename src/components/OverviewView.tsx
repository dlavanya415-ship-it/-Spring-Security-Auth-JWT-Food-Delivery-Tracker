import { ArrowRight, CheckCircle2, FileCode2, KeyRound, ShieldCheck } from 'lucide-react';
import { TRACKER_CONFIG } from '../data/trackerConfig';
import { PROJECT_FILES } from '../data/projectFiles';

interface OverviewViewProps {
  seedTimeMs: number;
  datasetCount: number;
  onNavigate: (tab: 'explorer' | 'jwt' | 'checks' | 'files') => void;
}

const SAFEGUARDS = [
  {
    title: 'Environment-backed HS256 secret',
    detail: `Loaded from ${TRACKER_CONFIG.jwt.secretEnvVar} with a strict ${TRACKER_CONFIG.jwt.minSecretBytes}-byte minimum; fails fast on startup before binding port 8080.`,
  },
  {
    title: 'Strict claim validation & algorithm pinning',
    detail: `Verifies HMAC-SHA256 signature, pins header.alg == HS256, checks iss, aud, exp, nbf with ${TRACKER_CONFIG.jwt.clockSkewSeconds}s skew, and allowlists roles.`,
  },
  {
    title: 'Horizontal IDOR ownership protection',
    detail: 'Customer and courier reads validate ownership claims from the verified JwtPrincipal and reject cross-tenant attempts with 403 IDOR_FORBIDDEN.',
  },
  {
    title: 'Upfront input sanitization & clamping',
    detail: `Rejects queries over ${TRACKER_CONFIG.validation.maxQueryLength} chars with 400, strips ASCII control characters, and clamps page/pageSize to 1..${TRACKER_CONFIG.pagination.maxPageSize}.`,
  },
  {
    title: 'Safe deserialization & sanitized errors',
    detail: 'Jackson rejects unknown JSON fields; GlobalApiExceptionHandler emits structured JSON for 400/401/403/405/500 with zero stack traces.',
  },
  {
    title: 'Path-confined external config & CI workflow',
    detail: 'External JSON config loading confines paths to the working directory; GitHub Actions runs JUnit 5 tests on every push with Maven cache.',
  },
];

const RBAC_MATRIX = [
  { endpoint: 'GET /api/v1/health', customer: 'Allow', courier: 'Allow', dispatcher: 'Allow', admin: 'Allow', note: 'Public readiness check' },
  { endpoint: 'POST /api/v1/auth/login', customer: 'Gated', courier: 'Gated', dispatcher: 'Gated', admin: 'Gated', note: 'Disabled unless DEV_LOGIN_ENABLED=true' },
  { endpoint: 'GET /api/v1/deliveries', customer: 'Own ID', courier: 'Assigned', dispatcher: 'All 40k', admin: 'All 40k', note: 'IDOR override returns 403' },
  { endpoint: 'GET /api/v1/deliveries/{id}', customer: 'Own ID', courier: 'Assigned', dispatcher: 'All 40k', admin: 'All 40k', note: 'Ownership checked per record' },
  { endpoint: 'PATCH /api/v1/deliveries/{id}/status', customer: '403', courier: 'Assigned', dispatcher: 'Allow', admin: 'Allow', note: 'Rejects unknown JSON properties' },
  { endpoint: 'GET /api/v1/admin/security-summary', customer: '403', courier: '403', dispatcher: '403', admin: 'Allow', note: 'Never exposes signing secret' },
];

export function OverviewView({ seedTimeMs, datasetCount, onNavigate }: OverviewViewProps) {
  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-slate-500">
            Java 21 · Spring Boot 3.3.5 · Maven · JJWT 0.12.6
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
            Food Delivery Tracker Auth &amp; JWT
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Complete stateless Spring Security API protecting 40,000 delivery records with HS256 JWT verification,
            four-role RBAC, horizontal IDOR checks, structured JSON errors, and automated JUnit 5 timing budgets.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('jwt')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Open JWT Workbench
          </button>
          <button
            type="button"
            onClick={() => onNavigate('files')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" />
            Browse {PROJECT_FILES.length} Project Files
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Dataset Records</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {datasetCount.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Browser seed: {seedTimeMs.toFixed(1)} ms · Budget: {TRACKER_CONFIG.timingBudgetsMs.seed} ms
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Pagination Bounds</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {TRACKER_CONFIG.pagination.defaultPageSize} / {TRACKER_CONFIG.pagination.maxPageSize}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Default / max page size · clamped safely
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">JWT Policy (HS256)</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {TRACKER_CONFIG.jwt.ttlSeconds / 60} min
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {TRACKER_CONFIG.jwt.clockSkewSeconds}s skew · Min {TRACKER_CONFIG.jwt.minSecretBytes}B secret
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Query Limit &amp; Budget</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {TRACKER_CONFIG.validation.maxQueryLength} chars
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Filter &lt; {TRACKER_CONFIG.timingBudgetsMs.filter} ms · Verify &lt; {TRACKER_CONFIG.timingBudgetsMs.jwtVerify} ms
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">RBAC &amp; Ownership Matrix</h2>
            <button
              type="button"
              onClick={() => onNavigate('checks')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Run assertions
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Endpoint</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Courier</th>
                  <th className="py-2.5 px-3">Dispatcher</th>
                  <th className="py-2.5 px-3">Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {RBAC_MATRIX.map((row) => (
                  <tr key={row.endpoint} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-900 whitespace-nowrap">
                      <div>{row.endpoint}</div>
                      <div className="font-sans text-slate-500 mt-0.5">{row.note}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">{row.customer}</td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">{row.courier}</td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-700">{row.dispatcher}</td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-emerald-700">{row.admin}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">Verified Safeguards</h2>
          </div>
          <ul className="divide-y divide-slate-100">
            {SAFEGUARDS.map((item) => (
              <li key={item.title} className="px-5 py-3.5 flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-900">{item.title}</p>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">Interactive 40,000-Record Explorer</h2>
            <p className="text-xs text-slate-600">
              Switch between Customer, Courier, Dispatcher, and Admin roles to test horizontal IDOR blocking,
              control-character stripping, query length validation, and pagination clamping against real in-memory records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect Dataset
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>
    </div>
  );
}
