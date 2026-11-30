import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  ApiError,
  apiFetch,
  formatDateTime,
  formatVnd,
  triggerProtectedDownload,
} from '../lib/api';
import type { SafeUser } from '../lib/types';

type AccountTab = 'profile' | 'sessions' | 'downloads' | 'vip';

interface ApiSessionItem {
  id: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

interface ApiDownloadItem {
  id: string;
  status: string;
  created_at: string;
  resource_id: string;
  title: string;
  access_level: 'FREE' | 'VIP';
  file_size: string;
  file_format: string;
}

interface ApiSubscriptionItem {
  id: string;
  status: string;
  starts_at: string;
  expires_at: string;
  created_at: string;
  plan_name: string;
  duration_days: number;
}

interface ApiTransactionItem {
  id: string;
  order_code: string;
  amount_vnd: number;
  currency: string;
  provider: string;
  status: 'Pending' | 'Success' | 'Failed' | 'Expired';
  payment_note: string | null;
  created_at: string;
  paid_at: string | null;
  plan_name: string;
  duration_days: number;
}

function getStatusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'success' || s === 'active') return 'dp-badge dp-badge-success';
  if (s === 'pending') return 'dp-badge dp-badge-pending';
  if (s === 'failed') return 'dp-badge dp-badge-failed';
  return 'dp-badge dp-badge-expired';
}

function getRoleBadgeClass(role: string): string {
  if (role === 'ADMIN') return 'dp-badge dp-badge-admin';
  if (role === 'VIP') return 'dp-badge dp-badge-vip';
  return 'dp-badge dp-badge-free';
}

