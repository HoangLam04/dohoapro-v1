import { getAuthContext, hasVipAccess, writeAuditLog } from '../lib/auth';
import { generateId } from '../lib/crypto';
import { isGoogleDriveConfigured, streamGoogleDriveFile } from '../lib/gdrive';
import { checkRateLimit, getClientIp, jsonResponse } from '../lib/security';
import type { Env } from '../lib/types';

export async function handleResourceRoutes(
  request: Request,
  env: Env,
  path: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  // GET /api/categories
  if (path === '/api/categories' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT c.id, c.slug, c.name, c.description, c.sort_order,
              COUNT(r.id) AS resource_count
       FROM resource_categories c
       LEFT JOIN resources r ON r.category_id = c.id AND r.is_published = 1
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`
    ).all();

    return jsonResponse({ categories: results });
  }

  // GET /api/resources (NEVER exposes google_drive_file_id)
  if (path === '/api/resources' && method === 'GET') {
    const auth = await getAuthContext(request, env);
    const categorySlug = (url.searchParams.get('category') || '').trim();
    const access = (url.searchParams.get('access') || '').trim().toUpperCase();
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();

    const { results } = await env.DB.prepare(
      `SELECT r.id, r.slug, r.title, r.description, r.thumbnail_url, r.file_size,
              r.file_format, r.access_level, r.download_count, r.created_at,
              c.slug AS category_slug, c.name AS category_name,
              CASE WHEN r.google_drive_file_id != '' THEN 1 ELSE 0 END AS has_drive_file,
              (SELECT bp.legacy_path FROM blog_posts bp WHERE bp.resource_id = r.id LIMIT 1) AS post_path
       FROM resources r
       LEFT JOIN resource_categories c ON c.id = r.category_id
       WHERE r.is_published = 1
       ORDER BY r.created_at DESC`
    ).all<{
      id: string;
      slug: string;
      title: string;
      description: string;
      thumbnail_url: string;
      file_size: string;
      file_format: string;
      access_level: 'FREE' | 'VIP';
      download_count: number;
      created_at: string;
      category_slug: string | null;
      category_name: string | null;
      has_drive_file: number;
      post_path: string | null;
    }>();

    const userHasVip = hasVipAccess(auth);
    let list = results.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      description: r.description,
      thumbnailUrl: r.thumbnail_url,
      fileSize: r.file_size,
      fileFormat: r.file_format,
      accessLevel: r.access_level,
      downloadCount: r.download_count,
      createdAt: r.created_at,
      categorySlug: r.category_slug,
      categoryName: r.category_name,
      hasDriveFile: r.has_drive_file === 1,
      postPath: r.post_path,
      canDownload: r.access_level === 'FREE' || userHasVip,
    }));

    if (categorySlug) {
      list = list.filter((item) => item.categorySlug === categorySlug);
    }
    if (access === 'FREE' || access === 'VIP') {
      list = list.filter((item) => item.accessLevel === access);
    }
    if (q) {
      list = list.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          (item.categoryName || '').toLowerCase().includes(q)
      );
    }

    return jsonResponse({
      resources: list,
      driveConfigured: isGoogleDriveConfigured(env),
    });
  }

  // GET /api/resources/:id/download (Strictly RBAC-enforced backend Google Drive proxy)
  const dlMatch = /^\/api\/resources\/([a-zA-Z0-9_-]+)\/download$/.exec(path);
  if (dlMatch && method === 'GET') {
    const resourceId = dlMatch[1];
    const ip = getClientIp(request);
    const ua = (request.headers.get('user-agent') || '').slice(0, 280);
    const auth = await getAuthContext(request, env);

    const rlKey = auth ? `user:${auth.user.id}` : `ip:${ip}`;
    const rl = await checkRateLimit(env.DB, 'download', rlKey, 30, 300);
    if (!rl.allowed) {
      return jsonResponse(
        { error: `Bạn đang tải quá nhanh. Vui lòng thử lại sau ${rl.retryAfterSec} giây.` },
        429
      );
    }

    const resource = await env.DB.prepare(
      `SELECT id, title, thumbnail_url, access_level, google_drive_file_id, is_published
       FROM resources WHERE id = ? LIMIT 1`
    )
      .bind(resourceId)
      .first<{
        id: string;
        title: string;
        thumbnail_url: string;
        access_level: 'FREE' | 'VIP';
        google_drive_file_id: string;
        is_published: number;
      }>();

    if (!resource || resource.is_published !== 1) {
      return jsonResponse({ error: 'Tài nguyên không tồn tại hoặc đã ngừng phát hành.' }, 404);
    }

    // Strict Backend RBAC Check for VIP Resources
    if (resource.access_level === 'VIP') {
      if (!auth) {
        await env.DB.prepare(
          `INSERT INTO downloads (id, user_id, resource_id, ip_address, user_agent, status)
           VALUES (?, NULL, ?, ?, ?, 'DENIED')`
        )
          .bind(generateId('dl'), resource.id, ip, ua)
          .run();
        return jsonResponse(
          {
            error: 'Tài nguyên VIP yêu cầu đăng nhập tài khoản VIP để tải xuống.',
            code: 'AUTH_REQUIRED',
          },
          401
        );
      }

      if (!hasVipAccess(auth)) {
        await env.DB.prepare(
          `INSERT INTO downloads (id, user_id, resource_id, ip_address, user_agent, status)
           VALUES (?, ?, ?, ?, ?, 'DENIED')`
        )
          .bind(generateId('dl'), auth.user.id, resource.id, ip, ua)
          .run();
        return jsonResponse(
          {
            error: 'Tài khoản FREE không thể tải tài nguyên VIP. Vui lòng nâng cấp gói VIP để mở khoá.',
            code: 'VIP_REQUIRED',
          },
          403
        );
      }
    }

    // Authorized! Check if Google Drive file is linked
    if (resource.google_drive_file_id) {
      if (!isGoogleDriveConfigured(env)) {
        await env.DB.prepare(
          `INSERT INTO downloads (id, user_id, resource_id, ip_address, user_agent, status)
           VALUES (?, ?, ?, ?, ?, 'ERROR')`
        )
          .bind(generateId('dl'), auth?.user.id || null, resource.id, ip, ua)
          .run();

        return jsonResponse(
          {
            error:
              'Quyền tải xuống đã được xác thực hợp lệ, nhưng máy chủ chưa được cấu hình thông tin xác thực Google Drive API (GOOGLE_SERVICE_ACCOUNT_EMAIL & GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY). Vui lòng xem README.md để cấu hình.',
            code: 'DRIVE_NOT_CONFIGURED',
          },
          503
        );
      }

      try {
        const streamResponse = await streamGoogleDriveFile(
          env,
          resource.google_drive_file_id,
          resource.title
        );

        const isSuccess = streamResponse.ok;
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO downloads (id, user_id, resource_id, ip_address, user_agent, status)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).bind(
            generateId('dl'),
            auth?.user.id || null,
            resource.id,
            ip,
            ua,
            isSuccess ? 'ALLOWED' : 'ERROR'
          ),
          ...(isSuccess
            ? [
                env.DB.prepare(
                  'UPDATE resources SET download_count = download_count + 1 WHERE id = ?'
                ).bind(resource.id),
              ]
            : []),
        ]);

        if (isSuccess && auth) {
          await writeAuditLog(env.DB, {
            actorUserId: auth.user.id,
            action: 'RESOURCE_DOWNLOADED',
            targetType: 'resource',
            targetId: resource.id,
            metadata: { accessLevel: resource.access_level },
            ipAddress: ip,
          });
        }

        return streamResponse;
      } catch (err) {
        const message =
          err instanceof Error && err.message === 'GOOGLE_DRIVE_NOT_CONFIGURED'
            ? 'Google Drive API chưa được cấu hình trên máy chủ.'
            : 'Không thể kết nối Google Drive API để tải tệp.';
        return jsonResponse({ error: message, code: 'DRIVE_ERROR' }, 502);
      }
    }

    // For FREE image assets without a separate Drive file ID, proxy-download the high-res public image safely
    if (resource.access_level === 'FREE' && resource.thumbnail_url) {
      const highResUrl = resource.thumbnail_url.replace('/w640/', '/s1600/');
      try {
        const imgRes = await fetch(highResUrl);
        if (imgRes.ok && imgRes.body) {
          await env.DB.batch([
            env.DB.prepare(
              `INSERT INTO downloads (id, user_id, resource_id, ip_address, user_agent, status)
               VALUES (?, ?, ?, ?, ?, 'ALLOWED')`
            ).bind(generateId('dl'), auth?.user.id || null, resource.id, ip, ua),
            env.DB.prepare(
              'UPDATE resources SET download_count = download_count + 1 WHERE id = ?'
            ).bind(resource.id),
          ]);

          const contentType = imgRes.headers.get('content-type') || 'image/png';
          const ext = contentType.includes('jpeg') ? 'jpg' : 'png';
          const fileName = `${resource.title.replace(/[/\\?%*:|"<>]/g, '-')}.${ext}`;
          return new Response(imgRes.body, {
            status: 200,
            headers: {
              'Content-Type': contentType,
              'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
              'Cache-Control': 'private, no-store',
            },
          });
        }
      } catch {
        // fall through
      }
    }

    return jsonResponse(
      {
        error: 'Tài nguyên này chưa được gắn tệp Google Drive. Quản trị viên cần cập nhật Google Drive File ID trong trang Admin.',
        code: 'FILE_NOT_ATTACHED',
      },
      404
    );
  }

  return null;
}
