import {
  clearSessionHeaders,
  createSessionHeaders,
  getAuthContext,
  resolveUserWithVip,
  writeAuditLog,
} from '../lib/auth';
import {
  generateId,
  hashPassword,
  randomToken,
  sha256Hex,
  verifyPassword,
} from '../lib/crypto';
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  jsonResponse,
  readJsonBody,
  sanitizeSafeUrl,
  validatePasswordStrength,
  verifyCsrf,
} from '../lib/security';
import type { Env, UserRow } from '../lib/types';

export async function handleAuthRoutes(
  request: Request,
  env: Env,
  path: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const ip = getClientIp(request);

  // GET /api/auth/me
  if (path === '/api/auth/me' && method === 'GET') {
    const auth = await getAuthContext(request, env);
    if (!auth) {
      return jsonResponse({ authenticated: false, user: null, csrfToken: null });
    }
    return jsonResponse({
      authenticated: true,
      user: auth.user,
      csrfToken: auth.csrfToken,
    });
  }

  // GET /api/auth/bootstrap-status
  if (path === '/api/auth/bootstrap-status' && method === 'GET') {
    const adminRow = await env.DB.prepare(
      `SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`
    ).first<{ id: string }>();
    return jsonResponse({
      hasAdmin: Boolean(adminRow),
      requiresSecret: Boolean(env.ADMIN_BOOTSTRAP_SECRET),
    });
  }

  // POST /api/auth/bootstrap-admin (One-time setup when no ADMIN exists)
  if (path === '/api/auth/bootstrap-admin' && method === 'POST') {
    const csrf = verifyCsrf(request, env);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'bootstrap_admin', ip, 5, 600);
    if (!rl.allowed) {
      return jsonResponse({ error: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' }, 429);
    }

    const existingAdmin = await env.DB.prepare(
      `SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`
    ).first<{ id: string }>();
    if (existingAdmin) {
      return jsonResponse(
        { error: 'Hệ thống đã có tài khoản Quản trị viên. Không thể khởi tạo thêm.' },
        409
      );
    }

    const body = await readJsonBody<{
      email?: string;
      password?: string;
      displayName?: string;
      bootstrapSecret?: string;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu JSON không hợp lệ.' }, 400);

    if (env.ADMIN_BOOTSTRAP_SECRET && body.bootstrapSecret !== env.ADMIN_BOOTSTRAP_SECRET) {
      return jsonResponse({ error: 'Mã bí mật khởi tạo Admin không chính xác.' }, 403);
    }

    const email = (body.email || '').trim().toLowerCase();
    const displayName = (body.displayName || '').trim() || 'Quản trị viên DoHoa Pro';
    const password = body.password || '';

    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Email không hợp lệ.' }, 400);
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) return jsonResponse({ error: pwErr }, 400);

    const existingEmail = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (existingEmail) {
      return jsonResponse({ error: 'Email này đã tồn tại trong hệ thống.' }, 409);
    }

    const userId = generateId('usr');
    const passwordHash = await hashPassword(password);
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, avatar_url, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'ADMIN', 1, ?, ?)`
    )
      .bind(
        userId,
        email,
        passwordHash,
        displayName.slice(0, 80),
        'https://tongxuantrung.github.io/Blogger/SVG/DoHoa%20Pro%20v2.svg',
        nowIso,
        nowIso
      )
      .run();

    const { headers, csrfToken } = await createSessionHeaders(request, env, userId);
    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(userId)
      .first<UserRow>();
    const safeUser = userRow ? await resolveUserWithVip(env.DB, userRow) : null;

    await writeAuditLog(env.DB, {
      actorUserId: userId,
      action: 'ADMIN_BOOTSTRAP',
      targetType: 'user',
      targetId: userId,
      ipAddress: ip,
    });

    return jsonResponse({ user: safeUser, csrfToken }, 201, headers);
  }

  // POST /api/auth/register
  if (path === '/api/auth/register' && method === 'POST') {
    const csrf = verifyCsrf(request, env);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'register', ip, 10, 600);
    if (!rl.allowed) {
      return jsonResponse(
        { error: `Quá nhiều lượt đăng ký. Vui lòng thử lại sau ${rl.retryAfterSec} giây.` },
        429
      );
    }

    const body = await readJsonBody<{
      email?: string;
      password?: string;
      displayName?: string;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const email = (body.email || '').trim().toLowerCase();
    const displayName = (body.displayName || '').trim();
    const password = body.password || '';

    if (!displayName || displayName.length < 2 || displayName.length > 80) {
      return jsonResponse({ error: 'Tên hiển thị phải từ 2 đến 80 ký tự.' }, 400);
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Địa chỉ email không hợp lệ.' }, 400);
    }
    const pwErr = validatePasswordStrength(password);
    if (pwErr) return jsonResponse({ error: pwErr }, 400);

    const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?')
      .bind(email)
      .first<{ id: string }>();
    if (existing) {
      return jsonResponse({ error: 'Email này đã được đăng ký.' }, 409);
    }

    const userId = generateId('usr');
    const passwordHash = await hashPassword(password);
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO users (id, email, password_hash, display_name, avatar_url, role, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', 'FREE', 1, ?, ?)`
    )
      .bind(userId, email, passwordHash, displayName, nowIso, nowIso)
      .run();

    const { headers, csrfToken } = await createSessionHeaders(request, env, userId);
    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(userId)
      .first<UserRow>();
    const safeUser = userRow ? await resolveUserWithVip(env.DB, userRow) : null;

    await writeAuditLog(env.DB, {
      actorUserId: userId,
      action: 'USER_REGISTER',
      targetType: 'user',
      targetId: userId,
      ipAddress: ip,
    });

    return jsonResponse({ user: safeUser, csrfToken }, 201, headers);
  }

  // POST /api/auth/login
  if (path === '/api/auth/login' && method === 'POST') {
    const csrf = verifyCsrf(request, env);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'login', ip, 12, 300);
    if (!rl.allowed) {
      return jsonResponse(
        { error: `Quá nhiều lần đăng nhập thất bại. Thử lại sau ${rl.retryAfterSec} giây.` },
        429
      );
    }

    const body = await readJsonBody<{ email?: string; password?: string }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!isValidEmail(email) || !password) {
      return jsonResponse({ error: 'Email hoặc mật khẩu không chính xác.' }, 401);
    }

    const userRow = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<UserRow>();

    if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
      return jsonResponse({ error: 'Email hoặc mật khẩu không chính xác.' }, 401);
    }
    if (userRow.is_active !== 1) {
      return jsonResponse({ error: 'Tài khoản của bạn đã bị tạm khoá. Vui lòng liên hệ hỗ trợ.' }, 403);
    }

    const { headers, csrfToken } = await createSessionHeaders(request, env, userRow.id);
    const safeUser = await resolveUserWithVip(env.DB, userRow);

    await writeAuditLog(env.DB, {
      actorUserId: userRow.id,
      action: 'USER_LOGIN',
      targetType: 'user',
      targetId: userRow.id,
      ipAddress: ip,
    });

    return jsonResponse({ user: safeUser, csrfToken }, 200, headers);
  }

  // POST /api/auth/logout
  if (path === '/api/auth/logout' && method === 'POST') {
    const auth = await getAuthContext(request, env);
    if (auth) {
      const csrf = verifyCsrf(request, env, auth.csrfToken);
      if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

      await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), auth.sessionId)
        .run();
    }
    return jsonResponse({ ok: true }, 200, clearSessionHeaders(request));
  }

  // POST /api/auth/forgot-password
  if (path === '/api/auth/forgot-password' && method === 'POST') {
    const csrf = verifyCsrf(request, env);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'forgot_pw', ip, 5, 600);
    if (!rl.allowed) {
      return jsonResponse(
        { error: `Vui lòng đợi ${rl.retryAfterSec} giây trước khi gửi yêu cầu tiếp theo.` },
        429
      );
    }

    const body = await readJsonBody<{ email?: string }>(request);
    const email = (body?.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Vui lòng nhập địa chỉ email hợp lệ.' }, 400);
    }

    const userRow = await env.DB.prepare('SELECT id, email FROM users WHERE email = ? LIMIT 1')
      .bind(email)
      .first<{ id: string; email: string }>();

    if (userRow) {
      const rawToken = randomToken(32);
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour

      // Invalidate previous unused tokens for this user
      await env.DB.prepare(
        `UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL`
      )
        .bind(new Date().toISOString(), userRow.id)
        .run();

      await env.DB.prepare(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
         VALUES (?, ?, ?, ?)`
      )
        .bind(generateId('rst'), userRow.id, tokenHash, expiresAt)
        .run();

      await writeAuditLog(env.DB, {
        actorUserId: userRow.id,
        action: 'PASSWORD_RESET_REQUESTED',
        targetType: 'user',
        targetId: userRow.id,
        ipAddress: ip,
      });

      // Log reset URL server-side for operators until SMTP/Resend email integration is connected
      const origin = env.APP_URL || new URL(request.url).origin;
      console.info(
        `[DoHoaPro Password Reset] User ${userRow.email}: ${origin}/reset-password?token=${rawToken}`
      );
    }

    // Always return uniform message to prevent account enumeration
    return jsonResponse({
      ok: true,
      message:
        'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu có hiệu lực 60 phút đã được tạo. Kiểm tra hộp thư (hoặc cấu hình dịch vụ gửi mail trong môi trường triển khai).',
    });
  }

  // POST /api/auth/reset-password
  if (path === '/api/auth/reset-password' && method === 'POST') {
    const csrf = verifyCsrf(request, env);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'reset_pw', ip, 8, 600);
    if (!rl.allowed) {
      return jsonResponse({ error: 'Quá nhiều yêu cầu đặt lại mật khẩu. Thử lại sau.' }, 429);
    }

    const body = await readJsonBody<{ token?: string; newPassword?: string }>(request);
    const rawToken = (body?.token || '').trim();
    const newPassword = body?.newPassword || '';

    if (!rawToken || rawToken.length < 20) {
      return jsonResponse({ error: 'Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' }, 400);
    }
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) return jsonResponse({ error: pwErr }, 400);

    const tokenHash = await sha256Hex(rawToken);
    const nowIso = new Date().toISOString();

    const record = await env.DB.prepare(
      `SELECT id, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = ? LIMIT 1`
    )
      .bind(tokenHash)
      .first<{ id: string; user_id: string; expires_at: string; used_at: string | null }>();

    if (!record || record.used_at || record.expires_at <= nowIso) {
      return jsonResponse({ error: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' }, 400);
    }

    const newHash = await hashPassword(newPassword);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
        newHash,
        nowIso,
        record.user_id
      ),
      env.DB.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').bind(
        nowIso,
        record.id
      ),
      env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(
        nowIso,
        record.user_id
      ),
    ]);

    await writeAuditLog(env.DB, {
      actorUserId: record.user_id,
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'user',
      targetId: record.user_id,
      ipAddress: ip,
    });

    return jsonResponse({
      ok: true,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.',
    });
  }

  // Authenticated profile / password / session endpoints
  const auth = await getAuthContext(request, env);

  // PATCH /api/auth/profile
  if (path === '/api/auth/profile' && method === 'PATCH') {
    if (!auth) return jsonResponse({ error: 'Bạn cần đăng nhập để thực hiện thao tác này.' }, 401);
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const body = await readJsonBody<{
      displayName?: string;
      email?: string;
      avatarUrl?: string;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const displayName = (body.displayName ?? auth.user.displayName).trim();
    const email = (body.email ?? auth.user.email).trim().toLowerCase();
    const avatarUrl =
      body.avatarUrl !== undefined ? sanitizeSafeUrl(body.avatarUrl) : auth.user.avatarUrl;

    if (displayName.length < 2 || displayName.length > 80) {
      return jsonResponse({ error: 'Tên hiển thị phải từ 2 đến 80 ký tự.' }, 400);
    }
    if (!isValidEmail(email)) {
      return jsonResponse({ error: 'Email không hợp lệ.' }, 400);
    }

    if (email !== auth.user.email) {
      const taken = await env.DB.prepare('SELECT id FROM users WHERE email = ? AND id != ?')
        .bind(email, auth.user.id)
        .first<{ id: string }>();
      if (taken) {
        return jsonResponse({ error: 'Email này đã được sử dụng bởi tài khoản khác.' }, 409);
      }
    }

    const nowIso = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE users SET display_name = ?, email = ?, avatar_url = ?, updated_at = ? WHERE id = ?`
    )
      .bind(displayName, email, avatarUrl, nowIso, auth.user.id)
      .run();

    const updatedRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(auth.user.id)
      .first<UserRow>();
    const safeUser = updatedRow ? await resolveUserWithVip(env.DB, updatedRow) : auth.user;

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'PROFILE_UPDATED',
      targetType: 'user',
      targetId: auth.user.id,
      ipAddress: ip,
    });

    return jsonResponse({ user: safeUser });
  }

  // POST /api/auth/change-password
  if (path === '/api/auth/change-password' && method === 'POST') {
    if (!auth) return jsonResponse({ error: 'Bạn cần đăng nhập để đổi mật khẩu.' }, 401);
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const body = await readJsonBody<{ currentPassword?: string; newPassword?: string }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const currentPassword = body.currentPassword || '';
    const newPassword = body.newPassword || '';
    const pwErr = validatePasswordStrength(newPassword);
    if (pwErr) return jsonResponse({ error: pwErr }, 400);

    const userRow = await env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(auth.user.id)
      .first<UserRow>();
    if (!userRow || !(await verifyPassword(currentPassword, userRow.password_hash))) {
      return jsonResponse({ error: 'Mật khẩu hiện tại không chính xác.' }, 400);
    }

    const nowIso = new Date().toISOString();
    const newHash = await hashPassword(newPassword);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').bind(
        newHash,
        nowIso,
        auth.user.id
      ),
      env.DB.prepare(
        'UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND id != ? AND revoked_at IS NULL'
      ).bind(nowIso, auth.user.id, auth.sessionId),
    ]);

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'PASSWORD_CHANGED',
      targetType: 'user',
      targetId: auth.user.id,
      ipAddress: ip,
    });

    return jsonResponse({
      ok: true,
      message: 'Đổi mật khẩu thành công. Các phiên đăng nhập trên thiết bị khác đã được thu hồi.',
    });
  }

  // GET /api/auth/sessions
  if (path === '/api/auth/sessions' && method === 'GET') {
    if (!auth) return jsonResponse({ error: 'Chưa đăng nhập.' }, 401);
    const nowIso = new Date().toISOString();
    const { results } = await env.DB.prepare(
      `SELECT id, ip_address, user_agent, created_at, last_seen_at, expires_at
       FROM sessions
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY last_seen_at DESC`
    )
      .bind(auth.user.id, nowIso)
      .all<{
        id: string;
        ip_address: string;
        user_agent: string;
        created_at: string;
        last_seen_at: string;
        expires_at: string;
      }>();

    return jsonResponse({
      sessions: results.map((s) => ({
        id: s.id,
        ipAddress: s.ip_address,
        userAgent: s.user_agent,
        createdAt: s.created_at,
        lastSeenAt: s.last_seen_at,
        expiresAt: s.expires_at,
        isCurrent: s.id === auth.sessionId,
      })),
    });
  }

  // DELETE /api/auth/sessions/:id
  const sessionMatch = /^\/api\/auth\/sessions\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (sessionMatch && method === 'DELETE') {
    if (!auth) return jsonResponse({ error: 'Chưa đăng nhập.' }, 401);
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const targetId = sessionMatch[1];
    await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ?')
      .bind(new Date().toISOString(), targetId, auth.user.id)
      .run();

    const extra = targetId === auth.sessionId ? clearSessionHeaders(request) : undefined;
    return jsonResponse({ ok: true, revokedCurrent: targetId === auth.sessionId }, 200, extra);
  }

  // GET /api/auth/downloads
  if (path === '/api/auth/downloads' && method === 'GET') {
    if (!auth) return jsonResponse({ error: 'Chưa đăng nhập.' }, 401);
    const { results } = await env.DB.prepare(
      `SELECT d.id, d.status, d.created_at, r.id AS resource_id, r.title, r.access_level, r.file_size, r.file_format
       FROM downloads d
       JOIN resources r ON r.id = d.resource_id
       WHERE d.user_id = ?
       ORDER BY d.created_at DESC
       LIMIT 50`
    )
      .bind(auth.user.id)
      .all();

    return jsonResponse({ downloads: results });
  }

  return null;
}
