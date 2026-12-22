import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, KeyRound, RefreshCw, ShieldAlert } from 'lucide-react';
import { RoleName, TRACKER_CONFIG } from '../data/trackerConfig';
import {
  buildUnsignedAlgNoneToken,
  forgeTamperedPayload,
  generateEphemeralSecret,
  JwtVerificationResult,
  signHs256Jwt,
  utf8ByteLength,
  verifyHs256Jwt,
} from '../lib/jwtCrypto';

export function JwtWorkbenchView() {
  const [secret, setSecret] = useState(() => generateEphemeralSecret());
  const [subject, setSubject] = useState('alice.customer');
  const [role, setRole] = useState<RoleName>('ROLE_CUSTOMER');
  const [customerId, setCustomerId] = useState('CUST-0001');
  const [courierId, setCourierId] = useState('COUR-0001');
  const [issuer, setIssuer] = useState(TRACKER_CONFIG.jwt.issuer);
  const [ttlSeconds, setTtlSeconds] = useState(TRACKER_CONFIG.jwt.ttlSeconds);

  const [token, setToken] = useState('');
  const [signError, setSignError] = useState<string | null>(null);
  const [verification, setVerification] = useState<JwtVerificationResult | null>(null);
  const [copied, setCopied] = useState(false);

  const secretByteCount = utf8ByteLength(secret);
  const secretValid = secretByteCount >= TRACKER_CONFIG.jwt.minSecretBytes;

  const handleMint = useCallback(async (overrideTtl?: number, overrideIssuer?: string) => {
    setSignError(null);
    try {
      const issued = await signHs256Jwt({
        secret,
        subject,
        roles: [role],
        customerId: role === 'ROLE_CUSTOMER' ? customerId : undefined,
        courierId: role === 'ROLE_COURIER' ? courierId : undefined,
        issuer: overrideIssuer ?? issuer,
        ttlSeconds: overrideTtl ?? ttlSeconds,
      });
      setToken(issued.token);
      const checked = await verifyHs256Jwt(issued.token, secret);
      setVerification(checked);
    } catch (err) {
      setSignError(err instanceof Error ? err.message : 'Unable to sign token.');
    }
  }, [secret, subject, role, customerId, courierId, issuer, ttlSeconds]);

  const handleVerify = useCallback(async (candidate: string) => {
    const res = await verifyHs256Jwt(candidate, secret);
    setVerification(res);
  }, [secret]);

  useEffect(() => {
    void handleMint();
    // Mint once on initial mount using ephemeral in-memory secret
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyToken = async () => {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">JWT Workbench (HS256 Web Crypto)</h1>
        <p className="text-sm text-slate-600 mt-1">
          Signs and verifies real HMAC-SHA256 JWTs in memory using the exact claim policy from{' '}
          <span className="font-mono text-xs text-slate-800">JwtTokenService</span>. Nothing is stored in localStorage.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">Signing Inputs</h2>
            <button
              type="button"
              onClick={() => setSecret(generateEphemeralSecret())}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Rotate Secret
            </button>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="jwt-secret" className="font-medium text-slate-700">
                {TRACKER_CONFIG.jwt.secretEnvVar} (ephemeral)
              </label>
              <span className={`font-mono tabular-nums ${secretValid ? 'text-emerald-700' : 'text-red-700 font-medium'}`}>
                {secretByteCount} / {TRACKER_CONFIG.jwt.minSecretBytes}+ bytes
              </span>
            </div>
            <input
              id="jwt-secret"
              type="text"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="jwt-sub" className="text-xs font-medium text-slate-700">Subject (sub)</label>
              <input
                id="jwt-sub"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="jwt-role" className="text-xs font-medium text-slate-700">Role</label>
              <select
                id="jwt-role"
                value={role}
                onChange={(e) => setRole(e.target.value as RoleName)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {TRACKER_CONFIG.roles.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>

          {role === 'ROLE_CUSTOMER' && (
            <div className="space-y-1">
              <label htmlFor="jwt-cust" className="text-xs font-medium text-slate-700">customerId claim</label>
              <input
                id="jwt-cust"
                type="text"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          )}

          {role === 'ROLE_COURIER' && (
            <div className="space-y-1">
              <label htmlFor="jwt-cour" className="text-xs font-medium text-slate-700">courierId claim</label>
              <input
                id="jwt-cour"
                type="text"
                value={courierId}
                onChange={(e) => setCourierId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="jwt-iss" className="text-xs font-medium text-slate-700">Issuer (iss)</label>
              <input
                id="jwt-iss"
                type="text"
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="jwt-ttl" className="text-xs font-medium text-slate-700">TTL (seconds)</label>
              <input
                id="jwt-ttl"
                type="number"
                value={ttlSeconds}
                onChange={(e) => setTtlSeconds(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
              />
            </div>
          </div>

          {signError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">{signError}</p>
          )}

          <button
            type="button"
            onClick={() => void handleMint()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Sign &amp; Verify HS256 Token
          </button>

          <div className="pt-3 border-t border-slate-200 space-y-2">
            <p className="text-xs font-medium text-slate-600">Attack &amp; Failure Simulations</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const tampered = forgeTamperedPayload(token);
                  setToken(tampered);
                  void handleVerify(tampered);
                }}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md hover:bg-red-100 cursor-pointer"
              >
                Tamper Role Claim
              </button>
              <button
                type="button"
                onClick={() => void handleMint(-(TRACKER_CONFIG.jwt.clockSkewSeconds + 15))}
                className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 cursor-pointer"
              >
                Mint Expired Token
              </button>
              <button
                type="button"
                onClick={() => void handleMint(undefined, 'untrusted-issuer')}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                Wrong Issuer
              </button>
              <button
                type="button"
                onClick={() => {
                  const unsigned = buildUnsignedAlgNoneToken(subject);
                  setToken(unsigned);
                  void handleVerify(unsigned);
                }}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md hover:bg-slate-200 cursor-pointer"
              >
                Forge alg: none
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Encoded Bearer Token</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleVerify(token)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                >
                  Re-verify
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyToken()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <textarea
              value={token}
              onChange={(e) => setToken(e.target.value)}
              rows={4}
              aria-label="Encoded JWT"
              className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md break-all focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {verification && (
            <div className={`bg-white border rounded-lg p-5 space-y-3 ${verification.valid ? 'border-emerald-200' : 'border-red-200'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className={`inline-flex items-center gap-2 text-sm font-semibold ${verification.valid ? 'text-emerald-700' : 'text-red-700'}`}>
                  {verification.valid ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                  {verification.valid ? 'Valid HS256 JWT' : `Rejected (${verification.error?.status} ${verification.error?.errorCode})`}
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Verify time: {verification.verifyTimeMs.toFixed(3)} ms · Budget: {TRACKER_CONFIG.timingBudgetsMs.jwtVerify} ms
                </span>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 rounded-md text-xs font-mono overflow-x-auto">
                {JSON.stringify(
                  verification.valid
                    ? { header: verification.header, claims: verification.claims }
                    : verification.error,
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
