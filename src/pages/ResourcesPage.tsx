import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, triggerProtectedDownload } from '../lib/api';
import type { ResourceCategory, ResourceItem } from '../lib/types';

export function ResourcesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState<ResourceCategory[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const selectedCategory = searchParams.get('category') || '';
  const selectedAccess = searchParams.get('access') || '';
  const [q, setQ] = useState(searchParams.get('q') || '');

  useEffect(() => {
    document.title = 'Kho Tài Nguyên Đồ Hoạ — DoHoa Pro';
  }, []);

  useEffect(() => {
    apiFetch<{ categories: ResourceCategory[] }>('/api/categories')
      .then((d) => setCategories(d.categories || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedAccess) params.set('access', selectedAccess);
    if (q.trim()) params.set('q', q.trim());

    apiFetch<{ resources: ResourceItem[] }>(`/api/resources?${params.toString()}`)
      .then((d) => {
        if (!cancelled) setResources(d.resources || []);
      })
      .catch(() => {
        if (!cancelled) setResources([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCategory, selectedAccess, q]);

  const updateFilter = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val) next.delete(key);
    else next.set(key, val);
    setSearchParams(next);
  };

  const handleDownload = async (resItem: ResourceItem) => {
    if (resItem.accessLevel === 'VIP' && !user) {
      toast('Tài nguyên VIP yêu cầu đăng nhập tài khoản VIP.', {
        type: 'warn',
        duration: 6000,
        actions: [{ label: 'Đăng nhập', primary: true, onClick: () => navigate('/login') }],
      });
      return;
    }

    if (resItem.accessLevel === 'VIP' && !resItem.canDownload) {
      toast('Tài khoản FREE không có quyền tải tài nguyên VIP. Vui lòng nâng cấp VIP.', {
        type: 'warn',
        duration: 6000,
        actions: [{ label: 'Xem gói VIP', primary: true, onClick: () => navigate('/vip') }],
      });
      return;
    }

    if (!resItem.hasDriveFile && resItem.accessLevel === 'FREE' && resItem.thumbnailUrl) {
      window.open(resItem.thumbnailUrl, '_blank', 'noopener,noreferrer');
      toast('Đang mở ảnh độ phân giải cao.', { type: 'info' });
      return;
    }

    setDownloadingId(resItem.id);
    try {
      const result = await triggerProtectedDownload(resItem.id);
      if (result.ok) {
        toast(`Đang tải "${resItem.title}"...`, { type: 'success' });
      } else if (result.status === 401) {
        toast(result.error || 'Vui lòng đăng nhập.', {
          type: 'warn',
          actions: [{ label: 'Đăng nhập', primary: true, onClick: () => navigate('/login') }],
        });
      } else if (result.status === 403) {
        toast(result.error || 'Yêu cầu gói VIP để tải tài nguyên này.', {
          type: 'warn',
          actions: [{ label: 'Nâng cấp VIP', primary: true, onClick: () => navigate('/vip') }],
        });
      } else {
        toast(result.error || 'Không thể tải tệp lúc này.', { type: 'error', duration: 6000 });
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="Danh mục kho đồ họa">
      <div className="dp-page">
        <div className="dp-page-head">
          <h1>Danh mục kho đồ hoạ DoHoa Pro</h1>
          <p>
            Toàn bộ tài nguyên được phân loại rõ ràng FREE / VIP và tải trực tiếp qua máy chủ Google Drive bảo mật.
          </p>
        </div>

        <div className="dp-card">
          <div className="dp-filter-bar">
            <input
              type="text"
              className="dp-input"
              style={{ maxWidth: 320 }}
              placeholder="Tìm tên tài nguyên, định dạng..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />

            <button
              type="button"
              className={`dp-tab ${!selectedAccess ? 'is-active' : ''}`}
              onClick={() => updateFilter('access', '')}
            >
              Tất cả
            </button>
            <button
              type="button"
              className={`dp-tab ${selectedAccess === 'FREE' ? 'is-active' : ''}`}
              onClick={() => updateFilter('access', 'FREE')}
            >
              FREE
            </button>
            <button
              type="button"
              className={`dp-tab ${selectedAccess === 'VIP' ? 'is-active' : ''}`}
              onClick={() => updateFilter('access', 'VIP')}
            >
              VIP / Premium
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <button
              type="button"
              className={`tag-more`}
              style={!selectedCategory ? { background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)' } : undefined}
              onClick={() => updateFilter('category', '')}
            >
              Tất cả danh mục
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className="tag-more"
                style={
                  selectedCategory === cat.slug
                    ? { background: 'var(--brand)', color: '#fff', borderColor: 'var(--brand)' }
                    : undefined
                }
                onClick={() => updateFilter('category', cat.slug)}
              >
                {cat.name} ({cat.resource_count})
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--muted)' }}>
            <span className="spin" /> Đang tải kho tài nguyên...
          </div>
        ) : resources.length === 0 ? (
          <div className="dp-card" style={{ textAlign: 'center', padding: 42, color: 'var(--muted)' }}>
            Không tìm thấy tài nguyên nào phù hợp với bộ lọc hiện tại.
          </div>
        ) : (
          <div className="dp-res-grid">
            {resources.map((item) => {
              const isVip = item.accessLevel === 'VIP';
              return (
                <div className="dp-res-card" key={item.id}>
                  <div className="dp-res-thumb">
                    {item.thumbnailUrl && (
                      <img src={item.thumbnailUrl} alt={item.title} loading="lazy" />
                    )}
                    <span
                      className={`dp-badge ${isVip ? 'dp-badge-vip' : 'dp-badge-free'}`}
                      style={{ position: 'absolute', top: 10, right: 10, backdropFilter: 'blur(6px)' }}
                    >
                      {isVip ? 'VIP' : 'FREE'}
                    </span>
                  </div>
                  <div className="dp-res-body">
                    <div className="dp-res-meta">
                      <span>{item.categoryName}</span>
                      <span>·</span>
                      <span>{item.fileFormat}</span>
                      <span>·</span>
                      <span>{item.fileSize}</span>
                    </div>
                    <h3 className="dp-res-title">
                      {item.postPath ? (
                        <Link to={item.postPath}>{item.title}</Link>
                      ) : (
                        item.title
                      )}
                    </h3>
                    <p className="dp-res-desc">{item.description}</p>
                    <div className="dp-res-foot">
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                        <i className="fal fa-arrow-down-to-line" style={{ marginRight: 4 }} />
                        {item.downloadCount} lượt tải
                      </span>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {item.postPath && (
                          <Link to={item.postPath} className="dp-btn dp-btn-outline dp-btn-sm">
                            Chi tiết
                          </Link>
                        )}
                        <button
                          type="button"
                          className={`dp-btn dp-btn-sm ${isVip && !item.canDownload ? 'dp-btn-soft' : ''}`}
                          disabled={downloadingId === item.id}
                          onClick={() => handleDownload(item)}
                        >
                          {downloadingId === item.id
                            ? 'Đang tải...'
                            : isVip && !item.canDownload
                            ? 'Mở khóa VIP'
                            : 'Tải xuống'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
