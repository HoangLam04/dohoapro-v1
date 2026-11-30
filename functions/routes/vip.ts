import { getAuthContext, writeAuditLog } from '../lib/auth';
import { generateId, hmacSha256Hex, randomToken, timingSafeEqualHex } from '../lib/crypto';
import { checkRateLimit, getClientIp, jsonResponse, readJsonBody, verifyCsrf } from '../lib/security';
import type { Env } from '../lib/types';

function parseFeatures(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function handleVipRoutes(
  request: Request,
  env: Env,
  path: string
): Promise<Response | null> {
  const method = request.method.toUpperCase();
  const ip = getClientIp(request);

  // GET /api/vip/plans
  if (path === '/api/vip/plans' && method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT id, slug, name, description, price_vnd, original_price_vnd, duration_days, badge, features_json, sort_order
       FROM plans
       WHERE is_active = 1
       ORDER BY sort_order ASC, price_vnd ASC`
    ).all<{
      id: string;
      slug: string;
      name: string;
      description: string;
      price_vnd: number;
      original_price_vnd: number | null;
      duration_days: number;
      badge: string;
      features_json: string;
      sort_order: number;
    }>();

    return jsonResponse({
      plans: results.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        priceVnd: p.price_vnd,
        originalPriceVnd: p.original_price_vnd,
        durationDays: p.duration_days,
        badge: p.badge,
        features: parseFeatures(p.features_json),
      })),
      gateway: {
        provider: env.PAYMENT_GATEWAY_PROVIDER || 'VietQR / Webhook Payment Gateway',
        webhookConfigured: Boolean(
          env.PAYMENT_WEBHOOK_SECRET && !env.PAYMENT_WEBHOOK_SECRET.includes('REPLACE_WITH_')
        ),
      },
    });
  }

  // GET /api/vip/status (requires auth)
  if (path === '/api/vip/status' && method === 'GET') {
    const auth = await getAuthContext(request, env);
    if (!auth) return jsonResponse({ error: 'Vui lòng đăng nhập.' }, 401);

    const { results: subscriptions } = await env.DB.prepare(
      `SELECT s.id, s.status, s.starts_at, s.expires_at, s.created_at, p.name AS plan_name, p.duration_days
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = ?
       ORDER BY s.created_at DESC
       LIMIT 20`
    )
      .bind(auth.user.id)
      .all();

    const { results: transactions } = await env.DB.prepare(
      `SELECT t.id, t.order_code, t.amount_vnd, t.currency, t.provider, t.status,
              t.payment_note, t.created_at, t.paid_at, p.name AS plan_name, p.duration_days
       FROM transactions t
       JOIN plans p ON p.id = t.plan_id
       WHERE t.user_id = ?
       ORDER BY t.created_at DESC
       LIMIT 30`
    )
      .bind(auth.user.id)
      .all();

    return jsonResponse({
      user: auth.user,
      subscriptions,
      transactions,
    });
  }

  // POST /api/vip/checkout (Creates a Pending order ONLY — never simulates payment success)
  if (path === '/api/vip/checkout' && method === 'POST') {
    const auth = await getAuthContext(request, env);
    if (!auth) return jsonResponse({ error: 'Vui lòng đăng nhập để đăng ký gói VIP.' }, 401);

    const csrf = verifyCsrf(request, env, auth.csrfToken);
    if (!csrf.ok) return jsonResponse({ error: csrf.error }, 403);

    const rl = await checkRateLimit(env.DB, 'vip_checkout', auth.user.id, 10, 600);
    if (!rl.allowed) {
      return jsonResponse({ error: 'Bạn tạo đơn hàng quá nhanh. Vui lòng thử lại sau ít phút.' }, 429);
    }

    const body = await readJsonBody<{ planId?: string; planSlug?: string }>(request);
    if (!body) return jsonResponse({ error: 'Dữ liệu không hợp lệ.' }, 400);

    const plan = body.planId
      ? await env.DB.prepare('SELECT * FROM plans WHERE id = ? AND is_active = 1')
          .bind(body.planId)
          .first<{ id: string; name: string; price_vnd: number; duration_days: number }>()
      : body.planSlug
        ? await env.DB.prepare('SELECT * FROM plans WHERE slug = ? AND is_active = 1')
            .bind(body.planSlug)
            .first<{ id: string; name: string; price_vnd: number; duration_days: number }>()
        : null;

    if (!plan) {
      return jsonResponse({ error: 'Gói VIP không tồn tại hoặc đã ngừng cung cấp.' }, 404);
    }

    const txId = generateId('tx');
    const orderCode = `DHP${Date.now().toString().slice(-6)}${randomToken(3).toUpperCase()}`;
    const provider = env.PAYMENT_GATEWAY_PROVIDER || 'VietQR / Webhook Gateway';
    const bankCode = env.PAYMENT_BANK_CODE || 'MB';
    const bankAccount = env.PAYMENT_BANK_ACCOUNT || '0865777671';
    const bankOwner = env.PAYMENT_BANK_OWNER || 'DOHOA PRO';
    const nowIso = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO transactions (id, order_code, user_id, plan_id, amount_vnd, currency, provider, status, payment_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'VND', ?, 'Pending', ?, ?, ?)`
    )
      .bind(
        txId,
        orderCode,
        auth.user.id,
        plan.id,
        plan.price_vnd,
        provider,
        `Thanh toan ${orderCode}`,
        nowIso,
        nowIso
      )
      .run();

    await writeAuditLog(env.DB, {
      actorUserId: auth.user.id,
      action: 'VIP_ORDER_CREATED',
      targetType: 'transaction',
      targetId: txId,
      metadata: { orderCode, planId: plan.id, amountVnd: plan.price_vnd },
      ipAddress: ip,
    });

    const qrImageUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(bankAccount)}-compact2.png?amount=${plan.price_vnd}&addInfo=${encodeURIComponent(orderCode)}&accountName=${encodeURIComponent(bankOwner)}`;

    return jsonResponse(
      {
        transaction: {
          id: txId,
          orderCode,
          planName: plan.name,
          durationDays: plan.duration_days,
          amountVnd: plan.price_vnd,
          status: 'Pending',
          createdAt: nowIso,
        },
        paymentInstructions: {
          provider,
          bankCode,
          bankAccount,
          bankOwner,
          transferContent: orderCode,
          qrImageUrl,
          note: 'Trạng thái đơn hàng đang là Pending. Hệ thống chỉ tự động kích hoạt VIP sau khi nhận và xác thực chữ ký HMAC-SHA256 hợp lệ từ webhook cổng thanh toán.',
        },
      },
      201
    );
  }

  // POST /api/payments/webhook
  // Strictly verifies HMAC-SHA256 signature (X-Webhook-Signature) against PAYMENT_WEBHOOK_SECRET.
  // Grants/extends VIP ONLY when status === 'Success' and signature & amount match.
  if (path === '/api/payments/webhook' && method === 'POST') {
    const secret = env.PAYMENT_WEBHOOK_SECRET || '';
    if (!secret || secret.includes('REPLACE_WITH_')) {
      return jsonResponse(
        {
          error: 'PAYMENT_WEBHOOK_SECRET chưa được cấu hình trên máy chủ. Từ chối xác nhận thanh toán.',
        },
        503
      );
    }

    const rawBody = await request.text();
    const signatureHeader = (
      request.headers.get('x-webhook-signature') ||
      request.headers.get('x-signature') ||
      ''
    )
      .replace(/^sha256=/i, '')
      .trim();

    if (!signatureHeader) {
      return jsonResponse({ error: 'Thiếu chữ ký xác thực X-Webhook-Signature.' }, 401);
    }

    const expectedHex = await hmacSha256Hex(secret, rawBody);
    if (!timingSafeEqualHex(signatureHeader, expectedHex)) {
      return jsonResponse({ error: 'Chữ ký webhook không hợp lệ.' }, 401);
    }

    let payload: {
      orderCode?: string;
      status?: 'Success' | 'Failed' | 'Expired';
      amountVnd?: number;
      providerTxId?: string;
    };
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ error: 'Payload webhook không phải JSON hợp lệ.' }, 400);
    }

    const orderCode = (payload.orderCode || '').trim();
    const nextStatus = payload.status;
    if (!orderCode || !nextStatus || !['Success', 'Failed', 'Expired'].includes(nextStatus)) {
      return jsonResponse({ error: 'Thiếu orderCode hoặc trạng thái hợp lệ (Success/Failed/Expired).' }, 400);
    }

    const tx = await env.DB.prepare(
      `SELECT t.*, p.duration_days, u.role AS user_role
       FROM transactions t
       JOIN plans p ON p.id = t.plan_id
       JOIN users u ON u.id = t.user_id
       WHERE t.order_code = ? LIMIT 1`
    )
      .bind(orderCode)
      .first<{
        id: string;
        order_code: string;
        user_id: string;
        plan_id: string;
        amount_vnd: number;
        status: string;
        duration_days: number;
        user_role: string;
      }>();

    if (!tx) {
      return jsonResponse({ error: 'Không tìm thấy giao dịch tương ứng với orderCode.' }, 404);
    }

    // Idempotent handling: already finalized
    if (tx.status === 'Success') {
      return jsonResponse({ ok: true, idempotent: true, status: 'Success' });
    }

    // Verify amount if provided
    if (
      nextStatus === 'Success' &&
      payload.amountVnd !== undefined &&
      Number(payload.amountVnd) < tx.amount_vnd
    ) {
      return jsonResponse({ error: 'Số tiền thanh toán không đủ với giá trị đơn hàng.' }, 400);
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (nextStatus !== 'Success') {
      await env.DB.prepare(
        `UPDATE transactions
         SET status = ?, provider_tx_id = ?, webhook_payload = ?, updated_at = ?
         WHERE id = ?`
      )
        .bind(nextStatus, payload.providerTxId || null, rawBody.slice(0, 4000), nowIso, tx.id)
        .run();

      await writeAuditLog(env.DB, {
        actorUserId: tx.user_id,
        action: `PAYMENT_${nextStatus.toUpperCase()}`,
        targetType: 'transaction',
        targetId: tx.id,
        metadata: { orderCode, providerTxId: payload.providerTxId },
        ipAddress: ip,
      });

      return jsonResponse({ ok: true, status: nextStatus });
    }

    // Calculate VIP start & expiry (stacking on top of existing active VIP expiry if any)
    const currentSub = await env.DB.prepare(
      `SELECT expires_at FROM subscriptions
       WHERE user_id = ? AND status = 'Active' AND expires_at > ?
       ORDER BY expires_at DESC LIMIT 1`
    )
      .bind(tx.user_id, nowIso)
      .first<{ expires_at: string }>();

    const baseTime = currentSub ? new Date(currentSub.expires_at).getTime() : now.getTime();
    const startsAt = currentSub ? currentSub.expires_at : nowIso;
    const expiresAt = new Date(baseTime + tx.duration_days * 24 * 60 * 60 * 1000).toISOString();
    const subId = generateId('sub');

    const statements = [
      env.DB.prepare(
        `UPDATE transactions
         SET status = 'Success', provider_tx_id = ?, webhook_payload = ?, paid_at = ?, updated_at = ?
         WHERE id = ?`
      ).bind(payload.providerTxId || null, rawBody.slice(0, 4000), nowIso, nowIso, tx.id),
      env.DB.prepare(
        `INSERT INTO subscriptions (id, user_id, plan_id, transaction_id, status, starts_at, expires_at, created_at)
         VALUES (?, ?, ?, ?, 'Active', ?, ?, ?)`
      ).bind(subId, tx.user_id, tx.plan_id, tx.id, startsAt, expiresAt, nowIso),
    ];

    if (tx.user_role === 'FREE') {
      statements.push(
        env.DB.prepare(`UPDATE users SET role = 'VIP', updated_at = ? WHERE id = ?`).bind(
          nowIso,
          tx.user_id
        )
      );
    }

    await env.DB.batch(statements);

    await writeAuditLog(env.DB, {
      actorUserId: tx.user_id,
      action: 'VIP_ACTIVATED_BY_WEBHOOK',
      targetType: 'subscription',
      targetId: subId,
      metadata: { orderCode, expiresAt, providerTxId: payload.providerTxId },
      ipAddress: ip,
    });

    return jsonResponse({
      ok: true,
      status: 'Success',
      subscriptionId: subId,
      expiresAt,
    });
  }

  return null;
}
