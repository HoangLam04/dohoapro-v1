import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiFetch, formatDateTime, formatVnd } from '../lib/api';
import type { SafeUser, UserRole } from '../lib/types';

type AdminTab = 'overview' | 'users' | 'plans' | 'resources' | 'posts' | 'transactions' | 'audit';

interface OverviewData {
  stats: {
    totalUsers: number;
    activeVips: number;
    totalResources: number;
    totalPosts: number;
    paidTransactions: number;
    totalRevenueVnd: number;
    pendingTransactions: number;
    totalDownloads: number;
  };
  integrations: {
    googleDriveConfigured: boolean;
    webhookConfigured: boolean;
  };
}

interface AdminUserRow {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  vip_expires_at: string | null;
}

interface AdminPlanRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  price_vnd: number;
  original_price_vnd: number | null;
  duration_days: number;
  badge: string;
  features_json: string;
  is_active: number;
  sort_order: number;
}

interface AdminCategoryRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
}

interface AdminResourceRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnail_url: string;
  category_id: string | null;
  category_name: string | null;
  file_size: string;
  file_format: string;
  access_level: 'FREE' | 'VIP';
  google_drive_file_id: string;
  download_count: number;
  is_published: number;
  created_at: string;
}

interface AdminPostRow {
  id: string;
  slug: string;
  legacy_path: string;
  title: string;
  excerpt: string;
  content_type: string;
  featured_image: string;
  access_badge: string;
  tags_json: string;
  resource_id: string | null;
  is_published: number;
  published_at: string;
}

interface AdminTransactionRow {
  id: string;
  order_code: string;
  user_email: string;
  user_name: string;
  plan_name: string;
  amount_vnd: number;
  provider: string;
  status: 'Pending' | 'Success' | 'Failed' | 'Expired';
  provider_tx_id: string | null;
  created_at: string;
  paid_at: string | null;
}

interface AuditLogRow {
  id: string;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata_json: string | null;
  ip_address: string | null;
  created_at: string;
}

function badgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'success' || s === 'free') return 'dp-badge dp-badge-success';
  if (s === 'pending' || s === 'vip') return 'dp-badge dp-badge-vip';
  if (s === 'admin') return 'dp-badge dp-badge-admin';
  if (s === 'failed') return 'dp-badge dp-badge-failed';
  return 'dp-badge dp-badge-expired';
}

