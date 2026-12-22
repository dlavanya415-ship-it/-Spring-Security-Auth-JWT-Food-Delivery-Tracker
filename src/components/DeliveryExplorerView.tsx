import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { RoleName, TRACKER_CONFIG } from '../data/trackerConfig';
import {
  ALL_STATUSES,
  DeliveryStatus,
  DeliveryStore,
  formatCurrencyCents,
  PrincipalContext,
} from '../lib/deliveryEngine';
import { ApiErrorPayload } from '../lib/jwtCrypto';

interface DeliveryExplorerViewProps {
  store: DeliveryStore;
  onReseed: () => void;
}

const ROLE_PRESETS: Array<{ label: string; context: PrincipalContext }> = [
  { label: 'Admin', context: { subject: 'root.admin', role: 'ROLE_ADMIN' } },
  { label: 'Dispatcher', context: { subject: 'maya.dispatcher', role: 'ROLE_DISPATCHER' } },
  { label: 'Customer (CUST-0001)', context: { subject: 'alice.customer', role: 'ROLE_CUSTOMER', customerId: 'CUST-0001' } },
  { label: 'Courier (COUR-0001)', context: { subject: 'sam.courier', role: 'ROLE_COURIER', courierId: 'COUR-0001' } },
];

const STATUS_STYLE: Record<DeliveryStatus, string> = {
  DELIVERED: 'text-emerald-700',
  IN_TRANSIT: 'text-blue-700',
  PICKED_UP: 'text-slate-800',
  PREPARING: 'text-slate-600',
  DELAYED: 'text-amber-700',
  CANCELLED: 'text-red-700',
};

