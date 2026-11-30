import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { triggerProtectedDownload } from '../../lib/api';
import type { BlogPostSummary, ResourceItem } from '../../lib/types';

interface StandardContent {
  fullImage?: string;
  bodyText?: string;
  showBox?: boolean;
  boxTitle?: string;
  boxSubtitle?: string;
  buttonLabel?: string;
  directImageFallback?: boolean;
}

interface StandardPostViewProps {
  post: BlogPostSummary;
  resource: ResourceItem | null;
}

export function StandardPostView({ post, resource }: StandardPostViewProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [downloading, setDownloading] = useState(false);

  const data = (post.content || {}) as StandardContent;
  const fullImage = data.fullImage || post.featuredImage;
  const isVipResource = resource?.accessLevel === 'VIP' || post.accessBadge === 'Premium';
  const hasVipPermission =
    user && (user.effectiveRole === 'ADMIN' || user.effectiveRole === 'VIP' || user.vipActive);

  const spawnRipple = (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const span = document.createElement('span');
    span.className = 'ripple';
    span.style.width = `${size}px`;
    span.style.height = `${size}px`;
    span.style.left = `${e.clientX - rect.left - size / 2}px`;
    span.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(span);
    setTimeout(() => span.remove(), 650);
  };

  const handleDownload = async (e: React.MouseEvent<HTMLButtonElement>) => {
    spawnRipple(e);

    if (!resource) {
      if (data.directImageFallback && fullImage) {
        window.open(fullImage, '_blank', 'noopener,noreferrer');
      } else {
        toast('Tài nguyên chưa được gắn tệp tải xuống.', { type: 'warn' });
      }
      return;
    }

    if (resource.accessLevel === 'VIP' && !user) {
      toast('Tài nguyên VIP yêu cầu đăng nhập tài khoản VIP.', {
        type: 'warn',
        duration: 6000,
        actions: [{ label: 'Đăng nhập', primary: true, onClick: () => navigate('/login') }],
      });
      return;
    }

    if (resource.accessLevel === 'VIP' && !hasVipPermission) {
      toast('Tài khoản FREE không thể tải tài nguyên VIP. Vui lòng nâng cấp gói VIP.', {
        type: 'warn',
        duration: 6000,
        actions: [{ label: 'Xem gói VIP', primary: true, onClick: () => navigate('/vip') }],
      });
      return;
    }

    if (!resource.hasDriveFile && resource.accessLevel === 'FREE' && fullImage) {
      window.open(fullImage, '_blank', 'noopener,noreferrer');
      toast('Đang mở ảnh gốc độ phân giải cao.', { type: 'info' });
      return;
    }

    setDownloading(true);
    try {
      const res = await triggerProtectedDownload(resource.id);
      if (res.ok) {
        toast('Đã xác thực quyền tải — đang tải tệp từ Google Drive!', { type: 'success' });
      } else if (res.status === 401) {
        toast(res.error || 'Vui lòng đăng nhập để tải tài nguyên này.', {
          type: 'warn',
          duration: 6000,
          actions: [{ label: 'Đăng nhập', primary: true, onClick: () => navigate('/login') }],
        });
      } else if (res.status === 403) {
        toast(res.error || 'Tài khoản FREE không có quyền tải tài nguyên VIP.', {
          type: 'warn',
          duration: 6000,
          actions: [{ label: 'Nâng cấp VIP', primary: true, onClick: () => navigate('/vip') }],
        });
      } else {
        toast(res.error || 'Không thể tải tệp lúc này.', { type: 'error', duration: 6000 });
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      {fullImage && (
        <div className="separator" style={{ clear: 'both', textAlign: 'center', padding: '1em 0' }}>
          <img alt={post.title} src={fullImage} />
        </div>
      )}

      {data.bodyText && (
        <div style={{ margin: '14px 0', whiteSpace: 'pre-line' }}>{data.bodyText}</div>
      )}

      <div className="download-box">
        <p style={{ marginBottom: 8, fontSize: 15 }}>
          <b>{data.boxTitle || (isVipResource ? 'Tải tài nguyên VIP (Google Drive)' : 'Tải tài nguyên miễn phí')}</b>
        </p>
        <p style={{ marginBottom: 14, color: 'var(--muted)', fontSize: 13 }}>
          {data.boxSubtitle ||
            (resource
              ? `Định dạng: ${resource.fileFormat} · Dung lượng: ${resource.fileSize} · ${resource.downloadCount} lượt tải`
              : post.excerpt)}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            className="btn-download"
            disabled={downloading}
            onClick={handleDownload}
          >
            {downloading
              ? 'Đang xác thực & tải...'
              : data.buttonLabel || (isVipResource ? 'Tải Xuống VIP (Google Drive)' : 'Link Tải Google Drive')}
            <i className="fas fa-cloud-download-alt" />
          </button>

          {isVipResource && !hasVipPermission && (
            <Link to="/vip" className="dp-btn dp-btn-soft">
              Nâng cấp VIP để tải ngay
            </Link>
          )}
        </div>

        {isVipResource && (
          <p style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>
            <i className="fas fa-shield-halved" style={{ marginRight: 5, color: 'var(--brand)' }} />
            Liên kết Google Drive VIP được bảo vệ hoàn toàn tại máy chủ và chỉ cấp cho tài khoản VIP hợp lệ.
          </p>
        )}
      </div>
    </>
  );
}
