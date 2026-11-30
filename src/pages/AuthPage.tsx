import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiFetch } from '../lib/api';
import type { SafeUser } from '../lib/types';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { user, setAuthUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [token, setToken] = useState(() => searchParams.get('token') || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const titles: Record<AuthMode, string> = {
      login: 'Đăng nhập — DoHoa Pro',
      register: 'Đăng ký tài khoản — DoHoa Pro',
      forgot: 'Quên mật khẩu — DoHoa Pro',
      reset: 'Đặt lại mật khẩu — DoHoa Pro',
    };
    document.title = titles[mode];
    setError(null);
    setInfoMsg(null);
  }, [mode]);

  useEffect(() => {
    if (user && (mode === 'login' || mode === 'register')) {
      navigate('/p/account.html', { replace: true });
    }
  }, [user, mode, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await apiFetch<{ user: SafeUser; csrfToken: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthUser(res.user, res.csrfToken);
        toast(`Xin chào ${res.user.displayName}!`, { type: 'success', id: 'auth' });
        const next = searchParams.get('next') || '/';
        navigate(next.startsWith('/') ? next : '/', { replace: true });
      } else if (mode === 'register') {
        if (password !== confirmPassword) {
          setError('Mật khẩu xác nhận không khớp.');
          return;
        }
        const res = await apiFetch<{ user: SafeUser; csrfToken: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ email, password, displayName }),
        });
        setAuthUser(res.user, res.csrfToken);
        toast('Đăng ký tài khoản thành công!', { type: 'success', id: 'auth' });
        navigate('/p/account.html', { replace: true });
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; resetToken?: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          }
        );
        setInfoMsg(res.message);
        if (res.resetToken) {
          setToken(res.resetToken);
          toast('Mã đặt lại mật khẩu đã được tạo.', { type: 'info' });
        }
      } else if (mode === 'reset') {
        if (password !== confirmPassword) {
          setError('Mật khẩu xác nhận không khớp.');
          return;
        }
        const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, newPassword: password }),
        });
        toast(res.message || 'Đặt lại mật khẩu thành công!', { type: 'success' });
        navigate('/login', { replace: true });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đã xảy ra lỗi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const headings: Record<AuthMode, { title: string; sub: string; crumb: string }> = {
    login: {
      title: 'Đăng nhập DoHoa Pro',
      sub: 'Truy cập tài khoản, trạng thái VIP và tải xuống tài nguyên đồ hoạ.',
      crumb: 'Đăng nhập',
    },
    register: {
      title: 'Tạo tài khoản mới',
      sub: 'Đăng ký miễn phí để tải tài nguyên, bình luận và nâng cấp VIP khi cần.',
      crumb: 'Đăng ký',
    },
    forgot: {
      title: 'Quên mật khẩu',
      sub: 'Nhập email đã đăng ký để yêu cầu đặt lại mật khẩu an toàn.',
      crumb: 'Quên mật khẩu',
    },
    reset: {
      title: 'Đặt lại mật khẩu',
      sub: 'Nhập mã xác thực và mật khẩu mới cho tài khoản của bạn.',
      crumb: 'Đặt lại mật khẩu',
    },
  };

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent={headings[mode].crumb}>
      <div className="dp-page dp-auth-wrap">
        <div className="dp-card">
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <img
              src="https://tongxuantrung.github.io/Blogger/SVG/logodoahoapro.svg"
              alt="DoHoa Pro"
              width={40}
              height={40}
              style={{ margin: '0 auto 12px' }}
            />
            <h1 style={{ fontSize: 22, fontWeight: 600, marginBottom: 6 }}>
              {headings[mode].title}
            </h1>
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>{headings[mode].sub}</p>
          </div>

          {error && <div className="dp-alert dp-alert-error">{error}</div>}
          {infoMsg && <div className="dp-alert dp-alert-success">{infoMsg}</div>}

          <form className="dp-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <div className="dp-field">
                <label htmlFor="auth-name">Tên hiển thị</label>
                <input
                  id="auth-name"
                  className="dp-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="Nguyễn Văn A"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            )}

            {mode !== 'reset' && (
              <div className="dp-field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  className="dp-input"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="ban@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}

            {mode === 'reset' && (
              <div className="dp-field">
                <label htmlFor="auth-token">Mã đặt lại mật khẩu (Token)</label>
                <input
                  id="auth-token"
                  className="dp-input"
                  type="text"
                  required
                  placeholder="Dán mã token đặt lại mật khẩu"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="dp-field">
                <label htmlFor="auth-pass">
                  {mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'}
                </label>
                <input
                  id="auth-pass"
                  className="dp-input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Tối thiểu 8 ký tự (có chữ hoa, chữ thường, số)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}

            {(mode === 'register' || mode === 'reset') && (
              <div className="dp-field">
                <label htmlFor="auth-pass2">Xác nhận mật khẩu</label>
                <input
                  id="auth-pass2"
                  className="dp-input"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            )}

            <button type="submit" className="dp-btn" style={{ width: '100%' }} disabled={submitting}>
              {submitting
                ? 'Đang xử lý...'
                : mode === 'login'
                ? 'Đăng nhập'
                : mode === 'register'
                ? 'Đăng ký tài khoản'
                : mode === 'forgot'
                ? 'Gửi yêu cầu đặt lại mật khẩu'
                : 'Cập nhật mật khẩu mới'}
            </button>
          </form>

          <div
            style={{
              marginTop: 18,
              paddingTop: 14,
              borderTop: '1px solid var(--line)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              textAlign: 'center',
              fontSize: 13,
              color: 'var(--muted)',
            }}
          >
            {mode === 'login' && (
              <>
                <Link to="/forgot-password" style={{ color: 'var(--brand)' }}>
                  Quên mật khẩu?
                </Link>
                <span>
                  Chưa có tài khoản?{' '}
                  <Link to="/register" style={{ color: 'var(--brand)', fontWeight: 600 }}>
                    Đăng ký ngay
                  </Link>
                </span>
              </>
            )}
            {mode === 'register' && (
              <span>
                Đã có tài khoản?{' '}
                <Link to="/login" style={{ color: 'var(--brand)', fontWeight: 600 }}>
                  Đăng nhập
                </Link>
              </span>
            )}
            {mode === 'forgot' && (
              <>
                <Link to={`/reset-password${token ? `?token=${encodeURIComponent(token)}` : ''}`} style={{ color: 'var(--brand)' }}>
                  Đã có mã đặt lại mật khẩu? Nhập mã ngay
                </Link>
                <Link to="/login" style={{ color: 'var(--muted)' }}>
                  Quay lại đăng nhập
                </Link>
              </>
            )}
            {mode === 'reset' && (
              <Link to="/login" style={{ color: 'var(--brand)' }}>
                Quay lại đăng nhập
              </Link>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