export function DeliveryExplorerView({ store, onReseed }: DeliveryExplorerViewProps) {
  const [activeRole, setActiveRole] = useState<RoleName>('ROLE_DISPATCHER');
  const [rawQuery, setRawQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | ''>('');
  const [rawPage, setRawPage] = useState(0);
  const [rawPageSize, setRawPageSize] = useState(TRACKER_CONFIG.pagination.defaultPageSize);
  const [requestedCustomerId, setRequestedCustomerId] = useState('');
  const [requestedCourierId, setRequestedCourierId] = useState('');
  const [directId, setDirectId] = useState('DLV-000002');
  const [directLookupResult, setDirectLookupResult] = useState<string | null>(null);
  const [directLookupError, setDirectLookupError] = useState<ApiErrorPayload | null>(null);

  const principal = useMemo<PrincipalContext>(() => {
    const preset = ROLE_PRESETS.find((item) => item.context.role === activeRole);
    return preset ? preset.context : ROLE_PRESETS[0].context;
  }, [activeRole]);

  const outcome = useMemo(() => {
    return store.search({
      principal,
      rawQuery,
      rawPage,
      rawPageSize,
      statusFilter,
      requestedCustomerId,
      requestedCourierId,
    });
  }, [store, principal, rawQuery, rawPage, rawPageSize, statusFilter, requestedCustomerId, requestedCourierId]);

  const handleDirectLookup = () => {
    const res = store.findById(principal, directId);
    if (res.ok) {
      setDirectLookupError(null);
      setDirectLookupResult(JSON.stringify(res.record, null, 2));
    } else {
      setDirectLookupResult(null);
      setDirectLookupError(res.error);
    }
  };

  const applyIdorTest = () => {
    setActiveRole('ROLE_CUSTOMER');
    setRequestedCustomerId('CUST-0002');
    setRequestedCourierId('');
    setRawPage(0);
  };

  const applyControlCharTest = () => {
    setRequestedCustomerId('');
    setRawQuery('Saffron\u0000\u0007\u001b');
    setRawPage(-4);
    setRawPageSize(9999);
  };

  const applyOversizedTest = () => {
    setRequestedCustomerId('');
    setRawQuery('q'.repeat(TRACKER_CONFIG.validation.maxQueryLength + 12));
  };

  const resetFilters = () => {
    setRawQuery('');
    setStatusFilter('');
    setRawPage(0);
    setRawPageSize(TRACKER_CONFIG.pagination.defaultPageSize);
    setRequestedCustomerId('');
    setRequestedCourierId('');
    setDirectLookupResult(null);
    setDirectLookupError(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Delivery Explorer (40,000 Records)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Mirrors <span className="font-mono text-xs text-slate-800">DeliveryRepository</span>,{' '}
            <span className="font-mono text-xs text-slate-800">InputValidationService</span>, and{' '}
            <span className="font-mono text-xs text-slate-800">DeliveryService</span> ownership rules in real time.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onReseed}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Re-seed 40k
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset
          </button>
        </div>
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {ROLE_PRESETS.map((preset) => (
              <button
                key={preset.context.role}
                type="button"
                onClick={() => {
                  setActiveRole(preset.context.role);
                  setRawPage(0);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeRole === preset.context.role
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={applyIdorTest}
              className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Simulate IDOR Override
            </button>
            <button
              type="button"
              onClick={applyControlCharTest}
              className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test Control Chars &amp; Clamping
            </button>
            <button
              type="button"
              onClick={applyOversizedTest}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Test Oversized Query
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={rawQuery}
              onChange={(e) => {
                setRawQuery(e.target.value);
                setRawPage(0);
              }}
              placeholder="Search restaurant, zone, DLV-ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as DeliveryStatus | '');
                setRawPage(0);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            >
              <option value="">All statuses</option>
              {ALL_STATUSES.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={requestedCustomerId}
              onChange={(e) => {
                setRequestedCustomerId(e.target.value);
                setRawPage(0);
              }}
              placeholder="customerId (CUST-0001)"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="number"
              value={rawPage}
              onChange={(e) => setRawPage(Number(e.target.value))}
              aria-label="Page number"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div className="md:col-span-2">
            <input
              type="number"
              value={rawPageSize}
              onChange={(e) => setRawPageSize(Number(e.target.value))}
              aria-label="Page size"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1 border-t border-slate-100">
          <span>
            Query length: <span className="font-mono tabular-nums text-slate-900">{rawQuery.length}/{TRACKER_CONFIG.validation.maxQueryLength}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Seed time: <span className="font-mono tabular-nums text-slate-900">{store.seedTimeMs.toFixed(2)} ms</span>
          </span>
          {outcome.ok && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Filter time: <span className="font-mono tabular-nums text-slate-900">{outcome.result.timings.filterMs.toFixed(2)} ms</span> (budget {outcome.result.timings.filterBudgetMs} ms)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Scope: <span className="font-mono text-slate-900">{outcome.result.scopedAccess}</span>
              </span>
              {outcome.result.sanitization.controlCharsRemoved > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-800 font-medium">
                    Stripped {outcome.result.sanitization.controlCharsRemoved} control chars
                  </span>
                </>
              )}
              {(outcome.result.sanitization.pageClamped || outcome.result.sanitization.pageSizeClamped) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-800 font-medium">
                    Clamped to page {outcome.result.page}, size {outcome.result.pageSize}
                  </span>
                </>
              )}
            </>
          )}
        </div>
      </section>

      {!outcome.ok ? (
        <section className="bg-white border border-red-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center gap-2 text-red-700 font-semibold text-sm">
            <ShieldAlert className="w-4 h-4" />
            HTTP {outcome.error.status} · {outcome.error.errorCode}
          </div>
          <p className="text-sm text-slate-700">{outcome.error.message}</p>
          <pre className="p-4 bg-slate-950 text-slate-100 rounded-md text-xs font-mono overflow-x-auto">
            {JSON.stringify(outcome.error, null, 2)}
          </pre>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Delivery ID</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Courier</th>
                  <th className="py-2.5 px-3">Restaurant</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">ETA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {outcome.result.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500">
                      No delivery records match your active filter and role scope.
                    </td>
                  </tr>
                ) : (
                  outcome.result.items.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">{rec.id}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{rec.customerId}</td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">{rec.courierId}</td>
                      <td className="py-2.5 px-3 text-slate-900 whitespace-nowrap">{rec.restaurant}</td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{rec.zone}</td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${STATUS_STYLE[rec.status]}`}>
                        {rec.status}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyCents(rec.orderTotalCents)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {rec.etaMinutes === 0 ? '—' : `${rec.etaMinutes} min`}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              {outcome.result.totalMatches.toLocaleString()} matches · Page {outcome.result.page + 1} of {Math.max(1, outcome.result.totalPages)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={outcome.result.page <= 0}
                onClick={() => setRawPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={outcome.result.page + 1 >= outcome.result.totalPages}
                onClick={() => setRawPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Single-Record Ownership Check (GET /api/v1/deliveries/&#123;id&#125;)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              DLV-000001 belongs to CUST-0001; DLV-000002 belongs to CUST-0002. Try fetching DLV-000002 as Customer (CUST-0001).
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={directId}
              onChange={(e) => setDirectId(e.target.value)}
              aria-label="Delivery ID"
              className="w-36 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
            <button
              type="button"
              onClick={handleDirectLookup}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Fetch Record
            </button>
          </div>
        </div>
        {directLookupError && (
          <pre className="p-4 bg-slate-950 text-red-300 rounded-md text-xs font-mono overflow-x-auto">
            {JSON.stringify(directLookupError, null, 2)}
          </pre>
        )}
        {directLookupResult && (
          <pre className="p-4 bg-slate-950 text-emerald-300 rounded-md text-xs font-mono overflow-x-auto">
            {directLookupResult}
          </pre>
        )}
      </section>
    </div>
  );
}
