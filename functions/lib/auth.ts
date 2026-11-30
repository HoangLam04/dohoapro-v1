import { generateId, randomToken, sha256Hex } from './crypto';
import {
  buildCookie,
  CSRF_COOKIE_NAME,
  getClientIp,
  isHttpsRequest,
  parseCookies,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from './security';
import type { AuthContext, D1Database, Env, SafeUser, UserRole, UserRow } from './types';

export interface ActiveSubInfo {
  expires_at: string;
  plan_name: string;
}

/**
 * Evaluates active VIP subscription from D1 and automatically downgrades
 * expired VIP users back to FREE so expired plans never retain VIP access.
 */
export async function resolveUserWithVip(db: D1Database, user: UserRow): Promise<SafeUser> {
  const nowIso = new Date().toISOString();

  // Auto-mark expired active subscriptions
  await db
    .prepare(
      `UPDATE subscriptions
       SET status = 'Expired'
       WHERE user_id = ? AND status = 'Active' AND expires_at <= ?`
    )
    .bind(user.id, nowIso)
    .run();

  const activeSub = await db
    .prepare(
      `SELECT s.expires_at, p.name AS plan_name
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = ? AND s.status = 'Active' AND s.expires_at > ?
       ORDER BY s.expires_at DESC
       LIMIT 1`
    )
    .bind(user.id, nowIso)
    .first<ActiveSubInfo>();

  let currentRole: UserRole = user.role;

  // Automatic downgrade if user.role is VIP but no active non-expired subscription remains
  if (currentRole === 'VIP' && !activeSub) {
    currentRole = 'FREE';
    await db
      .prepare(`UPDATE users SET role = 'FREE', updated_at = ? WHERE id = ? AND role = 'VIP'`)
      .bind(nowIso, user.id)
      .run();
  } else if (currentRole === 'FREE' && activeSub) {
    currentRole = 'VIP';
    await db
      .prepare(`UPDATE users SET role = 'VIP', updated_at = ? WHERE id = ? AND role = 'FREE'`)
      .bind(nowIso, user.id)
      .run();
  }

  const effectiveRole: UserRole =
    currentRole === 'ADMIN' ? 'ADMIN' : activeSub ? 'VIP' : 'FREE';

  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    avatarUrl: user.avatar_url || '',
    role: currentRole,
    effectiveRole,
    vipActive: effectiveRole === 'ADMIN' || Boolean(activeSub),
    vipExpiresAt: activeSub ? activeSub.expires_at : null,
    vipPlanName: activeSub ? activeSub.plan_name : null,
    createdAt: user.created_at,
  };
}

export async function getAuthContext(request: Request, env: Env): Promise<AuthContext | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = await sha256Hex(rawToken);
  const nowIso = new Date().toISOString();

  const row = await env.DB.prepare(
    `SELECT
       s.id AS session_id,
       s.csrf_token AS csrf_token,
       s.expires_at AS session_expires_at,
       s.revoked_at AS session_revoked_at,
       u.id, u.email, u.password_hash, u.display_name, u.avatar_url, u.role, u.is_active, u.created_at, u.updated_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
     LIMIT 1`
  )
    .bind(tokenHash)
    .first<
      UserRow & {
        session_id: string;
        csrf_token: string;
        session_expires_at: string;
        session_revoked_at: string | null;
      }
    >();

  if (!row) return null;
  if (row.session_revoked_at || row.session_expires_at <= nowIso || row.is_active !== 1) {
    return null;
  }

  // Update last_seen_at opportunistically
  await env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
    .bind(nowIso, row.session_id)
    .run();

  const safeUser = await resolveUserWithVip(env.DB, row);

  return {
    user: safeUser,
    sessionId: row.session_id,
    csrfToken: row.csrf_token,
  };
}

export async function createSessionHeaders(
  request: Request,
  env: Env,
  userId: string
): Promise<{ headers: Headers; csrfToken: string; sessionId: string }> {
  const rawToken = randomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const csrfToken = randomToken(24);
  const sessionId = generateId('ses');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_SECONDS * 1000).toISOString();
  const ip = getClientIp(request);
  const ua = (request.headers.get('user-agent') || '').slice(0, 280);

  await env.DB.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, csrf_token, ip_address, user_agent, expires_at, created_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(sessionId, userId, tokenHash, csrfToken, ip, ua, expiresAt, now.toISOString(), now.toISOString())
    .run();

  const secure = isHttpsRequest(request);
  const headers = new Headers();
  headers.append(
    'Set-Cookie',
    buildCookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      secure,
      maxAge: SESSION_MAX_AGE_SECONDS,
      sameSite: 'None',
    })
  );
  headers.append(
    'Set-Cookie',
    buildCookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      secure,
      maxAge: SESSION_MAX_AGE_SECONDS,
      sameSite: 'None',
    })
  );

  return { headers, csrfToken, sessionId };
}

export function clearSessionHeaders(request: Request): Headers {
  const secure = isHttpsRequest(request);
  const headers = new Headers();
  headers.append(
    'Set-Cookie',
    buildCookie(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      secure,
      maxAge: 0,
      sameSite: 'None',
    })
  );
  headers.append(
    'Set-Cookie',
    buildCookie(CSRF_COOKIE_NAME, '', {
      httpOnly: false,
      secure,
      maxAge: 0,
      sameSite: 'None',
    })
  );
  return headers;
}

export async function writeAuditLog(
  db: D1Database,
  entry: {
    actorUserId: string | null;
    action: string;
    targetType?: string;
    targetId?: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json, ip_address)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId('log'),
        entry.actorUserId,
        entry.action,
        entry.targetType || '',
        entry.targetId || '',
        JSON.stringify(entry.metadata || {}),
        entry.ipAddress || ''
      )
      .run();
  } catch {
    // Non-blocking audit logging
  }
}

export function hasVipAccess(auth: AuthContext | null): boolean {
  if (!auth) return false;
  return auth.user.effectiveRole === 'VIP' || auth.user.effectiveRole === 'ADMIN';
}

export function isAdmin(auth: AuthContext | null): boolean {
  if (!auth) return false;
  return auth.user.effectiveRole === 'ADMIN';
}
