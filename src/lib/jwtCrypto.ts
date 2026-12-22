import { RoleName, TRACKER_CONFIG } from '../data/trackerConfig';

export interface JwtClaimsPayload {
  jti: string;
  iss: string;
  aud: string;
  sub: string;
  iat: number;
  nbf: number;
  exp: number;
  roles: RoleName[];
  customerId?: string;
  courierId?: string;
}

export interface ApiErrorPayload {
  timestamp: string;
  status: number;
  errorCode: string;
  message: string;
  path: string;
  requestId: string;
  details: Record<string, string>;
}

export interface JwtVerificationResult {
  valid: boolean;
  verifyTimeMs: number;
  header?: Record<string, unknown>;
  claims?: JwtClaimsPayload;
  error?: ApiErrorPayload;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function utf8ByteLength(value: string): number {
  return encoder.encode(value).byteLength;
}

export function generateEphemeralSecret(): string {
  const bytes = new Uint8Array(36);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const raw = encoder.encode(secret);
  return crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export function buildApiError(
  status: number,
  errorCode: string,
  message: string,
  path: string,
  details: Record<string, string> = {}
): ApiErrorPayload {
  return {
    timestamp: new Date().toISOString(),
    status,
    errorCode,
    message,
    path,
    requestId: crypto.randomUUID(),
    details,
  };
}

export async function signHs256Jwt(params: {
  secret: string;
  subject: string;
  roles: RoleName[];
  customerId?: string;
  courierId?: string;
  issuer?: string;
  audience?: string;
  ttlSeconds?: number;
}): Promise<{ token: string; claims: JwtClaimsPayload }> {
  const secretBytes = utf8ByteLength(params.secret);
  if (secretBytes < TRACKER_CONFIG.jwt.minSecretBytes) {
    throw new Error(
      `Signing secret must be at least ${TRACKER_CONFIG.jwt.minSecretBytes} UTF-8 bytes (currently ${secretBytes}).`
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = params.ttlSeconds ?? TRACKER_CONFIG.jwt.ttlSeconds;
  const claims: JwtClaimsPayload = {
    jti: crypto.randomUUID(),
    iss: params.issuer ?? TRACKER_CONFIG.jwt.issuer,
    aud: params.audience ?? TRACKER_CONFIG.jwt.audience,
    sub: params.subject.trim(),
    iat: nowSec,
    nbf: nowSec - 1,
    exp: nowSec + ttl,
    roles: params.roles,
    ...(params.customerId?.trim() ? { customerId: params.customerId.trim() } : {}),
    ...(params.courierId?.trim() ? { courierId: params.courierId.trim() } : {}),
  };

  const header = { alg: 'HS256', typ: 'JWT' };
  const headerPart = toBase64Url(encoder.encode(JSON.stringify(header)));
  const payloadPart = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signingInput = `${headerPart}.${payloadPart}`;

  const key = await importHmacKey(params.secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput));
  const sigPart = toBase64Url(new Uint8Array(signature));

  return { token: `${signingInput}.${sigPart}`, claims };
}

export async function verifyHs256Jwt(
  rawToken: string,
  secret: string,
  path = '/api/v1/deliveries'
): Promise<JwtVerificationResult> {
  const start = performance.now();
  const fail = (errorCode: string, message: string): JwtVerificationResult => ({
    valid: false,
    verifyTimeMs: Number((performance.now() - start).toFixed(3)),
    error: buildApiError(401, errorCode, message, path),
  });

  if (!rawToken || !rawToken.trim()) {
    return fail('AUTH_MISSING_TOKEN', 'Authentication token is required');
  }

  const trimmed = rawToken.trim();
  if (trimmed.length > 4096) {
    return fail('AUTH_TOKEN_INVALID', 'Authentication token format is invalid');
  }

  if (utf8ByteLength(secret) < TRACKER_CONFIG.jwt.minSecretBytes) {
    return fail('AUTH_CONFIG_INVALID', `Signing secret must be at least ${TRACKER_CONFIG.jwt.minSecretBytes} UTF-8 bytes`);
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return fail('AUTH_TOKEN_INVALID', 'Authentication token could not be verified');
  }

  let header: Record<string, unknown>;
  let claims: Record<string, unknown>;
  let sigBytes: Uint8Array;

  try {
    header = JSON.parse(decoder.decode(fromBase64Url(parts[0]))) as Record<string, unknown>;
    claims = JSON.parse(decoder.decode(fromBase64Url(parts[1]))) as Record<string, unknown>;
    sigBytes = fromBase64Url(parts[2]);
  } catch {
    return fail('AUTH_TOKEN_INVALID', 'Authentication token could not be verified');
  }

  if (header.alg !== 'HS256') {
    return fail('AUTH_ALGORITHM_REJECTED', 'Unsupported JWT signing algorithm');
  }

  try {
    const key = await importHmacKey(secret);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);
    const verified = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBuffer,
      encoder.encode(`${parts[0]}.${parts[1]}`)
    );
    if (!verified) {
      return fail('AUTH_TOKEN_INVALID', 'Authentication token could not be verified');
    }
  } catch {
    return fail('AUTH_TOKEN_INVALID', 'Authentication token could not be verified');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const skew = TRACKER_CONFIG.jwt.clockSkewSeconds;

  if (claims.iss !== TRACKER_CONFIG.jwt.issuer) {
    return fail('AUTH_TOKEN_INVALID', 'Token issuer claim is invalid');
  }
  if (claims.aud !== TRACKER_CONFIG.jwt.audience) {
    return fail('AUTH_TOKEN_INVALID', 'Token audience claim is invalid');
  }
  if (typeof claims.exp !== 'number' || nowSec > claims.exp + skew) {
    return fail('AUTH_TOKEN_EXPIRED', 'Authentication token has expired');
  }
  if (typeof claims.nbf === 'number' && nowSec < claims.nbf - skew) {
    return fail('AUTH_TOKEN_INVALID', 'Authentication token is not yet valid');
  }
  if (typeof claims.sub !== 'string' || !claims.sub.trim()) {
    return fail('AUTH_CLAIMS_INVALID', 'Token subject claim is missing');
  }

  const rawRoles = Array.isArray(claims.roles) ? claims.roles : [];
  const validRoles = rawRoles.filter(
    (r): r is RoleName => typeof r === 'string' && TRACKER_CONFIG.roles.includes(r as RoleName)
  );
  if (validRoles.length === 0) {
    return fail('AUTH_CLAIMS_INVALID', 'Token roles claim is missing or unrecognized');
  }

  return {
    valid: true,
    verifyTimeMs: Number((performance.now() - start).toFixed(3)),
    header,
    claims: {
      jti: typeof claims.jti === 'string' ? claims.jti : '',
      iss: String(claims.iss),
      aud: String(claims.aud),
      sub: claims.sub.trim(),
      iat: typeof claims.iat === 'number' ? claims.iat : nowSec,
      nbf: typeof claims.nbf === 'number' ? claims.nbf : nowSec,
      exp: claims.exp,
      roles: validRoles,
      customerId: typeof claims.customerId === 'string' && claims.customerId.trim() ? claims.customerId.trim() : undefined,
      courierId: typeof claims.courierId === 'string' && claims.courierId.trim() ? claims.courierId.trim() : undefined,
    },
  };
}

export function forgeTamperedPayload(token: string): string {
  const parts = token.split('.');
  if (parts.length !== 3) return token;
  try {
    const json = JSON.parse(decoder.decode(fromBase64Url(parts[1]))) as Record<string, unknown>;
    json.roles = ['ROLE_ADMIN'];
    const encoded = toBase64Url(encoder.encode(JSON.stringify(json)));
    return `${parts[0]}.${encoded}.${parts[2]}`;
  } catch {
    return token;
  }
}

export function buildUnsignedAlgNoneToken(subject: string): string {
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'none', typ: 'JWT' })));
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        sub: subject,
        iss: TRACKER_CONFIG.jwt.issuer,
        aud: TRACKER_CONFIG.jwt.audience,
        roles: ['ROLE_ADMIN'],
        exp: Math.floor(Date.now() / 1000) + 900,
      })
    )
  );
  return `${header}.${payload}.`;
}
