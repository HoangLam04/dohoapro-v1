import { base64UrlEncode } from './crypto';
import type { Env } from './types';

/**
 * Pure Web Crypto Google Drive API v3 client for Cloudflare Workers.
 * Supports:
 *   1) Service Account RS256 JWT -> OAuth2 access token (Recommended)
 *   2) OAuth2 Refresh Token -> access token
 * Never leaks access tokens, private keys, or private Google Drive URLs to clients.
 */

let cachedAccessToken: { token: string; expiresAt: number } | null = null;

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getServiceAccountToken(email: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/drive.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const keyData = pemToArrayBuffer(privateKeyPem);
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signingInput)
  );
  const assertion = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error('Không thể xác thực Google Drive Service Account.');
  }

  const data = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Phản hồi Google OAuth không chứa access_token.');
  }

  cachedAccessToken = {
    token: data.access_token,
    expiresAt: Date.now() + ((data.expires_in || 3600) - 120) * 1000,
  };
  return data.access_token;
}

async function getRefreshTokenAccess(
  clientId: string,
  clientSecret: string,
  refreshToken: string
): Promise<string> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!tokenRes.ok) {
    throw new Error('Không thể làm mới Google Drive OAuth token.');
  }

  const data = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Không nhận được access_token từ Google OAuth.');
  }

  cachedAccessToken = {
    token: data.access_token,
    expiresAt: Date.now() + ((data.expires_in || 3600) - 120) * 1000,
  };
  return data.access_token;
}

export function isGoogleDriveConfigured(env: Env): boolean {
  const hasSA = Boolean(
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY &&
      !env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.includes('REPLACE_WITH_')
  );
  const hasRefresh = Boolean(
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_DRIVE_REFRESH_TOKEN
  );
  return hasSA || hasRefresh;
}

async function getAccessToken(env: Env): Promise<string> {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now()) {
    return cachedAccessToken.token;
  }

  if (
    env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
    env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY &&
    !env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.includes('REPLACE_WITH_')
  ) {
    return getServiceAccountToken(
      env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
    );
  }

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_DRIVE_REFRESH_TOKEN) {
    return getRefreshTokenAccess(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      env.GOOGLE_DRIVE_REFRESH_TOKEN
    );
  }

  throw new Error('GOOGLE_DRIVE_NOT_CONFIGURED');
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .replace(/[/\\?%*:|"<>]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'dohoapro-resource';
}

/**
 * Fetches file metadata + binary stream directly from Google Drive API v3
 * and proxies the stream to the authorized client.
 */
export async function streamGoogleDriveFile(
  env: Env,
  fileId: string,
  fallbackTitle: string
): Promise<Response> {
  if (!/^[a-zA-Z0-9_-]{10,120}$/.test(fileId)) {
    return new Response(
      JSON.stringify({ error: 'Google Drive File ID không hợp lệ.' }),
      { status: 400, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const accessToken = await getAccessToken(env);

  // 1. Get file metadata (name, mimeType, size)
  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!metaRes.ok) {
    return new Response(
      JSON.stringify({
        error: 'Không tìm thấy tệp trên Google Drive hoặc tài khoản dịch vụ chưa được chia sẻ quyền xem.',
      }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const meta = (await metaRes.json()) as { name?: string; mimeType?: string; size?: string };
  const fileName = sanitizeFilename(meta.name || fallbackTitle);

  // 2. Stream binary content through backend proxy (never exposes Drive URL or token)
  const fileRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!fileRes.ok || !fileRes.body) {
    return new Response(
      JSON.stringify({ error: 'Không thể tải dữ liệu tệp từ Google Drive.' }),
      { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  }

  const headers = new Headers({
    'Content-Type': meta.mimeType || 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${fileName.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  if (meta.size) {
    headers.set('Content-Length', meta.size);
  }

  return new Response(fileRes.body, { status: 200, headers });
}
