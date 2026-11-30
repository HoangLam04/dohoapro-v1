import { jsonResponse } from './security';
import type { Env } from './types';
import { handleAdminRoutes } from '../routes/admin';
import { handleAuthRoutes } from '../routes/auth';
import { handlePostRoutes } from '../routes/posts';
import { handleResourceRoutes } from '../routes/resources';
import { handleVipRoutes } from '../routes/vip';

export async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  // CORS preflight safety (same-origin is preferred)
  if (request.method.toUpperCase() === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-CSRF-Token, X-Requested-With, X-Webhook-Signature',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (path === '/api/health' && request.method.toUpperCase() === 'GET') {
    return jsonResponse({ ok: true, service: 'dohoapro-api', timestamp: new Date().toISOString() });
  }

  try {
    if (!env.DB) {
      return jsonResponse({ error: 'Chưa cấu hình Cloudflare D1 database binding (DB).' }, 503);
    }

    const handlers = [
      handleAuthRoutes,
      handlePostRoutes,
      handleResourceRoutes,
      handleVipRoutes,
      handleAdminRoutes,
    ];

    for (const handler of handlers) {
      const response = await handler(request, env, path);
      if (response) return response;
    }

    return jsonResponse({ error: 'Không tìm thấy endpoint API.' }, 404);
  } catch (err) {
    console.error('[DoHoaPro API Error]', path, err);
    return jsonResponse(
      { error: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.' },
      500
    );
  }
}
