import { getAuthContext, hasVipAccess, isAdmin } from '../lib/auth';
import { generateId } from '../lib/crypto';
import { checkRateLimit, getClientIp, jsonResponse, readJsonBody, verifyCsrf } from '../lib/security';
import type { Env } from '../lib/types';

interface PostRow {
  id: string;
  slug: string;
  legacy_path: string | null;
  title: string;
  excerpt: string;
  content_type: string;
  content_json: string;
  featured_image: string;
  thumb_width: number | null;
  thumb_height: number | null;
  author_name: string;
  access_badge: string;
  tags_json: string;
  resource_id: string | null;
  is_published: number;
  published_at: string;
  updated_at: string;
}

function parseJsonSafe<T>(val: string, fallback: T): T {
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

function normalizeVietnamese(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function toPublicPost(row: PostRow) {
  return {
    id: row.id,
    slug: row.slug,
    legacyPath: row.legacy_path || `/post/${row.slug}`,
    title: row.title,
    excerpt: row.excerpt,
    contentType: row.content_type,
    content: parseJsonSafe<Record<string, unknown>>(row.content_json, {}),
    featuredImage: row.featured_image,
    thumbWidth: row.thumb_width,
    thumbHeight: row.thumb_height,
    authorName: row.author_name,
    accessBadge: row.access_badge,
    tags: parseJsonSafe<string[]>(row.tags_json, []),
    resourceId: row.resource_id,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

export async function handlePostRoutes(
  request: Request,
  env: Env,
  path: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const url = new URL(request.url);

  // GET /api/tags
  if (path === '/api/tags' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT tags_json FROM blog_posts WHERE is_published = 1`
    ).all<{ tags_json: string }>();

    const counts = new Map<string, number>();
    for (const row of results) {
      const tags = parseJsonSafe<string[]>(row.tags_json, []);
      for (const tag of tags) {
        const clean = tag.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }

    const tags = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));

    return jsonResponse({ tags });
  }

  // GET /api/posts/search-index
  if (path === '/api/posts/search-index' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT id, slug, legacy_path, title, featured_image, access_badge, tags_json
       FROM blog_posts
       WHERE is_published = 1
       ORDER BY published_at DESC
       LIMIT 500`
    ).all<{
      id: string;
      slug: string;
      legacy_path: string | null;
      title: string;
      featured_image: string;
      access_badge: string;
      tags_json: string;
    }>();

    return jsonResponse({
      items: results.map((r) => ({
        id: r.id,
        slug: r.slug,
        url: r.legacy_path || `/post/${r.slug}`,
        title: r.title,
        image: r.featured_image,
        accessBadge: r.access_badge,
        tags: parseJsonSafe<string[]>(r.tags_json, []),
      })),
    });
  }

  // GET /api/posts
  if (path === '/api/posts' && method === 'GET') {
    const tagFilter = (url.searchParams.get('tag') || '').trim();
    const queryFilter = (url.searchParams.get('q') || '').trim();
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(48, Math.max(1, parseInt(url.searchParams.get('limit') || '12', 10) || 12));

    const { results } = await env.DB.prepare(
      `SELECT * FROM blog_posts WHERE is_published = 1 ORDER BY published_at DESC`
    ).all<PostRow>();

    let filtered = results.map(toPublicPost);

    if (tagFilter) {
      const targetNorm = normalizeVietnamese(tagFilter);
      filtered = filtered.filter((p) =>
        p.tags.some((t) => normalizeVietnamese(t) === targetNorm) ||
        normalizeVietnamese(p.accessBadge) === targetNorm
      );
    }

    if (queryFilter) {
      const tokens = normalizeVietnamese(queryFilter).split(/\s+/).filter(Boolean);
      filtered = filtered.filter((p) => {
        const hay = normalizeVietnamese(`${p.title} ${p.excerpt} ${p.tags.join(' ')}`);
        return tokens.every((tok) => hay.includes(tok));
      });
    }

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const items = filtered.slice(offset, offset + limit);

    return jsonResponse({
      posts: items,
      pagination: { page, limit, total, totalPages },
    });
  }

  // GET /api/posts/resolve?path=/2026/10/corel-2026.html OR ?slug=corel-2026
  if (path === '/api/posts/resolve' && method === 'GET') {
    const reqPath = (url.searchParams.get('path') || '').trim();
    const reqSlug = (url.searchParams.get('slug') || '').trim();

    let row: PostRow | null = null;
    if (reqPath) {
      row = await env.DB.prepare(
        `SELECT * FROM blog_posts WHERE legacy_path = ? AND is_published = 1 LIMIT 1`
      )
        .bind(reqPath)
        .first<PostRow>();
    }
    if (!row && reqSlug) {
      row = await env.DB.prepare(
        `SELECT * FROM blog_posts WHERE slug = ? AND is_published = 1 LIMIT 1`
      )
        .bind(reqSlug)
        .first<PostRow>();
    }
    if (!row && reqPath) {
      const extractedSlug = reqPath.split('/').pop()?.replace(/\.html$/i, '') || '';
      if (extractedSlug) {
        row = await env.DB.prepare(
          `SELECT * FROM blog_posts WHERE slug = ? AND is_published = 1 LIMIT 1`
        )
          .bind(extractedSlug)
          .first<PostRow>();
      }
    }

    if (!row) {
      return jsonResponse({ error: 'Không tìm thấy bài viết.' }, 404);
    }

    const post = toPublicPost(row);
    const auth = await getAuthContext(request, env);

    // Fetch sanitized resource info (NEVER includes google_drive_file_id)
    let resource: Record<string, unknown> | null = null;
    if (row.resource_id) {
      const resRow = await env.DB.prepare(
        `SELECT r.id, r.slug, r.title, r.description, r.file_size, r.file_format,
                r.access_level, r.download_count, c.name AS category_name,
                CASE WHEN r.google_drive_file_id != '' THEN 1 ELSE 0 END AS has_drive_file
         FROM resources r
         LEFT JOIN resource_categories c ON c.id = r.category_id
         WHERE r.id = ? AND r.is_published = 1 LIMIT 1`
      )
        .bind(row.resource_id)
        .first<{
          id: string;
          slug: string;
          title: string;
          description: string;
          file_size: string;
          file_format: string;
          access_level: 'FREE' | 'VIP';
          download_count: number;
          category_name: string | null;
          has_drive_file: number;
        }>();

      if (resRow) {
        resource = {
          id: resRow.id,
          slug: resRow.slug,
          title: resRow.title,
          description: resRow.description,
          fileSize: resRow.file_size,
          fileFormat: resRow.file_format,
          accessLevel: resRow.access_level,
          downloadCount: resRow.download_count,
          categoryName: resRow.category_name,
          hasDriveFile: resRow.has_drive_file === 1,
          canDownload: resRow.access_level === 'FREE' || hasVipAccess(auth),
        };
      }
    }

    // Related posts sharing topic labels (excluding Free/Premium like sample site)
    const topicTags = post.tags.filter((t) => !/^(free|premium)$/i.test(t.trim()));
    const { results: allOther } = await env.DB.prepare(
      `SELECT id, slug, legacy_path, title, featured_image, tags_json, access_badge
       FROM blog_posts
       WHERE is_published = 1 AND id != ?
       ORDER BY published_at DESC`
    )
      .bind(row.id)
      .all<{
        id: string;
        slug: string;
        legacy_path: string | null;
        title: string;
        featured_image: string;
        tags_json: string;
        access_badge: string;
      }>();

    const related = allOther
      .map((other) => {
        const otherTags = parseJsonSafe<string[]>(other.tags_json, []);
        const score = topicTags.reduce(
          (acc, tag) =>
            acc + (otherTags.some((ot) => ot.toLowerCase() === tag.toLowerCase()) ? 1 : 0),
          0
        );
        return {
          id: other.id,
          slug: other.slug,
          url: other.legacy_path || `/post/${other.slug}`,
          title: other.title,
          image: other.featured_image,
          accessBadge: other.access_badge,
          score,
        };
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    // Comments
    const { results: comments } = await env.DB.prepare(
      `SELECT id, post_id, user_id, parent_id, author_name, author_avatar, is_author, content, created_at
       FROM comments
       WHERE post_id = ?
       ORDER BY created_at ASC`
    )
      .bind(row.id)
      .all<{
        id: string;
        post_id: string;
        user_id: string | null;
        parent_id: string | null;
        author_name: string;
        author_avatar: string;
        is_author: number;
        content: string;
        created_at: string;
      }>();

    return jsonResponse({
      post,
      resource,
      related,
      comments: comments.map((c) => ({
        id: c.id,
        postId: c.post_id,
        userId: c.user_id,
        parentId: c.parent_id,
        authorName: c.author_name,
        authorAvatar: c.author_avatar,
        isAuthor: c.is_author === 1,
        content: c.content,
        createdAt: c.created_at,
        canDelete: Boolean(auth && (isAdmin(auth) || auth.user.id === c.user_id)),
      })),
    });
  }

  // POST /api/posts/:id/comments
  const cmtPostMatch = /^\/api\/posts\/([a-zA-Z0-9_-]+)\/comments$/.exec(path);
  if (cmtPostMatch && method === 'POST') {
    const auth = await getAuthContext(request, env);
    if (!auth) {
      return jsonResponse({ error: 'Vui lòng đăng nhập để gửi nhận xét.' }, 401);
    }
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const ip = getClientIp(request);
    const rl = await checkRateLimit(env.DB, 'comment', auth.user.id || ip, 10, 300);
    if (!rl.allowed) {
      return jsonResponse({ error: 'Bạn gửi bình luận quá nhanh. Vui lòng thử lại sau.' }, 429);
    }

    const postId = cmtPostMatch[1];
    const postExists = await env.DB.prepare(
      'SELECT id FROM blog_posts WHERE id = ? AND is_published = 1'
    )
      .bind(postId)
      .first<{ id: string }>();
    if (!postExists) return jsonResponse({ error: 'Bài viết không tồn tại.' }, 404);

    const body = await readJsonBody<{ content?: string; parentId?: string | null }>(request);
    const content = (body?.content || '').trim();
    const parentId = body?.parentId ? String(body.parentId).trim() : null;

    if (!content || content.length > 2000) {
      return jsonResponse({ error: 'Nội dung nhận xét phải từ 1 đến 2000 ký tự.' }, 400);
    }

    if (parentId) {
      const parentExists = await env.DB.prepare(
        'SELECT id FROM comments WHERE id = ? AND post_id = ?'
      )
        .bind(parentId, postId)
        .first<{ id: string }>();
      if (!parentExists) {
        return jsonResponse({ error: 'Bình luận gốc không tồn tại.' }, 400);
      }
    }

    const commentId = generateId('cmt');
    const nowIso = new Date().toISOString();
    const isAuthorFlag = auth.user.effectiveRole === 'ADMIN' ? 1 : 0;

    await env.DB.prepare(
      `INSERT INTO comments (id, post_id, user_id, parent_id, author_name, author_avatar, is_author, content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        commentId,
        postId,
        auth.user.id,
        parentId,
        auth.user.displayName,
        auth.user.avatarUrl || '',
        isAuthorFlag,
        content,
        nowIso
      )
      .run();

    return jsonResponse(
      {
        comment: {
          id: commentId,
          postId,
          userId: auth.user.id,
          parentId,
          authorName: auth.user.displayName,
          authorAvatar: auth.user.avatarUrl || '',
          isAuthor: isAuthorFlag === 1,
          content,
          createdAt: nowIso,
          canDelete: true,
        },
      },
      201
    );
  }

  // DELETE /api/comments/:id
  const cmtDelMatch = /^\/api\/comments\/([a-zA-Z0-9_-]+)$/.exec(path);
  if (cmtDelMatch && method === 'DELETE') {
    const auth = await getAuthContext(request, env);
    if (!auth) return jsonResponse({ error: 'Chưa đăng nhập.' }, 401);
    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const commentId = cmtDelMatch[1];
    const existing = await env.DB.prepare('SELECT id, user_id FROM comments WHERE id = ?')
      .bind(commentId)
      .first<{ id: string; user_id: string | null }>();
    if (!existing) return jsonResponse({ error: 'Bình luận không tồn tại.' }, 404);

    if (!isAdmin(auth) && existing.user_id !== auth.user.id) {
      return jsonResponse({ error: 'Bạn không có quyền xoá bình luận này.' }, 403);
    }

    await env.DB.prepare('DELETE FROM comments WHERE id = ?').bind(commentId).run();
    return jsonResponse({ ok: true });
  }

  return null;
}
