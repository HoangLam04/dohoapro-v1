import type { D1Database, Env } from './types';

export const SESSION_COOKIE_NAME = 'dhp_session';
export const CSRF_COOKIE_NAME = 'dhp_csrf';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: HeadersInit
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  if (extraHeaders) {
    const incoming = new Headers(extraHeaders);
    incoming.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') {
        headers.append(key, value);
      } else {
        headers.set(key, value);
      }
    });
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') || '';
  const map: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim().toLowerCase() === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return true;
  }
}

export function buildCookie(
  name: string,
  value: string,
  options: {
    httpOnly?: boolean;
    maxAge?: number;
    secure: boolean;
    sameSite?: 'Lax' | 'Strict' | 'None';
  }
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/'];
  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
    if (options.maxAge === 0) {
      parts.push('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
  }
  if (options.httpOnly) parts.push('HttpOnly');
  if (options.secure) {
    parts.push('Secure');
    parts.push(`SameSite=${options.sameSite || 'None'}`);
    if ((options.sameSite || 'None') === 'None') {
      parts.push('Partitioned');
    }
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

/**
 * Verify Origin / Referer and CSRF token on state-changing requests.
 */
export function verifyCsrf(
  request: Request,
  env: Env,
  sessionCsrfToken?: string
): { ok: boolean; error?: string } {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true };
  }

  const origin = request.headers.get('origin');
  const reqUrl = new URL(request.url);
  if (origin) {
    const allowed = new Set<string>([reqUrl.origin]);
    if (env.APP_URL) {
      try {
        allowed.add(new URL(env.APP_URL).origin);
      } catch {
        // ignore invalid APP_URL
      }
    }
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (host) {
      allowed.add(`https://${host}`);
      allowed.add(`http://${host}`);
    }
    if (!allowed.has(origin)) {
      return { ok: false, error: 'Yêu cầu bị từ chối do Origin không hợp lệ (CSRF).' };
    }
  }

  // Require custom header on all mutating API calls
  const xReqWith = request.headers.get('x-requested-with');
  const headerCsrf = request.headers.get('x-csrf-token') || '';
  const cookies = parseCookies(request);
  const cookieCsrf = cookies[CSRF_COOKIE_NAME] || '';

  if (sessionCsrfToken) {
    if (!headerCsrf || headerCsrf !== sessionCsrfToken) {
      return { ok: false, error: 'Phiên làm việc hoặc mã bảo mật CSRF không hợp lệ.' };
    }
    if (cookieCsrf && cookieCsrf !== sessionCsrfToken) {
      return { ok: false, error: 'Mã bảo mật CSRF không khớp.' };
    }
  } else if (xReqWith !== 'XMLHttpRequest' && !headerCsrf) {
    return { ok: false, error: 'Thiếu header bảo mật CSRF.' };
  }

  return { ok: true };
}

/**
 * D1-backed sliding window rate limiter (Cloudflare Workers safe).
 */
export async function checkRateLimit(
  db: D1Database,
  bucket: string,
  identifier: string,
  maxRequests: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const now = Math.floor(Date.now() / 1000);
  const key = `${bucket}:${identifier}`;

  const existing = await db
    .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; reset_at: number }>();

  if (!existing || existing.reset_at <= now) {
    const resetAt = now + windowSeconds;
    await db
      .prepare(
        'INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, reset_at = excluded.reset_at'
      )
      .bind(key, resetAt)
      .run();
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, retryAfterSec: Math.max(1, existing.reset_at - now) };
  }

  await db
    .prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?')
    .bind(key)
    .run();

  return { allowed: true, retryAfterSec: 0 };
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Mật khẩu phải có ít nhất 8 ký tự.';
  }
  if (password.length > 128) {
    return 'Mật khẩu tối đa 128 ký tự.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Mật khẩu cần chứa ít nhất 1 chữ cái và 1 chữ số.';
  }
  return null;
}

export function sanitizeSafeUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

export async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text) return {} as T;
    if (text.length > 512_000) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