export function AccountPage() {
  const { user, loading, setAuthUser, refreshAuth, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AccountTab>('profile');

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  // Tab data
  const [sessions, setSessions] = useState<ApiSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [downloads, setDownloads] = useState<ApiDownloadItem[]>([]);
  const [loadingDownloads, setLoadingDownloads] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [subscriptions, setSubscriptions] = useState<ApiSubscriptionItem[]>([]);
  const [transactions, setTransactions] = useState<ApiTransactionItem[]>([]);
  const [loadingVip, setLoadingVip] = useState(false);

  useEffect(() => {
    document.title = 'Tài khoản cá nhân — DoHoa Pro';
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login?next=/p/account.html', { replace: true });
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName || '');
      setEmail(user.email || '');
      setAvatarUrl(user.avatarUrl || '');
    }
  }, [user]);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await apiFetch<{ sessions: ApiSessionItem[] }>('/api/auth/sessions');
      setSessions(res.sessions || []);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tải danh sách phiên đăng nhập.', {
        type: 'error',
      });
    } finally {
      setLoadingSessions(false);
    }
  }, [toast]);

  const loadDownloads = useCallback(async () => {
    setLoadingDownloads(true);
    try {
      const res = await apiFetch<{ downloads: ApiDownloadItem[] }>('/api/auth/downloads');
      setDownloads(res.downloads || []);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tải lịch sử tải xuống.', {
        type: 'error',
      });
    } finally {
      setLoadingDownloads(false);
    }
  }, [toast]);

  const loadVipStatus = useCallback(async () => {
    setLoadingVip(true);
    try {
      const res = await apiFetch<{
        user: SafeUser;
        subscriptions: ApiSubscriptionItem[];
        transactions: ApiTransactionItem[];
      }>('/api/vip/status');
      if (res.user) setAuthUser(res.user);
      setSubscriptions(res.subscriptions || []);
      setTransactions(res.transactions || []);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tải trạng thái VIP.', {
        type: 'error',
      });
    } finally {
      setLoadingVip(false);
    }
  }, [setAuthUser, toast]);

  useEffect(() => {
    if (!user) return;
    if (activeTab === 'sessions') void loadSessions();
    if (activeTab === 'downloads') void loadDownloads();
    if (activeTab === 'vip') void loadVipStatus();
  }, [activeTab, user, loadSessions, loadDownloads, loadVipStatus]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ user: SafeUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: displayName.trim(),
          email: email.trim(),
          avatarUrl: avatarUrl.trim(),
        }),
      });
      setAuthUser(res.user);
      toast('Đã cập nhật thông tin tài khoản.', { type: 'success', id: 'profile' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Cập nhật hồ sơ thất bại.', {
        type: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast('Mật khẩu mới xác nhận không khớp.', { type: 'error' });
      return;
    }
    setSavingPass(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast(res.message || 'Đổi mật khẩu thành công.', { type: 'success', id: 'pass' });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Đổi mật khẩu thất bại.', {
        type: 'error',
      });
    } finally {
      setSavingPass(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      const res = await apiFetch<{ ok: boolean; revokedCurrent?: boolean }>(
        `/api/auth/sessions/${encodeURIComponent(sessionId)}`,
        { method: 'DELETE' }
      );
      if (res.revokedCurrent) {
        await refreshAuth();
        toast('Bạn đã thu hồi phiên hiện tại.', { type: 'info' });
        navigate('/login', { replace: true });
      } else {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        toast('Đã thu hồi phiên đăng nhập.', { type: 'success' });
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể thu hồi phiên.', {
        type: 'error',
      });
    } finally {
      setRevokingId(null);
    }
  };

  const handleRedownload = async (resourceId: string) => {
    setDownloadingId(resourceId);
    try {
      const result = await triggerProtectedDownload(resourceId);
      if (!result.ok) {
        toast(result.error || 'Không thể tải tài nguyên.', {
          type: result.status === 403 ? 'warn' : 'error',
        });
      } else {
        toast('Đang tải tài nguyên xuống máy...', { type: 'success' });
      }
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading || !user) {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Tài khoản">
        <div className="dp-page">
          <div className="dp-card" style={{ textAlign: 'center', padding: 48 }}>
            <i className="fas fa-spinner fa-spin" style={{ fontSize: 22, color: 'var(--brand)' }} />
            <p style={{ marginTop: 12, color: 'var(--muted)' }}>Đang xác thực phiên đăng nhập...</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="Tài khoản">
      <div className="dp-page">
        <div className="dp-page-head" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <div>
            <h1>Tài khoản cá nhân</h1>
            <p>Quản lý thông tin hồ sơ, bảo mật phiên đăng nhập và quyền lợi VIP của bạn.</p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {user.effectiveRole === 'ADMIN' && (
              <Link to="/admin" className="dp-btn dp-btn-soft">
                <i className="fas fa-shield-halved" /> Quản trị hệ thống
              </Link>
            )}
            <Link to="/vip" className="dp-btn">
              <i className="fas fa-crown" /> {user.vipActive ? 'Gia hạn VIP' : 'Nâng cấp VIP'}
            </Link>
            <button
              type="button"
              className="dp-btn dp-btn-outline"
              onClick={async () => {
                await logout();
                toast('Đã đăng xuất an toàn.', { type: 'info' });
                navigate('/');
              }}
            >
              <i className="fas fa-right-from-bracket" /> Đăng xuất
            </button>
          </div>
        </div>

        {/* Account overview banner */}
        <div className="dp-card" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                style={{ width: 58, height: 58, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--line)' }}
              />
            ) : (
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: '50%',
                  background: 'var(--brand-soft)',
                  color: 'var(--brand)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  fontWeight: 700,
                }}
              >
                {(user.displayName || user.email).slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: 18 }}>{user.displayName}</strong>
                <span className={getRoleBadgeClass(user.effectiveRole)}>{user.effectiveRole}</span>
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{user.email}</div>
              <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
                Tham gia: {formatDateTime(user.createdAt)}
              </div>
            </div>
          </div>

          <div
            style={{
              padding: '12px 18px',
              borderRadius: 14,
              background: 'var(--bg)',
              border: '1px solid var(--line)',
              minWidth: 230,
            }}
          >
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 4 }}>Trạng thái gói VIP</div>
            {user.effectiveRole === 'ADMIN' ? (
              <div style={{ fontWeight: 600, color: 'var(--brand)' }}>
                <i className="fas fa-shield-check" /> Toàn quyền Quản trị viên
              </div>
            ) : user.vipActive ? (
              <>
                <div style={{ fontWeight: 600, color: '#b86600' }}>
                  <i className="fas fa-crown" /> {user.vipPlanName || 'VIP đang hoạt động'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  Hết hạn: {formatDateTime(user.vipExpiresAt)}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontWeight: 600, color: 'var(--ink)' }}>Tài khoản Miễn phí (FREE)</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  Nâng cấp VIP để tải toàn bộ tài nguyên cao cấp.
                </div>
              </>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="dp-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            className={`dp-tab ${activeTab === 'profile' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <i className="fas fa-user-pen" /> Hồ sơ & Mật khẩu
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sessions'}
            className={`dp-tab ${activeTab === 'sessions' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('sessions')}
          >
            <i className="fas fa-laptop-code" /> Phiên đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'downloads'}
            className={`dp-tab ${activeTab === 'downloads' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('downloads')}
          >
            <i className="fas fa-cloud-arrow-down" /> Lịch sử tải xuống
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'vip'}
            className={`dp-tab ${activeTab === 'vip' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('vip')}
          >
            <i className="fas fa-receipt" /> Gói VIP & Giao dịch
          </button>
        </div>

        {/* Tab 1: Profile & Password */}
        {activeTab === 'profile' && (
          <div className="dp-grid-2">
            <div className="dp-card">
              <h2 className="dp-h2">
                <i className="fas fa-id-card" style={{ color: 'var(--brand)' }} /> Thông tin cá nhân
              </h2>
              <form className="dp-form" onSubmit={handleSaveProfile}>
                <div className="dp-field">
                  <label htmlFor="acc-name">Tên hiển thị</label>
                  <input
                    id="acc-name"
                    className="dp-input"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="acc-email">Địa chỉ Email</label>
                  <input
                    id="acc-email"
                    className="dp-input"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="acc-avatar">Ảnh đại diện (URL https://)</label>
                  <input
                    id="acc-avatar"
                    className="dp-input"
                    type="url"
                    placeholder="https://example.com/avatar.jpg"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                  />
                </div>
                <button type="submit" className="dp-btn" disabled={savingProfile}>
                  {savingProfile ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </form>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">
                <i className="fas fa-lock" style={{ color: 'var(--brand)' }} /> Đổi mật khẩu
              </h2>
              <form className="dp-form" onSubmit={handleChangePassword}>
                <div className="dp-field">
                  <label htmlFor="acc-cur-pass">Mật khẩu hiện tại</label>
                  <input
                    id="acc-cur-pass"
                    className="dp-input"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="acc-new-pass">Mật khẩu mới</label>
                  <input
                    id="acc-new-pass"
                    className="dp-input"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Tối thiểu 8 ký tự (chữ hoa, chữ thường, số)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
                <div className="dp-field">
                  <label htmlFor="acc-confirm-pass">Xác nhận mật khẩu mới</label>
                  <input
                    id="acc-confirm-pass"
                    className="dp-input"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
                <button type="submit" className="dp-btn" disabled={savingPass}>
                  {savingPass ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Tab 2: Sessions */}
        {activeTab === 'sessions' && (
          <div className="dp-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 className="dp-h2" style={{ marginBottom: 0 }}>
                <i className="fas fa-shield-halved" style={{ color: 'var(--brand)' }} /> Các phiên đăng nhập đang hoạt động
              </h2>
              <button type="button" className="dp-btn dp-btn-outline dp-btn-sm" onClick={() => void loadSessions()}>
                <i className="fas fa-rotate" /> Làm mới
              </button>
            </div>
            {loadingSessions ? (
              <p style={{ color: 'var(--muted)' }}>Đang tải danh sách phiên...</p>
            ) : sessions.length === 0 ? (
              <p style={{ color: 'var(--muted)' }}>Không có phiên đăng nhập nào.</p>
            ) : (
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Thiết bị / Trình duyệt</th>
                      <th>Địa chỉ IP</th>
                      <th>Hoạt động gần nhất</th>
                      <th>Hết hạn</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <div style={{ fontWeight: 500, maxWidth: 320, wordBreak: 'break-word' }}>
                            {s.userAgent || 'Không xác định'}
                          </div>
                          {s.isCurrent && (
                            <span className="dp-badge dp-badge-free" style={{ marginTop: 4 }}>
                              Phiên hiện tại
                            </span>
                          )}
                        </td>
                        <td>{s.ipAddress || '—'}</td>
                        <td>{formatDateTime(s.lastSeenAt)}</td>
                        <td>{formatDateTime(s.expiresAt)}</td>
                        <td>
                          <button
                            type="button"
                            className="dp-btn dp-btn-danger dp-btn-sm"
                            disabled={revokingId === s.id}
                            onClick={() => void handleRevokeSession(s.id)}
                          >
                            {revokingId === s.id ? 'Đang xử lý...' : 'Thu hồi'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Downloads */}
        {activeTab === 'downloads' && (
          <div className="dp-card">
            <h2 className="dp-h2">
              <i className="fas fa-clock-rotate-left" style={{ color: 'var(--brand)' }} /> Lịch sử tải tài nguyên
            </h2>
            {loadingDownloads ? (
              <p style={{ color: 'var(--muted)' }}>Đang tải lịch sử...</p>
            ) : downloads.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--muted)' }}>
                <p>Bạn chưa tải xuống tài nguyên nào.</p>
                <Link to="/resources" className="dp-btn dp-btn-soft" style={{ marginTop: 12 }}>
                  Khám phá Kho tài nguyên
                </Link>
              </div>
            ) : (
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Tài nguyên</th>
                      <th>Phân loại</th>
                      <th>Định dạng / Dung lượng</th>
                      <th>Thời gian</th>
                      <th>Tải lại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {downloads.map((d) => (
                      <tr key={d.id}>
                        <td style={{ fontWeight: 500 }}>{d.title}</td>
                        <td>
                          <span className={d.access_level === 'VIP' ? 'dp-badge dp-badge-vip' : 'dp-badge dp-badge-free'}>
                            {d.access_level}
                          </span>
                        </td>
                        <td>
                          {d.file_format || '—'} · {d.file_size || '—'}
                        </td>
                        <td>{formatDateTime(d.created_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="dp-btn dp-btn-soft dp-btn-sm"
                            disabled={downloadingId === d.resource_id}
                            onClick={() => void handleRedownload(d.resource_id)}
                          >
                            <i className="fas fa-download" />{' '}
                            {downloadingId === d.resource_id ? 'Đang tải...' : 'Tải lại'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: VIP & Transactions */}
        {activeTab === 'vip' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="dp-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 className="dp-h2" style={{ marginBottom: 0 }}>
                  <i className="fas fa-crown" style={{ color: '#b86600' }} /> Lịch sử gói VIP
                </h2>
                <Link to="/vip" className="dp-btn dp-btn-sm">
                  Xem các gói VIP
                </Link>
              </div>
              {loadingVip ? (
                <p style={{ color: 'var(--muted)' }}>Đang tải dữ liệu gói VIP...</p>
              ) : subscriptions.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>Bạn chưa có gói VIP nào được kích hoạt.</p>
              ) : (
                <div className="dp-table-wrap">
                  <table className="dp-table">
                    <thead>
                      <tr>
                        <th>Gói đăng ký</th>
                        <th>Trạng thái</th>
                        <th>Bắt đầu</th>
                        <th>Hết hạn</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptions.map((sub) => (
                        <tr key={sub.id}>
                          <td style={{ fontWeight: 600 }}>{sub.plan_name}</td>
                          <td>
                            <span className={getStatusBadgeClass(sub.status)}>{sub.status}</span>
                          </td>
                          <td>{formatDateTime(sub.starts_at)}</td>
                          <td>{formatDateTime(sub.expires_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">
                <i className="fas fa-file-invoice-dollar" style={{ color: 'var(--brand)' }} /> Lịch sử giao dịch thanh toán
              </h2>
              {loadingVip ? (
                <p style={{ color: 'var(--muted)' }}>Đang tải lịch sử giao dịch...</p>
              ) : transactions.length === 0 ? (
                <p style={{ color: 'var(--muted)' }}>Chưa có giao dịch nào.</p>
              ) : (
                <div className="dp-table-wrap">
                  <table className="dp-table">
                    <thead>
                      <tr>
                        <th>Mã đơn</th>
                        <th>Gói VIP</th>
                        <th>Số tiền</th>
                        <th>Trạng thái</th>
                        <th>Ngày tạo</th>
                        <th>Xác nhận lúc</th>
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
                            <span className={getStatusBadgeClass(tx.status)}>{tx.status}</span>
                          </td>
                          <td>{formatDateTime(tx.created_at)}</td>
                          <td>{formatDateTime(tx.paid_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
