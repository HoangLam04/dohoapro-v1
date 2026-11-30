import { getAuthContext, isAdmin, writeAuditLog } from '../lib/auth';
import { generateId } from '../lib/crypto';
import { isGoogleDriveConfigured } from '../lib/gdrive';
import {
  getClientIp,
  jsonResponse,
  readJsonBody,
  sanitizeSafeUrl,
  slugify,
  verifyCsrf,
} from '../lib/security';
import type { Env, UserRole } from '../lib/types';

export async function handleAdminRoutes(
  request: Request,
  env: Env,
  path: string
): Promise<Response | null> {
  if (!path.startsWith('/api/admin')) return null;

  const method = request.method.toUpperCase();
  const ip = getClientIp(request);

  // Strict Backend RBAC Check for ALL /api/admin/* endpoints
  const auth = await getAuthContext(request, env);
  if (!auth) {
    return jsonResponse({ error: 'Vui lòng đăng nhập tài khoản Quản trị viên.' }, 401);
  }
  if (!isAdmin(auth)) {
    return jsonResponse({ error: 'Truy cập bị từ chối. Yêu cầu quyền ADMIN.' }, 403);
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);
  }

  // GET /api/admin/overview
  if (path === '/api/admin/overview' && method === 'GET') {
    const nowIso = new Date().toISOString();
    const [usersC, vipC, resC, postsC, txSuccess, txPending, dlC] = await Promise.all([
      env.DB.prepare('SELECT COUNT(*) AS c FROM users').first<{ c: number }>(),
      env.DB.prepare(
        `SELECT COUNT(DISTINCT user_id) AS c FROM subscriptions WHERE status = 'Active' AND expires_at > ?`
      )
        .bind(nowIso)
        .first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS c FROM resources').first<{ c: number }>(),
      env.DB.prepare('SELECT COUNT(*) AS c FROM blog_posts').first<{ c: number }>(),
      env.DB.prepare(
        `SELECT COUNT(*) AS c, COALESCE(SUM(amount_vnd), 0) AS total FROM transactions WHERE status = 'Success'`
      ).first<{ c: number; total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM transactions WHERE status = 'Pending'`).first<{
        c: number;
      }>(),
      env.DB.prepare(`SELECT COUNT(*) AS c FROM downloads WHERE status = 'ALLOWED'`).first<{
        c: number;
      }>(),
    ]);

    return jsonResponse({
      stats: {
        totalUsers: usersC?.c || 0,
        activeVips: vipC?.c || 0,
        totalResources: resC?.c || 0,
        totalPosts: postsC?.c || 0,
        paidTransactions: txSuccess?.c || 0,
        totalRevenueVnd: txSuccess?.total || 0,
        pendingTransactions: txPending?.c || 0,
        totalDownloads: dlC?.c || 0,
      },
      integrations: {
        googleDriveConfigured: isGoogleDriveConfigured(env),
        webhookConfigured: Boolean(
          env.PAYMENT_WEBHOOK_SECRET && !env.PAYMENT_WEBHOOK_SECRET.includes('REPLACE_WITH_')
        ),
      },
    });
  }

  // ==================== USERS ====================
  if (path === '/api/admin/users' && method === 'GET') {
    const nowIso = new Date().toISOString();
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.is_active, u.created_at,
              (SELECT MAX(s.expires_at) FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'Active' AND s.expires_at > ?) AS vip_expires_at
       FROM users u
       ORDER BY u.created_at DESC
       LIMIT 200`
    )
      .bind(nowIso)
      .all();

    return jsonResponse({ users: results });
  }

  const userMatch = /^\/api\/admin\/users\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (userMatch && method === 'PATCH') {
    const targetId = userMatch[1];
    const body = await readJsonBody<{
      role?: UserRole;
      isActive?: boolean;
      grantVipDays?: number;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const existing = await env.DB.prepare('SELECT id, role, is_active FROM users WHERE id = ?')
      .bind(targetId)
      .first<{ id: string; role: UserRole; is_active: number }>();
    if (!existing) return jsonResponse({ error: 'Người dùng không tồn tại.' }, 404);

    if (targetId === auth.user.id && (body.isActive === false || (body.role && body.role !== 'ADMIN'))) {
      return jsonResponse({ error: 'Không thể tự hạ quyền hoặc tự khoá tài khoản Admin hiện tại.' }, 400);
    }

    const nowIso = new Date().toISOString();
    const nextRole: UserRole =
      body.role && ['FREE', 'VIP', 'ADMIN'].includes(body.role) ? body.role : existing.role;
    const nextActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active;

    await env.DB.prepare('UPDATE users SET role = ?, is_active = ?, updated_at = ? WHERE id = ?')
      .bind(nextRole, nextActive, nowIso, targetId)
      .run();

    // If admin downgrades user to FREE, cancel active subscriptions
    if (nextRole === 'FREE') {
      await env.DB.prepare(
        `UPDATE subscriptions SET status = 'Cancelled' WHERE user_id = ? AND status = 'Active'`
      )
        .bind(targetId)
        .run();
    }

    // If admin grants VIP days or promotes to VIP without active subscription
    const grantDays = Number(body.grantVipDays || 0);
    if (grantDays > 0 && grantDays <= 3650) {
      const defaultPlan = await env.DB.prepare('SELECT id FROM plans ORDER BY sort_order ASC LIMIT 1')
        .first<{ id: string }>();
      if (defaultPlan) {
        const currentSub = await env.DB.prepare(
          `SELECT expires_at FROM subscriptions WHERE user_id = ? AND status = 'Active' AND expires_at > ? ORDER BY expires_at DESC LIMIT 1`
        )
          .bind(targetId, nowIso)
          .first<{ expires_at: string }>();
        const baseMs = currentSub ? new Date(currentSub.expires_at).getTime() : Date.now();
        const expiresAt = new Date(baseMs + grantDays * 24 * 60 * 60 * 1000).toISOString();
        await env.DB.prepare(
          `INSERT INTO subscriptions (id, user_id, plan_id, transaction_id, status, starts_at, expires_at, created_at)
           VALUES (?, ?, ?, NULL, 'Active', ?, ?, ?)`
        )
          .bind(generateId('sub'), targetId, defaultPlan.id, nowIso, expiresAt, nowIso)
          .run();
        if (nextRole === 'FREE') {
          await env.DB.prepare(`UPDATE users SET role = 'VIP', updated_at = ? WHERE id = ?`)
            .bind(nowIso, targetId)
            .run();
        }
      }
    }

    // Revoke sessions if user deactivated
    if (nextActive === 0) {
      await env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .bind(nowIso, targetId)
        .run();
    }

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_UPDATE_USER',
      targetType: 'user',
      targetId,
      metadata: { nextRole, nextActive, grantDays },
      ipAddress: ip,
    });

    return jsonResponse({ ok: true });
  }

  // ==================== PLANS ====================
  if (path === '/api/admin/plans' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT * FROM plans ORDER BY sort_order ASC').all();
    return jsonResponse({ plans: results });
  }

  if (path === '/api/admin/plans' && method === 'POST') {
    const body = await readJsonBody<{
      name?: string;
      description?: string;
      priceVnd?: number;
      originalPriceVnd?: number | null;
      durationDays?: number;
      badge?: string;
      features?: string[];
      sortOrder?: number;
    }>(request);
    if (!body || !body.name?.trim()) {
      return jsonResponse({ error: 'Tên gói VIP không được để trống.' }, 400);
    }
    const priceVnd = Math.max(0, Math.floor(Number(body.priceVnd || 0)));
    const durationDays = Math.max(1, Math.floor(Number(body.durationDays || 30)));
    const id = generateId('plan');
    const slug = `${slugify(body.name)}-${id.slice(-4)}`;

    await env.DB.prepare(
      `INSERT INTO plans (id, slug, name, description, price_vnd, original_price_vnd, duration_days, badge, features_json, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
      .bind(
        id,
        slug,
        body.name.trim(),
        (body.description || '').trim(),
        priceVnd,
        body.originalPriceVnd ? Math.floor(Number(body.originalPriceVnd)) : null,
        durationDays,
        (body.badge || '').trim(),
        JSON.stringify(Array.isArray(body.features) ? body.features : []),
        Math.floor(Number(body.sortOrder || 0))
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_CREATE_PLAN',
      targetType: 'plan',
      targetId: id,
      ipAddress: ip,
    });

    return jsonResponse({ ok: true, id }, 201);
  }

  const planMatch = /^\/api\/admin\/plans\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (planMatch && method === 'PATCH') {
    const planId = planMatch[1];
    const body = await readJsonBody<{
      name?: string;
      description?: string;
      priceVnd?: number;
      originalPriceVnd?: number | null;
      durationDays?: number;
      badge?: string;
      features?: string[];
      isActive?: boolean;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const existing = await env.DB.prepare('SELECT * FROM plans WHERE id = ?').bind(planId).first<Record<string, unknown>>();
    if (!existing) return jsonResponse({ error: 'Gói VIP không tồn tại.' }, 404);

    await env.DB.prepare(
      `UPDATE plans SET name = ?, description = ?, price_vnd = ?, original_price_vnd = ?, duration_days = ?, badge = ?, features_json = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(
        body.name?.trim() || existing.name,
        body.description !== undefined ? body.description.trim() : existing.description,
        body.priceVnd !== undefined ? Math.max(0, Math.floor(Number(body.priceVnd))) : existing.price_vnd,
        body.originalPriceVnd !== undefined
          ? body.originalPriceVnd
            ? Math.floor(Number(body.originalPriceVnd))
            : null
          : existing.original_price_vnd,
        body.durationDays !== undefined
          ? Math.max(1, Math.floor(Number(body.durationDays)))
          : existing.duration_days,
        body.badge !== undefined ? body.badge.trim() : existing.badge,
        body.features !== undefined ? JSON.stringify(body.features) : existing.features_json,
        body.isActive !== undefined ? (body.isActive ? 1 : 0) : existing.is_active,
        new Date().toISOString(),
        planId
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_UPDATE_PLAN',
      targetType: 'plan',
      targetId: planId,
      ipAddress: ip,
    });

    return jsonResponse({ ok: true });
  }

  // ==================== CATEGORIES ====================
  if (path === '/api/admin/categories' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM resource_categories ORDER BY sort_order ASC, name ASC'
    ).all();
    return jsonResponse({ categories: results });
  }

  if (path === '/api/admin/categories' && method === 'POST') {
    const body = await readJsonBody<{ name?: string; description?: string; sortOrder?: number }>(
      request
    );
    if (!body?.name?.trim()) return jsonResponse({ error: 'Tên danh mục không được để trống.' }, 400);
    const id = generateId('cat');
    const slug = `${slugify(body.name)}-${id.slice(-3)}`;
    await env.DB.prepare(
      `INSERT INTO resource_categories (id, slug, name, description, sort_order) VALUES (?, ?, ?, ?, ?)`
    )
      .bind(id, slug, body.name.trim(), (body.description || '').trim(), Number(body.sortOrder || 0))
      .run();
    return jsonResponse({ ok: true, id }, 201);
  }

  const catDelMatch = /^\/api\/admin\/categories\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (catDelMatch && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM resource_categories WHERE id = ?').bind(catDelMatch[1]).run();
    return jsonResponse({ ok: true });
  }

  // ==================== RESOURCES ====================
  if (path === '/api/admin/resources' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT r.*, c.name AS category_name
       FROM resources r
       LEFT JOIN resource_categories c ON c.id = r.category_id
       ORDER BY r.created_at DESC`
    ).all();
    return jsonResponse({ resources: results });
  }

  if (path === '/api/admin/resources' && method === 'POST') {
    const body = await readJsonBody<{
      title?: string;
      description?: string;
      thumbnailUrl?: string;
      categoryId?: string | null;
      fileSize?: string;
      fileFormat?: string;
      accessLevel?: 'FREE' | 'VIP';
      googleDriveFileId?: string;
    }>(request);
    if (!body?.title?.trim()) {
      return jsonResponse({ error: 'Tên tài nguyên không được để trống.' }, 400);
    }

    const id = generateId('res');
    const slug = `${slugify(body.title)}-${id.slice(-4)}`;
    const accessLevel = body.accessLevel === 'VIP' ? 'VIP' : 'FREE';

    await env.DB.prepare(
      `INSERT INTO resources (id, slug, title, description, thumbnail_url, category_id, file_size, file_format, access_level, google_drive_file_id, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
      .bind(
        id,
        slug,
        body.title.trim(),
        (body.description || '').trim(),
        sanitizeSafeUrl(body.thumbnailUrl || ''),
        body.categoryId || null,
        (body.fileSize || '').trim(),
        (body.fileFormat || '').trim(),
        accessLevel,
        (body.googleDriveFileId || '').trim()
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_CREATE_RESOURCE',
      targetType: 'resource',
      targetId: id,
      metadata: { accessLevel },
      ipAddress: ip,
    });

    return jsonResponse({ ok: true, id }, 201);
  }

  const resMatch = /^\/api\/admin\/resources\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (resMatch && method === 'PATCH') {
    const resId = resMatch[1];
    const body = await readJsonBody<{
      title?: string;
      description?: string;
      thumbnailUrl?: string;
      categoryId?: string | null;
      fileSize?: string;
      fileFormat?: string;
      accessLevel?: 'FREE' | 'VIP';
      googleDriveFileId?: string;
      isPublished?: boolean;
    }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const existing = await env.DB.prepare('SELECT * FROM resources WHERE id = ?')
      .bind(resId)
      .first<Record<string, unknown>>();
    if (!existing) return jsonResponse({ error: 'Tài nguyên không tồn tại.' }, 404);

    await env.DB.prepare(
      `UPDATE resources
       SET title = ?, description = ?, thumbnail_url = ?, category_id = ?, file_size = ?, file_format = ?,
           access_level = ?, google_drive_file_id = ?, is_published = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(
        body.title?.trim() || existing.title,
        body.description !== undefined ? body.description.trim() : existing.description,
        body.thumbnailUrl !== undefined ? sanitizeSafeUrl(body.thumbnailUrl) : existing.thumbnail_url,
        body.categoryId !== undefined ? body.categoryId || null : existing.category_id,
        body.fileSize !== undefined ? body.fileSize.trim() : existing.file_size,
        body.fileFormat !== undefined ? body.fileFormat.trim() : existing.file_format,
        body.accessLevel === 'VIP' || body.accessLevel === 'FREE'
          ? body.accessLevel
          : existing.access_level,
        body.googleDriveFileId !== undefined
          ? body.googleDriveFileId.trim()
          : existing.google_drive_file_id,
        body.isPublished !== undefined ? (body.isPublished ? 1 : 0) : existing.is_published,
        new Date().toISOString(),
        resId
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_UPDATE_RESOURCE',
      targetType: 'resource',
      targetId: resId,
      ipAddress: ip,
    });

    return jsonResponse({ ok: true });
  }

  if (resMatch && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM resources WHERE id = ?').bind(resMatch[1]).run();
    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_DELETE_RESOURCE',
      targetType: 'resource',
      targetId: resMatch[1],
      ipAddress: ip,
    });
    return jsonResponse({ ok: true });
  }

  // ==================== BLOG POSTS ====================
  if (path === '/api/admin/posts' && method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM blog_posts ORDER BY published_at DESC'
    ).all();
    return jsonResponse({ posts: results });
  }

  if (path === '/api/admin/posts' && method === 'POST') {
    const body = await readJsonBody<{
      title?: string;
      excerpt?: string;
      featuredImage?: string;
      accessBadge?: 'Free' | 'Premium' | 'Product' | 'None';
      tags?: string[];
      resourceId?: string | null;
      bodyText?: string;
      boxTitle?: string;
      boxSubtitle?: string;
    }>(request);

    if (!body?.title?.trim()) {
      return jsonResponse({ error: 'Tiêu đề bài viết không được để trống.' }, 400);
    }

    const id = generateId('post');
    const slug = `${slugify(body.title)}-${id.slice(-4)}`;
    const now = new Date();
    const legacyPath = `/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${slug}.html`;
    const badge = ['Free', 'Premium', 'Product', 'None'].includes(body.accessBadge || '')
      ? body.accessBadge!
      : 'Free';
    const imgUrl = sanitizeSafeUrl(body.featuredImage || '');
    const tags = Array.isArray(body.tags) && body.tags.length ? body.tags : [badge === 'None' ? 'Free' : badge];

    const contentJson = JSON.stringify({
      fullImage: imgUrl,
      bodyText: (body.bodyText || '').trim(),
      showBox: Boolean(body.resourceId),
      boxTitle: body.boxTitle?.trim() || (badge === 'Premium' ? 'Tải tài nguyên VIP' : 'Tải tài nguyên miễn phí'),
      boxSubtitle: body.boxSubtitle?.trim() || 'Định dạng hỗ trợ: PNG, Vector AI, CorelDRAW, PSD',
      buttonLabel: 'Link Tải Google Drive',
    });

    await env.DB.prepare(
      `INSERT INTO blog_posts (id, slug, legacy_path, title, excerpt, content_type, content_json, featured_image, author_name, access_badge, tags_json, resource_id, is_published, published_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'resource', ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
      .bind(
        id,
        slug,
        legacyPath,
        body.title.trim(),
        (body.excerpt || '').trim(),
        contentJson,
        imgUrl,
        auth.user.displayName,
        badge,
        JSON.stringify(tags),
        body.resourceId || null,
        now.toISOString(),
        now.toISOString()
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_CREATE_POST',
      targetType: 'blog_post',
      targetId: id,
      ipAddress: ip,
    });

    return jsonResponse({ ok: true, id, legacyPath }, 201);
  }

  const postDelMatch = /^\/api\/admin\/posts\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (postDelMatch && method === 'DELETE') {
    await env.DB.prepare('DELETE FROM blog_posts WHERE id = ?').bind(postDelMatch[1]).run();
    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_DELETE_POST',
      targetType: 'blog_post',
      targetId: postDelMatch[1],
      ipAddress: ip,
    });
    return jsonResponse({ ok: true });
  }

  // ==================== TRANSACTIONS & AUDIT LOGS ====================
  if (path === '/api/admin/transactions' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT t.*, u.email AS user_email, u.display_name AS user_name, p.name AS plan_name
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       JOIN plans p ON p.id = t.plan_id
       ORDER BY t.created_at DESC
       LIMIT 200`
    ).all();
    return jsonResponse({ transactions: results });
  }

  const txMatch = /^\/api\/admin\/transactions\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (txMatch && method === 'PATCH') {
    const txId = txMatch[1];
    const body = await readJsonBody<{ status?: 'Failed' | 'Expired' }>(request);
    if (!body?.status || !['Failed', 'Expired'].includes(body.status)) {
      return jsonResponse(
        {
          error:
            'Quản trị viên chỉ có thể đánh dấu Failed/Expired thủ công. Để kích hoạt VIP từ thanh toán, hệ thống yêu cầu webhook thanh toán hợp lệ hoặc cấp VIP trực tiếp tại mục Quản lý người dùng.',
        },
        400
      );
    }

    await env.DB.prepare('UPDATE transactions SET status = ?, updated_at = ? WHERE id = ? AND status = ?')
      .bind(body.status, new Date().toISOString(), txId, 'Pending')
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'ADMIN_UPDATE_TRANSACTION',
      targetType: 'transaction',
      targetId: txId,
      metadata: { status: body.status },
      ipAddress: ip,
    });

    return jsonResponse({ ok: true });
  }

  if (path === '/api/admin/audit-logs' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT a.*, u.email AS actor_email, u.display_name AS actor_name
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_user_id
       ORDER BY a.created_at DESC
       LIMIT 100`
    ).all();
    return jsonResponse({ logs: results });
  }

  return null;
}
