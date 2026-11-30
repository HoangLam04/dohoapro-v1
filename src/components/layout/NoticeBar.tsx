import { useState } from 'react';
import { Link } from 'react-router-dom';

interface NoticeBarProps {
  onDismiss?: () => void;
}

export function NoticeBar({ onDismiss }: NoticeBarProps) {
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('dp-notice-x') === '1';
    } catch {
      return false;
    }
  });

  if (hidden) return null;

  const handleClose = () => {
    setHidden(true);
    document.documentElement.classList.add('no-notice');
    try {
      sessionStorage.setItem('dp-notice-x', '1');
    } catch {
      // ignore
    }
    onDismiss?.();
  };

  return (
    <div className="site-notice" id="site-notice" role="region" aria-label="Thông báo">
      <div className="notice-inner">
        <div className="notice-section section" id="notification">
          <div className="widget HTML" id="HTML12">
            <i className="nt-icon" aria-hidden="true">
              <svg
                aria-hidden="true"
                className="nt-svg nt-sparkle"
                focusable="false"
                viewBox="0 0 24 24"
              >
                <path
                  className="big"
                  d="M11 2.5c.7 5 2.6 7 7.5 7.7-4.9.7-6.8 2.7-7.5 7.7-.7-5-2.6-7-7.5-7.7 4.9-.7 6.8-2.7 7.5-7.7z"
                />
                <path
                  className="small"
                  d="M19 14c.35 2.1 1.1 2.9 3.2 3.2-2.1.3-2.85 1.1-3.2 3.2-.35-2.1-1.1-2.9-3.2-3.2 2.1-.3 2.85-1.1 3.2-3.2z"
                />
              </svg>
            </i>
            DoHoa Pro cập nhật kho tài nguyên mới mỗi ngày. Tải miễn phí hoặc{' '}
            <Link to="/vip">nâng cấp Premium</Link> để mở khoá toàn bộ.
          </div>
        </div>
        <button
          aria-label="Đóng thông báo"
          className="notice-close"
          id="notice-close"
          type="button"
          onClick={handleClose}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16">
            <line x1="2" x2="14" y1="2" y2="14" />
            <line x1="14" x2="2" y1="2" y2="14" />
          </svg>
        </button>
      </div>
    </div>
  );
}