export function AdminPage() {
  const { user, loading: authLoading, setAuthUser } = useAuth();
  const { toast } = useToast();

  // Bootstrap first admin state
  const [bootstrapChecked, setBootstrapChecked] = useState(false);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [requiresSecret, setRequiresSecret] = useState(false);
  const [bootName, setBootName] = useState('');
  const [bootEmail, setBootEmail] = useState('');
  const [bootPass, setBootPass] = useState('');
  const [bootPass2, setBootPass2] = useState('');
  const [bootSecret, setBootSecret] = useState('');
  const [bootSubmitting, setBootSubmitting] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  // Admin Console state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [plans, setPlans] = useState<AdminPlanRow[]>([]);
  const [categories, setCategories] = useState<AdminCategoryRow[]>([]);
  const [resources, setResources] = useState<AdminResourceRow[]>([]);
  const [posts, setPosts] = useState<AdminPostRow[]>([]);
  const [transactions, setTransactions] = useState<AdminTransactionRow[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loadingTab, setLoadingTab] = useState(false);

  // Create plan form
  const [planName, setPlanName] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planPrice, setPlanPrice] = useState('99000');
  const [planOrigPrice, setPlanOrigPrice] = useState('');
  const [planDays, setPlanDays] = useState('30');
  const [planBadge, setPlanBadge] = useState('');
  const [planFeatures, setPlanFeatures] = useState(
    'Tải không giới hạn tài nguyên VIP\nTốc độ Google Drive API trực tiếp'
  );

  // Create category form
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Create resource form
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resThumb, setResThumb] = useState('');
  const [resCatId, setResCatId] = useState('');
  const [resSize, setResSize] = useState('120 MB');
  const [resFormat, setResFormat] = useState('PSD / AI');
  const [resAccess, setResAccess] = useState<'FREE' | 'VIP'>('VIP');
  const [resDriveId, setResDriveId] = useState('');

  // Create post form
  const [postTitle, setPostTitle] = useState('');
  const [postExcerpt, setPostExcerpt] = useState('');
  const [postImage, setPostImage] = useState('');
  const [postBadge, setPostBadge] = useState<'Free' | 'Premium' | 'Product' | 'None'>('Free');
  const [postTags, setPostTags] = useState('Photoshop, Banner');
  const [postResourceId, setPostResourceId] = useState('');
  const [postBoxTitle, setPostBoxTitle] = useState('');
  const [postBoxSub, setPostBoxSub] = useState('');
  const [postBody, setPostBody] = useState('');

  useEffect(() => {
    document.title = 'Quản trị hệ thống — DoHoa Pro';
  }, []);

  const checkBootstrap = useCallback(async () => {
    try {
      const res = await apiFetch<{ hasAdmin: boolean; requiresSecret: boolean }>(
        '/api/auth/bootstrap-status'
      );
      setHasAdmin(res.hasAdmin);
      setRequiresSecret(res.requiresSecret);
    } catch {
      setHasAdmin(true);
    } finally {
      setBootstrapChecked(true);
    }
  }, []);

  useEffect(() => {
    void checkBootstrap();
  }, [checkBootstrap]);

  const loadTabData = useCallback(
    async (targetTab: AdminTab) => {
      if (!user || user.effectiveRole !== 'ADMIN') return;
      setLoadingTab(true);
      try {
        if (targetTab === 'overview') {
          const res = await apiFetch<OverviewData>('/api/admin/overview');
          setOverview(res);
        } else if (targetTab === 'users') {
          const res = await apiFetch<{ users: AdminUserRow[] }>('/api/admin/users');
          setUsers(res.users || []);
        } else if (targetTab === 'plans') {
          const res = await apiFetch<{ plans: AdminPlanRow[] }>('/api/admin/plans');
          setPlans(res.plans || []);
        } else if (targetTab === 'resources') {
          const [catRes, resList] = await Promise.all([
            apiFetch<{ categories: AdminCategoryRow[] }>('/api/admin/categories'),
            apiFetch<{ resources: AdminResourceRow[] }>('/api/admin/resources'),
          ]);
          setCategories(catRes.categories || []);
          setResources(resList.resources || []);
        } else if (targetTab === 'posts') {
          const [postsRes, resList] = await Promise.all([
            apiFetch<{ posts: AdminPostRow[] }>('/api/admin/posts'),
            apiFetch<{ resources: AdminResourceRow[] }>('/api/admin/resources'),
          ]);
          setPosts(postsRes.posts || []);
          setResources(resList.resources || []);
        } else if (targetTab === 'transactions') {
          const res = await apiFetch<{ transactions: AdminTransactionRow[] }>(
            '/api/admin/transactions'
          );
          setTransactions(res.transactions || []);
        } else if (targetTab === 'audit') {
          const res = await apiFetch<{ logs: AuditLogRow[] }>('/api/admin/audit-logs');
          setLogs(res.logs || []);
        }
      } catch (err) {
        toast(err instanceof ApiError ? err.message : 'Không thể tải dữ liệu quản trị.', {
          type: 'error',
        });
      } finally {
        setLoadingTab(false);
      }
    },
    [user, toast]
  );

  useEffect(() => {
    if (user?.effectiveRole === 'ADMIN') {
      void loadTabData(tab);
    }
  }, [user, tab, loadTabData]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBootError(null);
    if (bootPass !== bootPass2) {
      setBootError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBootSubmitting(true);
    try {
      const res = await apiFetch<{ user: SafeUser; csrfToken: string }>(
        '/api/auth/bootstrap-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            displayName: bootName.trim(),
            email: bootEmail.trim(),
            password: bootPass,
            bootstrapSecret: bootSecret.trim() || undefined,
          }),
        }
      );
      setAuthUser(res.user, res.csrfToken);
      setHasAdmin(true);
      toast('Đã khởi tạo tài khoản Quản trị viên đầu tiên thành công!', { type: 'success' });
    } catch (err) {
      setBootError(err instanceof ApiError ? err.message : 'Khởi tạo quản trị viên thất bại.');
    } finally {
      setBootSubmitting(false);
    }
  };

  // User actions
  const handleUpdateUser = async (
    id: string,
    payload: { role?: UserRole; isActive?: boolean; grantVipDays?: number }
  ) => {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast('Đã cập nhật người dùng.', { type: 'success' });
      void loadTabData('users');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Cập nhật thất bại.', { type: 'error' });
    }
  };

  // Plan actions
  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: planName.trim(),
          description: planDesc.trim(),
          priceVnd: Number(planPrice),
          originalPriceVnd: planOrigPrice ? Number(planOrigPrice) : null,
          durationDays: Number(planDays),
          badge: planBadge.trim(),
          features: planFeatures
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      setPlanName('');
      setPlanDesc('');
      setPlanBadge('');
      toast('Đã tạo gói VIP mới.', { type: 'success' });
      void loadTabData('plans');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tạo gói VIP.', { type: 'error' });
    }
  };

  const handleTogglePlan = async (plan: AdminPlanRow) => {
    try {
      await apiFetch(`/api/admin/plans/${encodeURIComponent(plan.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !plan.is_active }),
      });
      toast('Đã cập nhật trạng thái gói VIP.', { type: 'success' });
      void loadTabData('plans');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Cập nhật thất bại.', { type: 'error' });
    }
  };

  // Category actions
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName.trim(), description: catDesc.trim() }),
      });
      setCatName('');
      setCatDesc('');
      toast('Đã thêm danh mục mới.', { type: 'success' });
      void loadTabData('resources');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tạo danh mục.', { type: 'error' });
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await apiFetch(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast('Đã xoá danh mục.', { type: 'info' });
      void loadTabData('resources');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể xoá danh mục.', { type: 'error' });
    }
  };

  // Resource actions
  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/resources', {
        method: 'POST',
        body: JSON.stringify({
          title: resTitle.trim(),
          description: resDesc.trim(),
          thumbnailUrl: resThumb.trim(),
          categoryId: resCatId || null,
          fileSize: resSize.trim(),
          fileFormat: resFormat.trim(),
          accessLevel: resAccess,
          googleDriveFileId: resDriveId.trim(),
        }),
      });
      setResTitle('');
      setResDesc('');
      setResThumb('');
      setResDriveId('');
      toast('Đã thêm tài nguyên mới.', { type: 'success' });
      void loadTabData('resources');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tạo tài nguyên.', { type: 'error' });
    }
  };

  const handleToggleResourceAccess = async (r: AdminResourceRow) => {
    try {
      await apiFetch(`/api/admin/resources/${encodeURIComponent(r.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ accessLevel: r.access_level === 'VIP' ? 'FREE' : 'VIP' }),
      });
      toast('Đã đổi phân quyền tài nguyên.', { type: 'success' });
      void loadTabData('resources');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Cập nhật thất bại.', { type: 'error' });
    }
  };

  const handleDeleteResource = async (id: string) => {
    try {
      await apiFetch(`/api/admin/resources/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast('Đã xoá tài nguyên.', { type: 'info' });
      void loadTabData('resources');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể xoá tài nguyên.', { type: 'error' });
    }
  };

  // Post actions
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: postTitle.trim(),
          excerpt: postExcerpt.trim(),
          featuredImage: postImage.trim(),
          accessBadge: postBadge,
          tags: postTags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          resourceId: postResourceId || null,
          boxTitle: postBoxTitle.trim() || undefined,
          boxSubtitle: postBoxSub.trim() || undefined,
          bodyText: postBody.trim() || undefined,
        }),
      });
      setPostTitle('');
      setPostExcerpt('');
      setPostImage('');
      setPostBoxTitle('');
      setPostBoxSub('');
      setPostBody('');
      toast('Đã xuất bản bài viết mới.', { type: 'success' });
      void loadTabData('posts');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể tạo bài viết.', { type: 'error' });
    }
  };

  const handleDeletePost = async (id: string) => {
    try {
      await apiFetch(`/api/admin/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast('Đã xoá bài viết.', { type: 'info' });
      void loadTabData('posts');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể xoá bài viết.', { type: 'error' });
    }
  };

  // Transaction actions (only Pending -> Failed/Expired)
  const handleUpdateTransaction = async (id: string, status: 'Failed' | 'Expired') => {
    try {
      await apiFetch(`/api/admin/transactions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast(`Đã chuyển trạng thái giao dịch sang ${status}.`, { type: 'info' });
      void loadTabData('transactions');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Không thể cập nhật giao dịch.', {
        type: 'error',
      });
    }
  };

  if (authLoading || !bootstrapChecked) {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Quản trị">
        <div className="dp-page">
          <div className="dp-card" style={{ textAlign: 'center', padding: 48 }}>
            <i className="fas fa-spinner fa-spin" style={{ color: 'var(--brand)', fontSize: 22 }} />
            <p style={{ marginTop: 12, color: 'var(--muted)' }}>Đang kiểm tra quyền quản trị...</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  // Case 1: One-time first admin bootstrap (no hardcoded admin credentials)
  if (!hasAdmin) {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Khởi tạo quản trị viên">
        <div className="dp-page dp-auth-wrap">
          <div className="dp-card">
            <div style={{ textAlign: 'center', marginBottom: 18 }}>
              <span className="dp-badge dp-badge-admin" style={{ marginBottom: 8 }}>
                <i className="fas fa-shield-halved" /> THIẾT LẬP LẦN ĐẦU
              </span>
              <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>
                Khởi tạo Quản trị viên đầu tiên
              </h1>
              <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                Hệ thống chưa có tài khoản ADMIN. Biểu mẫu này chỉ hoạt động duy nhất một lần và sẽ tự
                khoá ngay sau khi hoàn tất.
              </p>
            </div>

            {bootError && <div className="dp-alert dp-alert-error">{bootError}</div>}

            <form className="dp-form" onSubmit={handleBootstrapAdmin}>
              <div className="dp-field">
                <label htmlFor="boot-name">Tên quản trị viên</label>
                <input
                  id="boot-name"
                  className="dp-input"
                  type="text"
                  required
                  placeholder="DoHoa Pro Admin"
                  value={bootName}
                  onChange={(e) => setBootName(e.target.value)}
                />
              </div>
              <div className="dp-field">
                <label htmlFor="boot-email">Email quản trị</label>
                <input
                  id="boot-email"
                  className="dp-input"
                  type="email"
                  required
                  placeholder="admin@dohoapro.com"
                  value={bootEmail}
                  onChange={(e) => setBootEmail(e.target.value)}
                />
              </div>
              <div className="dp-field">
                <label htmlFor="boot-pass">Mật khẩu mạnh</label>
                <input
                  id="boot-pass"
                  className="dp-input"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Tối thiểu 8 ký tự (chữ hoa, chữ thường, số)"
                  value={bootPass}
                  onChange={(e) => setBootPass(e.target.value)}
                />
              </div>
              <div className="dp-field">
                <label htmlFor="boot-pass2">Xác nhận mật khẩu</label>
                <input
                  id="boot-pass2"
                  className="dp-input"
                  type="password"
                  required
                  minLength={8}
                  value={bootPass2}
                  onChange={(e) => setBootPass2(e.target.value)}
                />
              </div>
              {requiresSecret && (
                <div className="dp-field">
                  <label htmlFor="boot-secret">Mã bí mật khởi tạo (ADMIN_BOOTSTRAP_SECRET)</label>
                  <input
                    id="boot-secret"
                    className="dp-input"
                    type="password"
                    required
                    value={bootSecret}
                    onChange={(e) => setBootSecret(e.target.value)}
                  />
                </div>
              )}
              <button type="submit" className="dp-btn" style={{ width: '100%' }} disabled={bootSubmitting}>
                {bootSubmitting ? 'Đang khởi tạo...' : 'Tạo tài khoản Quản trị viên'}
              </button>
            </form>
          </div>
        </div>
      </AppLayout>
    );
  }

  // Case 2: Not authenticated or not ADMIN
  if (!user || user.effectiveRole !== 'ADMIN') {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Quản trị">
        <div className="dp-page dp-auth-wrap">
          <div className="dp-card" style={{ textAlign: 'center' }}>
            <i className="fas fa-lock" style={{ fontSize: 34, color: 'var(--brand)', marginBottom: 12 }} />
            <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 8 }}>
              Yêu cầu quyền Quản trị viên (ADMIN)
            </h1>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', marginBottom: 20 }}>
              Khu vực này được bảo vệ bởi hệ thống phân quyền backend. Vui lòng đăng nhập bằng tài
              khoản có vai trò ADMIN để tiếp tục.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
              {!user ? (
                <Link to="/login?next=/admin" className="dp-btn">
                  Đăng nhập ADMIN
                </Link>
              ) : (
                <Link to="/p/account.html" className="dp-btn dp-btn-soft">
                  Về trang tài khoản
                </Link>
              )}
              <Link to="/" className="dp-btn dp-btn-outline">
                Về trang chủ
              </Link>
            </div>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="Quản trị hệ thống">
      <div className="dp-page">
        <div className="dp-page-head" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <h1>Quản trị hệ thống DoHoa Pro</h1>
            <p>Quản lý người dùng, phân quyền VIP, tài nguyên Google Drive, bài viết và giao dịch D1.</p>
          </div>
          <button
            type="button"
            className="dp-btn dp-btn-outline dp-btn-sm"
            onClick={() => void loadTabData(tab)}
          >
            <i className="fas fa-rotate" /> Tải lại dữ liệu
          </button>
        </div>

        {/* Admin Navigation Tabs */}
        <div className="dp-tabs" role="tablist">
          {(
            [
              ['overview', 'fa-chart-line', 'Tổng quan'],
              ['users', 'fa-users', 'Người dùng'],
              ['plans', 'fa-crown', 'Gói VIP'],
              ['resources', 'fa-folder-open', 'Tài nguyên & Danh mục'],
              ['posts', 'fa-newspaper', 'Bài viết'],
              ['transactions', 'fa-money-bill-transfer', 'Giao dịch'],
              ['audit', 'fa-clipboard-list', 'Nhật ký bảo mật'],
            ] as [AdminTab, string, string][]
          ).map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`dp-tab ${tab === key ? 'is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              <i className={`fas ${icon}`} /> {label}
            </button>
          ))}
        </div>

        {loadingTab && (
          <div style={{ marginBottom: 14, color: 'var(--muted)', fontSize: 13 }}>
            <i className="fas fa-spinner fa-spin" /> Đang đồng bộ dữ liệu...
          </div>
        )}

        {/* TAB: OVERVIEW */}
        {tab === 'overview' && overview && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="dp-grid-4">
              <div className="dp-stat">
                <div className="dp-stat-label">Tổng người dùng</div>
                <div className="dp-stat-val">{overview.stats.totalUsers}</div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">VIP đang hoạt động</div>
                <div className="dp-stat-val" style={{ color: '#b86600' }}>
                  {overview.stats.activeVips}
                </div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Tổng tài nguyên</div>
                <div className="dp-stat-val">{overview.stats.totalResources}</div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Tổng bài viết</div>
                <div className="dp-stat-val">{overview.stats.totalPosts}</div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Lượt tải xuống</div>
                <div className="dp-stat-val">{overview.stats.totalDownloads}</div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Giao dịch thành công</div>
                <div className="dp-stat-val" style={{ color: '#1f8f3e' }}>
                  {overview.stats.paidTransactions}
                </div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Đơn chờ thanh toán</div>
                <div className="dp-stat-val">{overview.stats.pendingTransactions}</div>
              </div>
              <div className="dp-stat">
                <div className="dp-stat-label">Doanh thu đã xác thực</div>
                <div className="dp-stat-val" style={{ color: 'var(--brand)', fontSize: 20 }}>
                  {formatVnd(overview.stats.totalRevenueVnd)}
                </div>
              </div>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">
                <i className="fas fa-plug" style={{ color: 'var(--brand)' }} /> Trạng thái tích hợp hạ tầng
              </h2>
              <div className="dp-grid-2">
                <div
                  className={
                    overview.integrations.googleDriveConfigured
                      ? 'dp-alert dp-alert-success'
                      : 'dp-alert dp-alert-warn'
                  }
                  style={{ marginBottom: 0 }}
                >
                  <strong>
                    <i className="fab fa-google-drive" /> Google Drive API:{' '}
                    {overview.integrations.googleDriveConfigured ? 'Đã cấu hình' : 'Chưa cấu hình khóa'}
                  </strong>
                  <p style={{ marginTop: 4, fontSize: 12.5 }}>
                    {overview.integrations.googleDriveConfigured
                      ? 'Máy chủ sẵn sàng tải luồng tệp trực tiếp từ Google Drive API mà không lộ link tải.'
                      : 'Bổ sung GOOGLE_SERVICE_ACCOUNT_EMAIL & GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY (hoặc GOOGLE_OAUTH_*) trong Cloudflare Secrets.'}
                  </p>
                </div>

                <div
                  className={
                    overview.integrations.webhookConfigured
                      ? 'dp-alert dp-alert-success'
                      : 'dp-alert dp-alert-warn'
                  }
                  style={{ marginBottom: 0 }}
                >
                  <strong>
                    <i className="fas fa-webhook" /> Payment Webhook HMAC:{' '}
                    {overview.integrations.webhookConfigured ? 'Đã cấu hình' : 'Chưa cấu hình khóa'}
                  </strong>
                  <p style={{ marginTop: 4, fontSize: 12.5 }}>
                    {overview.integrations.webhookConfigured
                      ? 'Endpoint /api/payments/webhook đang bảo vệ xác thực chữ ký HMAC-SHA256.'
                      : 'Thiết lập PAYMENT_WEBHOOK_SECRET và thông tin VietQR (PAYMENT_BANK_*) để kích hoạt VIP tự động.'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB: USERS */}
        {tab === 'users' && (
          <div className="dp-card">
            <h2 className="dp-h2">Quản lý người dùng ({users.length})</h2>
            <div className="dp-table-wrap">
              <table className="dp-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Vai trò</th>
                    <th>Hạn VIP</th>
                    <th>Trạng thái</th>
                    <th>Cấp VIP / Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{u.display_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{u.email}</div>
                      </td>
                      <td>
                        <select
                          className="dp-select"
                          style={{ padding: '5px 10px', width: 'auto', fontSize: 12.5 }}
                          value={u.role}
                          onChange={(e) =>
                            void handleUpdateUser(u.id, { role: e.target.value as UserRole })
                          }
                        >
                          <option value="FREE">FREE</option>
                          <option value="VIP">VIP</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td>{u.vip_expires_at ? formatDateTime(u.vip_expires_at) : '—'}</td>
                      <td>
                        <span className={u.is_active ? 'dp-badge dp-badge-free' : 'dp-badge dp-badge-failed'}>
                          {u.is_active ? 'Hoạt động' : 'Đã khoá'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="dp-btn dp-btn-soft dp-btn-sm"
                            onClick={() => void handleUpdateUser(u.id, { grantVipDays: 30 })}
                          >
                            +30 ngày VIP
                          </button>
                          <button
                            type="button"
                            className="dp-btn dp-btn-outline dp-btn-sm"
                            onClick={() => void handleUpdateUser(u.id, { isActive: !u.is_active })}
                          >
                            {u.is_active ? 'Khoá' : 'Mở khoá'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: PLANS */}
        {tab === 'plans' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="dp-card">
              <h2 className="dp-h2">Danh sách gói VIP ({plans.length})</h2>
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Tên gói</th>
                      <th>Giá</th>
                      <th>Thời hạn</th>
                      <th>Nhãn</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plans.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{p.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{p.description}</div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{formatVnd(p.price_vnd)}</td>
                        <td>{p.duration_days} ngày</td>
                        <td>{p.badge || '—'}</td>
                        <td>
                          <span className={p.is_active ? 'dp-badge dp-badge-free' : 'dp-badge dp-badge-expired'}>
                            {p.is_active ? 'Đang bán' : 'Đang ẩn'}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="dp-btn dp-btn-outline dp-btn-sm"
                            onClick={() => void handleTogglePlan(p)}
                          >
                            {p.is_active ? 'Tạm ẩn' : 'Kích hoạt'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">Thêm gói VIP mới</h2>
              <form className="dp-form" onSubmit={handleCreatePlan}>
                <div className="dp-grid-2">
                  <div className="dp-field">
                    <label>Tên gói</label>
                    <input
                      className="dp-input"
                      required
                      placeholder="VIP 3 Tháng"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Nhãn nổi bật (tuỳ chọn)</label>
                    <input
                      className="dp-input"
                      placeholder="Tiết kiệm 25%"
                      value={planBadge}
                      onChange={(e) => setPlanBadge(e.target.value)}
                    />
                  </div>
                </div>
                <div className="dp-field">
                  <label>Mô tả ngắn</label>
                  <input
                    className="dp-input"
                    required
                    value={planDesc}
                    onChange={(e) => setPlanDesc(e.target.value)}
                  />
                </div>
                <div className="dp-grid-3">
                  <div className="dp-field">
                    <label>Giá bán (VNĐ)</label>
                    <input
                      className="dp-input"
                      type="number"
                      min={1000}
                      required
                      value={planPrice}
                      onChange={(e) => setPlanPrice(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Giá gốc gạch ngang (tuỳ chọn)</label>
                    <input
                      className="dp-input"
                      type="number"
                      value={planOrigPrice}
                      onChange={(e) => setPlanOrigPrice(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Số ngày hiệu lực</label>
                    <input
                      className="dp-input"
                      type="number"
                      min={1}
                      required
                      value={planDays}
                      onChange={(e) => setPlanDays(e.target.value)}
                    />
                  </div>
                </div>
                <div className="dp-field">
                  <label>Quyền lợi (mỗi dòng một mục)</label>
                  <textarea
                    className="dp-textarea"
                    value={planFeatures}
                    onChange={(e) => setPlanFeatures(e.target.value)}
                  />
                </div>
                <div>
                  <button type="submit" className="dp-btn">
                    Tạo gói VIP
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB: RESOURCES & CATEGORIES */}
        {tab === 'resources' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="dp-card">
              <h2 className="dp-h2">Danh mục tài nguyên ({categories.length})</h2>
              <form
                onSubmit={handleCreateCategory}
                style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}
              >
                <input
                  className="dp-input"
                  style={{ flex: '1 1 200px' }}
                  required
                  placeholder="Tên danh mục mới..."
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                />
                <input
                  className="dp-input"
                  style={{ flex: '2 1 240px' }}
                  placeholder="Mô tả ngắn (tuỳ chọn)"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                />
                <button type="submit" className="dp-btn">
                  Thêm danh mục
                </button>
              </form>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {categories.map((c) => (
                  <span
                    key={c.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 12px',
                      borderRadius: 999,
                      background: 'var(--bg)',
                      border: '1px solid var(--line)',
                      fontSize: 13,
                    }}
                  >
                    <strong>{c.name}</strong>
                    <button
                      type="button"
                      aria-label={`Xoá ${c.name}`}
                      style={{ border: 0, background: 'none', color: '#d92d20', cursor: 'pointer' }}
                      onClick={() => void handleDeleteCategory(c.id)}
                    >
                      <i className="fas fa-times" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">Thêm tài nguyên Google Drive mới</h2>
              <form className="dp-form" onSubmit={handleCreateResource}>
                <div className="dp-grid-2">
                  <div className="dp-field">
                    <label>Tên tài nguyên</label>
                    <input
                      className="dp-input"
                      required
                      value={resTitle}
                      onChange={(e) => setResTitle(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Google Drive File ID (bảo mật phía backend)</label>
                    <input
                      className="dp-input"
                      required
                      placeholder="1AbCdEfGhIjKlMnOpQrStUvWxYz"
                      value={resDriveId}
                      onChange={(e) => setResDriveId(e.target.value)}
                    />
                  </div>
                </div>
                <div className="dp-field">
                  <label>Mô tả tài nguyên</label>
                  <input
                    className="dp-input"
                    required
                    value={resDesc}
                    onChange={(e) => setResDesc(e.target.value)}
                  />
                </div>
                <div className="dp-grid-2">
                  <div className="dp-field">
                    <label>URL ảnh đại diện</label>
                    <input
                      className="dp-input"
                      type="url"
                      placeholder="https://..."
                      value={resThumb}
                      onChange={(e) => setResThumb(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Danh mục</label>
                    <select
                      className="dp-select"
                      value={resCatId}
                      onChange={(e) => setResCatId(e.target.value)}
                    >
                      <option value="">-- Chọn danh mục --</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="dp-grid-3">
                  <div className="dp-field">
                    <label>Dung lượng</label>
                    <input
                      className="dp-input"
                      value={resSize}
                      onChange={(e) => setResSize(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Định dạng</label>
                    <input
                      className="dp-input"
                      value={resFormat}
                      onChange={(e) => setResFormat(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Phân loại quyền tải</label>
                    <select
                      className="dp-select"
                      value={resAccess}
                      onChange={(e) => setResAccess(e.target.value as 'FREE' | 'VIP')}
                    >
                      <option value="FREE">FREE (Miễn phí)</option>
                      <option value="VIP">VIP (Chỉ VIP/Admin)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <button type="submit" className="dp-btn">
                    Lưu tài nguyên
                  </button>
                </div>
              </form>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">Danh sách tài nguyên ({resources.length})</h2>
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Tài nguyên</th>
                      <th>Phân quyền</th>
                      <th>Drive File ID (Riêng tư)</th>
                      <th>Lượt tải</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resources.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{r.title}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                            {r.category_name || 'Chưa phân loại'} · {r.file_format} · {r.file_size}
                          </div>
                        </td>
                        <td>
                          <span className={r.access_level === 'VIP' ? 'dp-badge dp-badge-vip' : 'dp-badge dp-badge-free'}>
                            {r.access_level}
                          </span>
                        </td>
                        <td>
                          <code style={{ fontSize: 12 }}>{r.google_drive_file_id || 'Chưa gắn ID'}</code>
                        </td>
                        <td>{r.download_count}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="dp-btn dp-btn-soft dp-btn-sm"
                              onClick={() => void handleToggleResourceAccess(r)}
                            >
                              Đổi sang {r.access_level === 'VIP' ? 'FREE' : 'VIP'}
                            </button>
                            <button
                              type="button"
                              className="dp-btn dp-btn-danger dp-btn-sm"
                              onClick={() => void handleDeleteResource(r.id)}
                            >
                              Xoá
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB: POSTS */}
        {tab === 'posts' && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div className="dp-card">
              <h2 className="dp-h2">Đăng bài viết mới</h2>
              <form className="dp-form" onSubmit={handleCreatePost}>
                <div className="dp-grid-2">
                  <div className="dp-field">
                    <label>Tiêu đề bài viết</label>
                    <input
                      className="dp-input"
                      required
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Ảnh đại diện (URL)</label>
                    <input
                      className="dp-input"
                      type="url"
                      required
                      placeholder="https://..."
                      value={postImage}
                      onChange={(e) => setPostImage(e.target.value)}
                    />
                  </div>
                </div>
                <div className="dp-field">
                  <label>Mô tả ngắn</label>
                  <input
                    className="dp-input"
                    required
                    value={postExcerpt}
                    onChange={(e) => setPostExcerpt(e.target.value)}
                  />
                </div>
                <div className="dp-grid-3">
                  <div className="dp-field">
                    <label>Nhãn Dynamic Island</label>
                    <select
                      className="dp-select"
                      value={postBadge}
                      onChange={(e) =>
                        setPostBadge(e.target.value as 'Free' | 'Premium' | 'Product' | 'None')
                      }
                    >
                      <option value="Free">Free</option>
                      <option value="Premium">Premium (VIP)</option>
                      <option value="Product">Product</option>
                      <option value="None">Không nhãn</option>
                    </select>
                  </div>
                  <div className="dp-field">
                    <label>Thẻ chủ đề (cách nhau dấu phẩy)</label>
                    <input
                      className="dp-input"
                      value={postTags}
                      onChange={(e) => setPostTags(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Gắn tài nguyên tải xuống</label>
                    <select
                      className="dp-select"
                      value={postResourceId}
                      onChange={(e) => setPostResourceId(e.target.value)}
                    >
                      <option value="">-- Không gắn tài nguyên --</option>
                      {resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          [{r.access_level}] {r.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="dp-grid-2">
                  <div className="dp-field">
                    <label>Tiêu đề hộp tải (tuỳ chọn)</label>
                    <input
                      className="dp-input"
                      value={postBoxTitle}
                      onChange={(e) => setPostBoxTitle(e.target.value)}
                    />
                  </div>
                  <div className="dp-field">
                    <label>Phụ đề hộp tải (tuỳ chọn)</label>
                    <input
                      className="dp-input"
                      value={postBoxSub}
                      onChange={(e) => setPostBoxSub(e.target.value)}
                    />
                  </div>
                </div>
                <div className="dp-field">
                  <label>Nội dung chi tiết</label>
                  <textarea
                    className="dp-textarea"
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                  />
                </div>
                <div>
                  <button type="submit" className="dp-btn">
                    Xuất bản bài viết
                  </button>
                </div>
              </form>
            </div>

            <div className="dp-card">
              <h2 className="dp-h2">Danh sách bài viết ({posts.length})</h2>
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead>
                    <tr>
                      <th>Tiêu đề</th>
                      <th>Nhãn</th>
                      <th>Loại mẫu</th>
                      <th>Ngày đăng</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {posts.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Link
                            to={p.legacy_path || `/post/${p.slug}`}
                            style={{ fontWeight: 600, color: 'var(--brand)' }}
                          >
                            {p.title}
                          </Link>
                        </td>
                        <td>
                          <span
                            className={
                              p.access_badge === 'Premium'
                                ? 'dp-badge dp-badge-vip'
                                : 'dp-badge dp-badge-free'
                            }
                          >
                            {p.access_badge}
                          </span>
                        </td>
                        <td>{p.content_type}</td>
                        <td>{formatDateTime(p.published_at)}</td>
                        <td>
                          <button
                            type="button"
                            className="dp-btn dp-btn-danger dp-btn-sm"
                            onClick={() => void handleDeletePost(p.id)}
                          >
                            Xoá
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB: TRANSACTIONS */}
        {tab === 'transactions' && (
          <div className="dp-card">
            <h2 className="dp-h2">Quản lý giao dịch thanh toán ({transactions.length})</h2>
            <div className="dp-alert">
              <i className="fas fa-shield-halved" /> Để chống gian lận, trạng thái <strong>Success</strong>{' '}
              và cấp quyền VIP tự động chỉ được thực hiện khi cổng thanh toán gửi webhook hợp lệ có chữ
              ký số tới <code>/api/payments/webhook</code>. Quản trị viên chỉ có thể đánh dấu đơn{' '}
              <code>Pending</code> thành <code>Failed</code> hoặc <code>Expired</code>.
            </div>
            <div className="dp-table-wrap">
              <table className="dp-table">
                <thead>
                  <tr>
                    <th>Mã đơn</th>
                    <th>Khách hàng</th>
                    <th>Gói</th>
                    <th>Số tiền</th>
                    <th>Trạng thái</th>
                    <th>Thời gian</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td>
                        <code>{tx.order_code}</code>
                      </td>
                      <td>
                        <div>{tx.user_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{tx.user_email}</div>
                      </td>
                      <td>{tx.plan_name}</td>
                      <td style={{ fontWeight: 600 }}>{formatVnd(tx.amount_vnd)}</td>
                      <td>
                        <span className={badgeClass(tx.status)}>{tx.status}</span>
                      </td>
                      <td>{formatDateTime(tx.created_at)}</td>
                      <td>
                        {tx.status === 'Pending' ? (
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="dp-btn dp-btn-danger dp-btn-sm"
                              onClick={() => void handleUpdateTransaction(tx.id, 'Failed')}
                            >
                              Failed
                            </button>
                            <button
                              type="button"
                              className="dp-btn dp-btn-outline dp-btn-sm"
                              onClick={() => void handleUpdateTransaction(tx.id, 'Expired')}
                            >
                              Expired
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--muted)', fontSize: 12 }}>Đã chốt</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB: AUDIT LOGS */}
        {tab === 'audit' && (
          <div className="dp-card">
            <h2 className="dp-h2">Nhật ký bảo mật & hệ thống ({logs.length})</h2>
            <div className="dp-table-wrap">
              <table className="dp-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Người thực hiện</th>
                    <th>Hành động</th>
                    <th>Đối tượng</th>
                    <th>IP</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(l.created_at)}</td>
                      <td>{l.actor_email || 'Hệ thống / Khách'}</td>
                      <td>
                        <code>{l.action}</code>
                      </td>
                      <td>
                        {l.target_type ? `${l.target_type}:${l.target_id || ''}` : '—'}
                      </td>
                      <td>{l.ip_address || '—'}</td>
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
