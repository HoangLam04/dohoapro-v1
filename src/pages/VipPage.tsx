import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiFetch, formatDateTime, formatVnd } from '../lib/api';
import type { SafeUser, VipPlan } from '../lib/types';

interface CheckoutResult {
  transaction: {
    id: string;
    orderCode: string;
    planName: string;
    durationDays: number;
    amountVnd: number;
    status: 'Pending';
    createdAt: string;
  };
  paymentInstructions: {
    provider: string;
    bankCode: string;
    bankAccount: string;
    bankOwner: string;
    transferContent: string;
    qrImageUrl: string | null;
    note: string;
  };
}

interface VipTxRow {
  id: string;
  order_code: string;
  amount_vnd: number;
  status: 'Pending' | 'Success' | 'Failed' | 'Expired';
  provider: string;
  created_at: string;
  paid_at: string | null;
  plan_name: string;
  duration_days: number;
}

function statusBadge(status: string): string {
  const s = status.toLowerCase();
  if (s === 'success') return 'dp-badge dp-badge-success';
  if (s === 'pending') return 'dp-badge dp-badge-pending';
  if (s === 'failed') return 'dp-badge dp-badge-failed';
  return 'dp-badge dp-badge-expired';
}

export function VipPage() {
  const { user, refreshAuth, setAuthUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightedPlan = searchParams.get('plan') || '';

  const [plans, setPlans] = useState<VipPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [creatingPlanId, setCreatingPlanId] = useState<string | null>(null);
  const [checkout, setCheckout] = useState<CheckoutResult | null>(null);
  const [transactions, setTransactions] = useState<VipTxRow[]>([]);
  const [checkingStatus, setCheckingStatus] = useState(false);

  useEffect(() => {
    document.title = 'Nâng cấp tài khoản VIP — DoHoa Pro';
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ plans: VipPlan[] }>('/api/vip/plans')
      .then((res) => {
        if (active) setPlans(res.plans || []);
      })
      .catch((err) => {
        toast(err instanceof ApiError ? err.message : 'Không thể tải danh sách gói VIP.', {
          type: 'error',
        });
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const loadVipHistory = useCallback(async () => {
    if (!user) return;
    setCheckingStatus(true);
    try {
      const res = await apiFetch<{ user: SafeUser; transactions: VipTxRow[] }>('/api/vip/status');
      if (res.user) setAuthUser(res.user);
      setTransactions(res.transactions || []);
    } catch {
      // ignore silent refresh error
    } finally {
      setCheckingStatus(false);
    }
  }, [user, setAuthUser]);

  useEffect(() => {
    if (user) {
      void loadVipHistory();
    }
  }, [user, loadVipHistory]);

  const handleSelectPlan = async (plan: VipPlan) => {
    if (!user) {
      toast('Vui lòng đăng nhập để tạo đơn đăng ký gói VIP.', { type: 'info' });
      navigate(`/login?next=${encodeURIComponent(`/vip?plan=${plan.slug}`)}`);
      return;
    }

    setCreatingPlanId(plan.id);
    try {
      const res = await apiFetch<CheckoutResult>('/api/vip/checkout', {
        method: 'POST',
        body: JSON.stringify({ planId: plan.id }),
      });
      setCheckout(res);
      toast(`Đã tạo đơn thanh toán ${res.transaction.orderCode} (Pending).`, {
        type: 'success',
        id: 'checkout',
      });
      void loadVipHistory();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tạo đơn hàng.', {
        type: 'error',
      });
    } finally {
      setCreatingPlanId(null);
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`Đã sao chép ${label}.`, { type: 'success' });
    } catch {
      toast('Không thể sao chép tự động, vui lòng bôi đen và copy thủ công.', { type: 'warn' });
    }
  };

  const handleRefreshPaymentStatus = async () => {
    await Promise.all([refreshAuth(), loadVipHistory()]);
    toast('Đã đồng bộ trạng thái đơn hàng từ hệ thống.', { type: 'info' });
  };

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="Nâng cấp VIP">
      <div className="dp-page">
        <div className="dp-page-head" style={{ textAlign: 'center', maxWidth: 720, margin: '8px auto 32px' }}>
          <span className="dp-badge dp-badge-vip" style={{ marginBottom: 10 }}>
            <i className="fas fa-crown" /> DOHOA PRO VIP MEMBERSHIP
          </span>
          <h1>Mở khoá toàn bộ kho tài nguyên đồ hoạ chất lượng cao</h1>
          <p>
            Tải xuống trực tiếp qua Google Drive API bảo mật, không giới hạn định dạng PSD, CDR, AI,
            Sketchup và phần mềm chuyên dụng. Quyền VIP được kích hoạt tự động sau khi cổng thanh toán
            xác nhận giao dịch hợp lệ.
          </p>
        </div>

        {/* Current User VIP Status Banner */}
        {user && (
          <div className="dp-alert" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <strong>Trạng thái hiện tại:</strong>{' '}
              {user.effectiveRole === 'ADMIN' ? (
                <span>Tài khoản Quản trị viên (ADMIN) — toàn quyền tải xuống.</span>
              ) : user.vipActive ? (
                <span>
                  Đang sử dụng <strong>{user.vipPlanName || 'VIP'}</strong> — hiệu lực đến{' '}
                  <strong>{formatDateTime(user.vipExpiresAt)}</strong>. Mua thêm gói mới sẽ tự động cộng dồn thời hạn.
                </span>
              ) : (
                <span>Tài khoản Miễn phí (FREE). Chọn gói bên dưới để nâng cấp lên VIP.</span>
              )}
            </div>
            <Link to="/p/account.html" className="dp-btn dp-btn-outline dp-btn-sm">
              Quản lý tài khoản
            </Link>
          </div>
        )}

        {/* Active Pending Checkout Instructions */}
        {checkout && (
          <div
            className="dp-card"
            style={{
              borderColor: 'var(--brand)',
              boxShadow: '0 10px 30px rgba(0, 102, 204, 0.12)',
              marginBottom: 28,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
              <div>
                <span className="dp-badge dp-badge-pending" style={{ marginBottom: 6 }}>
                  <i className="fas fa-clock" /> ĐANG CHỜ THANH TOÁN (PENDING)
                </span>
                <h2 className="dp-h2" style={{ marginBottom: 2 }}>
                  Đơn hàng #{checkout.transaction.orderCode} — {checkout.transaction.planName}
                </h2>
                <p style={{ color: 'var(--muted)', fontSize: 13 }}>
                  Thời hạn: {checkout.transaction.durationDays} ngày · Số tiền:{' '}
                  <strong style={{ color: 'var(--ink)' }}>{formatVnd(checkout.transaction.amountVnd)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="dp-btn dp-btn-outline dp-btn-sm"
                onClick={() => setCheckout(null)}
              >
                Đóng khung
              </button>
            </div>

            <div className="dp-grid-2" style={{ alignItems: 'center' }}>
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--line)' }}>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Ngân hàng & Số tài khoản</div>
                  <div style={{ fontWeight: 600, fontSize: 15, marginTop: 2 }}>
                    {checkout.paymentInstructions.bankCode} — {checkout.paymentInstructions.bankAccount}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                    Chủ tài khoản: {checkout.paymentInstructions.bankOwner}
                  </div>
                </div>

                <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--line)' }}>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>Số tiền cần chuyển</div>
                  <div style={{ fontWeight: 700, fontSize: 20, color: 'var(--brand)', marginTop: 2 }}>
                    {formatVnd(checkout.transaction.amountVnd)}
                  </div>
                </div>

                <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--muted)' }}>Nội dung chuyển khoản (Bắt buộc chính xác)</div>
                    <code style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink)' }}>
                      {checkout.paymentInstructions.transferContent}
                    </code>
                  </div>
                  <button
                    type="button"
                    className="dp-btn dp-btn-soft dp-btn-sm"
                    onClick={() =>
                      void copyText(checkout.paymentInstructions.transferContent, 'nội dung chuyển khoản')
                    }
                  >
                    <i className="fas fa-copy" /> Sao chép
                  </button>
                </div>

                <div className="dp-alert dp-alert-warn" style={{ marginBottom: 0 }}>
                  <i className="fas fa-shield-halved" />{' '}
                  <strong>Xác thực thanh toán thật qua Webhook:</strong>{' '}
                  {checkout.paymentInstructions.note} Quyền VIP chỉ được cấp tự động khi cổng thanh
                  toán gửi tín hiệu hợp lệ có chữ ký HMAC-SHA256 đến <code>/api/payments/webhook</code>.
                </div>

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dp-btn"
                    disabled={checkingStatus}
                    onClick={() => void handleRefreshPaymentStatus()}
                  >
                    <i className="fas fa-rotate" />{' '}
                    {checkingStatus ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái thanh toán'}
                  </button>
                  <Link to="/p/support.html" className="dp-btn dp-btn-outline">
                    Cần hỗ trợ?
                  </Link>
                </div>
              </div>

              <div style={{ textAlign: 'center' }}>
                {checkout.paymentInstructions.qrImageUrl ? (
                  <div style={{ background: '#fff', padding: 16, borderRadius: 16, display: 'inline-block', border: '1px solid var(--line)' }}>
                    <img
                      src={checkout.paymentInstructions.qrImageUrl}
                      alt={`Mã QR thanh toán ${checkout.transaction.orderCode}`}
                      style={{ width: 240, maxWidth: '100%', height: 'auto', display: 'block', margin: '0 auto' }}
                    />
                    <div style={{ fontSize: 12, color: '#555', marginTop: 8 }}>
                      Quét mã VietQR bằng ứng dụng ngân hàng
                    </div>
                  </div>
                ) : (
                  <div className="dp-alert" style={{ textAlign: 'left' }}>
                    <strong>Chưa cấu hình tài khoản ngân hàng VietQR:</strong> Quản trị viên vui lòng
                    bổ sung biến môi trường <code>PAYMENT_BANK_CODE</code>,{' '}
                    <code>PAYMENT_BANK_ACCOUNT</code>, <code>PAYMENT_BANK_OWNER</code> và{' '}
                    <code>PAYMENT_WEBHOOK_SECRET</code> trên Cloudflare Pages để hiển thị mã QR tự động.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* VIP Plans Grid */}
        {loadingPlans ? (
          <div className="dp-card" style={{ textAlign: 'center', padding: 40 }}>
            <i className="fas fa-spinner fa-spin" style={{ color: 'var(--brand)', fontSize: 20 }} />
            <p style={{ marginTop: 10, color: 'var(--muted)' }}>Đang tải danh sách gói VIP...</p>
          </div>
        ) : (
          <div className="dp-grid-3" style={{ marginBottom: 28 }}>
            {plans.map((plan) => {
              const isHighlighted =
                highlightedPlan === plan.slug ||
                (!highlightedPlan && (plan.badge.toLowerCase().includes('phổ biến') || plan.sortOrder === 2));
              return (
                <div
                  key={plan.id}
                  className="dp-card"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    borderColor: isHighlighted ? 'var(--brand)' : 'var(--line)',
                    boxShadow: isHighlighted
                      ? '0 14px 34px rgba(0, 102, 204, 0.14)'
                      : '0 2px 12px rgba(20, 50, 90, 0.06)',
                    position: 'relative',
                  }}
                >
                  {plan.badge && (
                    <span
                      className="dp-badge dp-badge-vip"
                      style={{ alignSelf: 'flex-start', marginBottom: 10 }}
                    >
                      {plan.badge}
                    </span>
                  )}
                  <h2 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>{plan.name}</h2>
                  <p style={{ fontSize: 13.5, color: 'var(--muted)', minHeight: 40 }}>{plan.description}</p>

                  <div style={{ margin: '18px 0 6px', display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 30, fontWeight: 700, color: 'var(--ink)' }}>
                      {formatVnd(plan.priceVnd)}
                    </span>
                    {plan.originalPriceVnd && plan.originalPriceVnd > plan.priceVnd && (
                      <s style={{ fontSize: 14, color: 'var(--muted)' }}>
                        {formatVnd(plan.originalPriceVnd)}
                      </s>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 18 }}>
                    Thời hạn sử dụng: <strong>{plan.durationDays} ngày</strong>
                  </div>

                  <ul style={{ display: 'grid', gap: 10, marginBottom: 22, flex: 1 }}>
                    {plan.features.map((feat, idx) => (
                      <li key={idx} style={{ display: 'flex', gap: 9, alignItems: 'flex-start', fontSize: 13.5 }}>
                        <i
                          className="fas fa-circle-check"
                          style={{ color: 'var(--brand)', marginTop: 3, flex: 'none' }}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    className={isHighlighted ? 'dp-btn' : 'dp-btn dp-btn-soft'}
                    style={{ width: '100%' }}
                    disabled={creatingPlanId === plan.id}
                    onClick={() => void handleSelectPlan(plan)}
                  >
                    {creatingPlanId === plan.id
                      ? 'Đang tạo đơn hàng...'
                      : user?.vipActive
                      ? 'Gia hạn gói này'
                      : 'Đăng ký gói này'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Perks */}
        <div className="pd-perks" style={{ marginBottom: 28 }}>
          <div className="pd-perk">
            <i className="fas fa-bolt" />
            <b>Kích hoạt tự động</b>
            <span>Hệ thống tự động nâng cấp VIP ngay khi webhook thanh toán xác thực hợp lệ.</span>
          </div>
          <div className="pd-perk">
            <i className="fab fa-google-drive" />
            <b>Google Drive tốc độ cao</b>
            <span>Tải file gốc trực tiếp thông qua máy chủ bảo mật, không quảng cáo rút gọn link.</span>
          </div>
          <div className="pd-perk">
            <i className="fas fa-shield-halved" />
            <b>Minh bạch & An toàn</b>
            <span>Mọi giao dịch được lưu lịch sử chi tiết trên Cloudflare D1 và tự động gia hạn cộng dồn.</span>
          </div>
        </div>

        {/* User Transaction History */}
        {user && transactions.length > 0 && (
          <div className="dp-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 className="dp-h2" style={{ marginBottom: 0 }}>
                <i className="fas fa-receipt" style={{ color: 'var(--brand)' }} /> Giao dịch gần đây của bạn
              </h2>
              <button
                type="button"
                className="dp-btn dp-btn-outline dp-btn-sm"
                disabled={checkingStatus}
                onClick={() => void handleRefreshPaymentStatus()}
              >
                <i className="fas fa-rotate" /> Cập nhật
              </button>
            </div>
            <div className="dp-table-wrap">
              <table className="dp-table">
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>Gói</th>
                    <th>Số tiền</th>
                    <th>Trạng thái</th>
                    <th>Tạo lúc</th>
                    <th>Thanh toán lúc</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <code>{tx.order_code}</code>
                      </td>
                      <td>{tx.plan_name}</td>
                      <td style={{ fontWeight: 600 }}>{formatVnd(tx.amount_vnd)}</td>
                      <td>
                        <span className={statusBadge(tx.status)}>{tx.status}</span>
                      </td>
                      <td>{formatDateTime(tx.created_at)}</td>
                      <td>{formatDateTime(tx.paid_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
