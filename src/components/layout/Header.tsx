import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch, normalizeVietnamese } from '../../lib/api';
import type { SearchIndexItem } from '../../lib/types';
import { NoticeBar } from './NoticeBar';

const SEARCH_PHRASES = [
  'Tìm kiếm 2027...',
  'Tìm kiếm ảnh nền...',
  'Tìm kiếm Tết 2027...',
  'Tìm kiếm Vector...',
  'Tìm kiếm Trung thu...',
  'Tìm kiếm hoa sen...',
];

const LANGS: [string, string][] = [
  ['vi', 'Tiếng Việt'],
  ['en', 'English'],
  ['zh-CN', '中文 (简体)'],
  ['zh-TW', '中文 (繁體)'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['fr', 'Français'],
  ['de', 'Deutsch'],
  ['es', 'Español'],
  ['pt', 'Português'],
  ['ru', 'Русский'],
  ['th', 'ไทย'],
  ['id', 'Bahasa Indonesia'],
];

function getCurrentGoogleLang(): string {
  const m = /(?:^|; )googtrans=\/[^/]*\/([^;]+)/.exec(document.cookie);
  return m ? m[1] : 'vi';
}

function highlightMatch(title: string, tokens: string[]): React.ReactNode {
  if (!tokens.length) return title;
  const escaped = tokens
    .filter(Boolean)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return title;
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = title.split(regex);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <mark key={idx}>{part}</mark> : <React.Fragment key={idx}>{part}</React.Fragment>
  );
}

export function Header() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const headerRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [isScrolled, setIsScrolled] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState<string>(getCurrentGoogleLang);

  const [query, setQuery] = useState('');
  const [placeholder, setPlaceholder] = useState('Tìm kiếm trên DoHoa Pro');
  const [searchIndex, setSearchIndex] = useState<SearchIndexItem[] | null>(null);
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [overlayQuery, setOverlayQuery] = useState('');

  const syncHeaderHeight = useCallback(() => {
    if (headerRef.current) {
      document.documentElement.style.setProperty('--hh', `${headerRef.current.offsetHeight}px`);
    }
  }, []);

  useEffect(() => {
    syncHeaderHeight();
    window.addEventListener('resize', syncHeaderHeight, { passive: true });
    return () => window.removeEventListener('resize', syncHeaderHeight);
  }, [syncHeaderHeight]);

  // Close menus on route change
  useEffect(() => {
    setNavOpen(false);
    setMegaOpen(false);
    setSearchOpen(false);
    setOverlayOpen(false);
    setAuthOpen(false);
    setLangOpen(false);
    document.documentElement.classList.remove('no-scroll');
  }, [location.pathname, location.search]);

  // Apple sticky header hide on scroll down / show on scroll up
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      setIsScrolled(y > 8);
      if (searchOpen || navOpen || overlayOpen) {
        setIsHidden(false);
        lastY = y;
        return;
      }
      if (y > 120 && y > lastY + 6) {
        setIsHidden(true);
      } else if (y < lastY - 4 || y <= 60) {
        setIsHidden(false);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [searchOpen, navOpen, overlayOpen]);

  // Typewriter placeholder when search layer is open
  useEffect(() => {
    if (!searchOpen || query) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let pi = 0;
    let ci = 0;
    let dir = 1;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      let delay = 70;
      const phrase = SEARCH_PHRASES[pi];
      ci += dir;
      setPlaceholder(phrase.slice(0, ci) || 'Tìm kiếm trên DoHoa Pro');
      if (dir === 1 && ci >= phrase.length) {
        dir = -1;
        delay = 1800;
      } else if (dir === -1 && ci <= 0) {
        dir = 1;
        pi = (pi + 1) % SEARCH_PHRASES.length;
        delay = 350;
      } else if (dir === -1) {
        delay = 28;
      }
      timer = setTimeout(tick, delay);
    };

    timer = setTimeout(tick, 300);
    return () => clearTimeout(timer);
  }, [searchOpen, query]);

  const ensureSearchIndex = useCallback(async () => {
    if (searchIndex !== null || loadingIndex) return;
    setLoadingIndex(true);
    try {
      const data = await apiFetch<{ posts: SearchIndexItem[] }>('/api/posts/search-index');
      setSearchIndex(data.posts || []);
    } catch {
      setSearchIndex([]);
    } finally {
      setLoadingIndex(false);
    }
  }, [searchIndex, loadingIndex]);

  const openSearch = useCallback(() => {
    setNavOpen(false);
    setAuthOpen(false);
    setLangOpen(false);
    setSearchOpen(true);
    void ensureSearchIndex();
    setTimeout(() => inputRef.current?.focus(), 80);
  }, [ensureSearchIndex]);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  const closeOverlay = useCallback(() => {
    setOverlayOpen(false);
    document.documentElement.classList.remove('no-scroll');
  }, []);

  // Keyboard shortcuts: '/' opens search, 'Escape' closes overlays/dropdowns
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (overlayOpen) closeOverlay();
        else if (searchOpen) closeSearch();
        setAuthOpen(false);
        setLangOpen(false);
        setNavOpen(false);
      } else if (
        e.key === '/' &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement?.tagName || '').toUpperCase())
      ) {
        e.preventDefault();
        openSearch();
      }
    };
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#auth-wrap')) setAuthOpen(false);
      if (!target.closest('#lang-wrap')) setLangOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    };
  }, [overlayOpen, searchOpen, closeOverlay, closeSearch, openSearch]);

  const searchTokens = useMemo(
    () => normalizeVietnamese(query.trim()).split(/\s+/).filter(Boolean),
    [query]
  );

  const instantResults = useMemo(() => {
    if (!searchIndex || !searchTokens.length) return [];
    return searchIndex.filter((p) => {
      const hay = normalizeVietnamese(`${p.title} ${p.tags.join(' ')}`);
      return searchTokens.every((t) => hay.includes(t));
    });
  }, [searchIndex, searchTokens]);

  const overlayResults = useMemo(() => {
    if (!searchIndex) return [];
    const tokens = normalizeVietnamese(overlayQuery.trim()).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    return searchIndex.filter((p) => {
      const hay = normalizeVietnamese(`${p.title} ${p.tags.join(' ')}`);
      return tokens.every((t) => hay.includes(t));
    });
  }, [searchIndex, overlayQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setOverlayQuery(trimmed);
    setOverlayOpen(true);
    setSearchOpen(false);
    setIsHidden(false);
    document.documentElement.classList.add('no-scroll');
    void ensureSearchIndex();
  };

  // Google Translate selector
  const loadGoogleTranslate = useCallback(() => {
    if ((window as unknown as { __dhpGtLoaded?: boolean }).__dhpGtLoaded) return;
    (window as unknown as { __dhpGtLoaded?: boolean }).__dhpGtLoaded = true;
    (window as unknown as { apngTranslateInit?: () => void }).apngTranslateInit = () => {
      const g = (window as unknown as { google?: { translate?: { TranslateElement?: new (cfg: unknown, id: string) => void } } }).google;
      if (g?.translate?.TranslateElement) {
        new g.translate.TranslateElement(
          {
            pageLanguage: 'vi',
            includedLanguages: LANGS.map((l) => l[0]).join(','),
            autoDisplay: false,
          },
          'google_translate_element'
        );
      }
    };
    const s = document.createElement('script');
    s.src = 'https://translate.google.com/translate_a/element.js?cb=apngTranslateInit';
    s.async = true;
    document.body.appendChild(s);
  }, []);

  const handleSelectLang = (code: string) => {
    setLangOpen(false);
    setCurrentLang(code);
    const host = window.location.hostname;
    if (code === 'vi') {
      const past = '; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      document.cookie = `googtrans=${past}`;
      document.cookie = `googtrans=${past}; domain=${host}`;
      window.location.reload();
      return;
    }
    loadGoogleTranslate();
    let tries = 0;
    const wait = () => {
      const combo = document.querySelector<HTMLSelectElement>('select.goog-te-combo');
      if (combo) {
        combo.value = code;
        combo.dispatchEvent(new Event('change'));
      } else if (++tries < 25) {
        setTimeout(wait, 200);
      } else {
        document.cookie = `googtrans=/vi/${code}; path=/`;
        document.cookie = `googtrans=/vi/${code}; path=/; domain=${host}`;
        window.location.reload();
      }
    };
    wait();
  };

  const handleLogout = async () => {
    setAuthOpen(false);
    await logout();
    toast('Đã đăng xuất tài khoản', { type: 'info', id: 'auth' });
    navigate('/');
  };

  const headerClasses = [
    'header-wrap',
    isScrolled ? 'is-scrolled' : '',
    isHidden ? 'is-hidden' : '',
    searchOpen ? 'search-open' : '',
    navOpen ? 'nav-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      <header className={headerClasses} id="site-header" ref={headerRef}>
        <NoticeBar onDismiss={() => setTimeout(syncHeaderHeight, 40)} />
        <div className="header-inner">
          <Link aria-label="Trang chủ" className="logo" to="/">
            <img
              alt="DoHoa Pro"
              className="logo-mark"
              decoding="async"
              height={28}
              width={28}
              src="https://tongxuantrung.github.io/Blogger/SVG/logodoahoapro.svg"
            />
          </Link>

          <div className="main-nav section" id="menu-main">
            <div className="widget LinkList" id="LinkList1">
              <Link to="/p/huong-dan-tai-xuong.html">Hướng dẫn</Link>
            </div>
            <div className="widget HTML" id="HTML1">
              <div className={`has-sub mega ${megaOpen ? 'open' : ''}`}>
                <Link
                  to="/search/label/Tr%E1%BB%A3%20L%C3%BD%20AI"
                  onClick={(e) => {
                    if (window.innerWidth <= 1180) {
                      e.preventDefault();
                      setMegaOpen((o) => !o);
                    }
                  }}
                >
                  Trợ lý AI <i className="fas fa-chevron-down chevron" />
                </Link>
                <div className="sub-menu">
                  <div className="mega-inner">
                    <div className="mega-col">
                      <h5>Khám phá</h5>
                      <Link to="/resources">Tất cả tài nguyên đồ hoạ</Link>
                      <Link to="/vip">Gói thành viên VIP</Link>
                      <Link to="/search/label/Product">Phần mềm &amp; bản quyền</Link>
                    </div>
                    <div className="mega-col">
                      <h5>Công cụ &amp; Chủ đề</h5>
                      <Link to="/search/label/PNG">Kho ảnh PNG tách nền</Link>
                      <Link to="/search/label/Vector">Kho file Vector chuẩn in</Link>
                      <Link to="/search/label/Backdrop">Backdrop sự kiện</Link>
                    </div>
                    <div className="mega-col">
                      <h5>Tìm hiểu thêm</h5>
                      <Link className="sub" to="/p/huong-dan-tai-xuong.html">
                        Hướng dẫn sử dụng
                      </Link>
                      <Link className="sub" to="/p/support.html">
                        Câu hỏi thường gặp
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="widget LinkList" id="LinkList2">
              <Link to="/search/label/T%E1%BA%BFt%202027">Tết 2027</Link>
              <Link to="/search/label/PNG">Ảnh PNG</Link>
              <Link to="/search/label/Vector">Vector</Link>
              <Link to="/search/label/Ng%C3%A0y%20Ph%E1%BB%A5%20N%E1%BB%AF">Sự kiện ngày lễ</Link>
              <Link to="/search/label/Backdrop">Hình nền</Link>
              <Link to="/vip">Gói VIP</Link>
              <Link to="/p/danh-muc-kho-do-hoa-tren-dohoa-pro.html">Danh mục</Link>
            </div>
          </div>

          <button
            aria-label="Tìm kiếm"
            className="icon-btn search-btn"
            id="search-open"
            type="button"
            onClick={() => (searchOpen ? closeSearch() : openSearch())}
          >
            <i className="fal fa-search" />
          </button>

          <div
            className={`lang-wrap notranslate ${langOpen ? 'open' : ''}`}
            id="lang-wrap"
            translate="no"
            onMouseEnter={loadGoogleTranslate}
          >
            <button
              aria-label="Ngôn ngữ"
              className="icon-btn"
              id="lang-btn"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                loadGoogleTranslate();
                setLangOpen((o) => !o);
              }}
            >
              <i className="fal fa-globe" />
            </button>
            <div className="lang-menu" id="lang-menu">
              {LANGS.map(([code, label]) => (
                <a
                  key={code}
                  href={`#lang-${code}`}
                  className={currentLang === code ? 'is-current' : ''}
                  onClick={(e) => {
                    e.preventDefault();
                    handleSelectLang(code);
                  }}
                >
                  {label}
                </a>
              ))}
            </div>
            <div id="google_translate_element" />
          </div>

          <button
            aria-expanded={navOpen}
            aria-label="Mở menu"
            className="icon-btn nav-toggle"
            id="nav-toggle"
            type="button"
            onClick={() => setNavOpen((o) => !o)}
          >
            <i className="fal fa-bars" />
          </button>

          <button
            aria-label="Chuyển giao diện sáng/tối"
            className="theme-toggle"
            id="theme-toggle"
            type="button"
            onClick={toggleTheme}
          >
            <span className="knob" />
            <span className="theme-label" id="theme-label">
              {theme === 'dark' ? 'Tối' : 'Sáng'}
            </span>
          </button>

          <div className={`auth-wrap notranslate ${authOpen ? 'open' : ''}`} id="auth-wrap" translate="no">
            <button
              className="auth-btn"
              id="auth-btn"
              type="button"
              title={user ? user.email : 'Đăng nhập DoHoa Pro'}
              onClick={(e) => {
                e.stopPropagation();
                if (user) {
                  setAuthOpen((o) => !o);
                } else {
                  navigate('/login');
                }
              }}
            >
              {user ? user.displayName || user.email : 'Sign in'}
            </button>

            {user && (
              <div className="auth-menu" id="auth-menu">
                {user.avatarUrl && /^https?:\/\//i.test(user.avatarUrl) ? (
                  <img
                    alt={user.displayName}
                    className="auth-avatar has"
                    id="auth-avatar"
                    referrerPolicy="no-referrer"
                    src={user.avatarUrl}
                  />
                ) : (
                  <div className="auth-avatar-fallback">
                    {(user.displayName || user.email).charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="auth-name" id="auth-name">
                  {user.displayName}
                </div>
                <div className="auth-mail" id="auth-mail">
                  {user.email}
                </div>
                <div style={{ marginBottom: 12 }}>
                  <span
                    className={`dp-badge ${
                      user.effectiveRole === 'ADMIN'
                        ? 'dp-badge-admin'
                        : user.vipActive
                        ? 'dp-badge-vip'
                        : 'dp-badge-free'
                    }`}
                  >
                    {user.effectiveRole === 'ADMIN'
                      ? 'ADMIN'
                      : user.vipActive
                      ? 'VIP ACTIVE'
                      : 'FREE'}
                  </span>
                </div>
                <Link className="auth-link" to="/p/account.html" onClick={() => setAuthOpen(false)}>
                  Tài khoản của tôi
                </Link>
                {user.effectiveRole === 'ADMIN' && (
                  <Link className="auth-link-alt" to="/admin" onClick={() => setAuthOpen(false)}>
                    Quản trị hệ thống
                  </Link>
                )}
                {!user.vipActive && user.effectiveRole !== 'ADMIN' && (
                  <Link className="auth-link-alt" to="/vip" onClick={() => setAuthOpen(false)}>
                    Nâng cấp VIP
                  </Link>
                )}
                <button
                  className="auth-out"
                  id="auth-out"
                  type="button"
                  onClick={handleLogout}
                >
                  Đăng xuất
                </button>
              </div>
            )}
          </div>
        </div>

        {/* LỚP TÌM KIẾM XỔ RA */}
        <div className="search-layer" id="search-layer">
          <div className="sl-inner">
            <form
              action="/search"
              autoComplete="off"
              className="search-form"
              id="search-form"
              method="get"
              role="search"
              onSubmit={handleSearchSubmit}
            >
              <i className="far fa-search search-ico" />
              <input
                ref={inputRef}
                aria-label="Tìm kiếm"
                autoComplete="off"
                className="search-input"
                enterKeyHint="search"
                id="q"
                name="q"
                placeholder={placeholder}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                aria-label="Xoá"
                className={`search-clear ${query ? 'is-show' : ''}`}
                id="q-clear"
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
              >
                <i className="fal fa-times" />
              </button>
            </form>

            <div className={`sl-quick section ${query.trim() ? 'is-hide' : ''}`} id="sl-quick">
              <div className="widget LinkList" id="LinkList3">
                <h6>Liên Kết Nhanh</h6>
                <Link to="/search/label/Free">
                  <i className="far fa-arrow-right" /> Tài nguyên Free
                </Link>
                <Link to="/search/label/Premium">
                  <i className="far fa-arrow-right" /> Tài nguyên Premium (VIP)
                </Link>
                <Link to="/search/label/PNG">
                  <i className="far fa-arrow-right" /> Ảnh PNG
                </Link>
                <Link to="/search/label/Vector">
                  <i className="far fa-arrow-right" /> Vector
                </Link>
                <Link to="/search/label/Backdrop">
                  <i className="far fa-arrow-right" /> Hình nền &amp; Backdrop
                </Link>
              </div>
            </div>

            <div className={`search-panel ${query.trim() ? 'is-open' : ''}`} id="search-panel">
              {loadingIndex ? (
                <div className="sp-msg">
                  <span className="spin" />
                  Đang tìm kiếm...
                </div>
              ) : instantResults.length === 0 && query.trim() ? (
                <div className="sp-msg">Không tìm thấy kết quả phù hợp cho “{query.trim()}”.</div>
              ) : (
                <>
                  <div className="sp-count">
                    Tìm thấy <strong>{instantResults.length}</strong> bài viết
                  </div>
                  {instantResults.slice(0, 6).map((item) => (
                    <Link
                      key={item.id}
                      to={item.url}
                      className="sp-item"
                      onClick={() => setSearchOpen(false)}
                    >
                      <span className="sp-thumb">
                        {item.image ? (
                          <img src={item.image} alt={item.title} loading="lazy" />
                        ) : (
                          <i className="far fa-image" />
                        )}
                      </span>
                      <span className="sp-title">{highlightMatch(item.title, searchTokens)}</span>
                    </Link>
                  ))}
                  {instantResults.length > 0 && (
                    <button
                      type="button"
                      className="sp-all"
                      onClick={handleSearchSubmit}
                    >
                      Xem tất cả {instantResults.length} kết quả{' '}
                      <i className="fas fa-arrow-right" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <div
        className={`search-backdrop ${searchOpen ? 'is-open' : ''}`}
        id="search-backdrop"
        onClick={closeSearch}
      />

      {/* KẾT QUẢ TÌM KIẾM OVERLAY */}
      <div className={`search-overlay ${overlayOpen ? 'is-open' : ''}`} id="search-overlay">
        <div className="so-inner">
          <div className="so-head">
            <div className="so-title" id="so-title">
              {overlayResults.length > 0 ? (
                <>
                  <strong>{overlayResults.length}</strong> kết quả cho “{overlayQuery}”
                </>
              ) : (
                <>Không có kết quả cho “{overlayQuery}”</>
              )}
            </div>
            <button
              className="so-close"
              id="so-close"
              type="button"
              onClick={closeOverlay}
            >
              <i className="fal fa-times" /> Đóng
            </button>
          </div>
          {overlayResults.length > 0 ? (
            <div
              className="posts-grid result-grid"
              id="result-grid"
              style={{ gridAutoRows: 'auto', rowGap: 16 }}
            >
              {overlayResults.map((p, idx) => (
                <article
                  key={p.id}
                  className="post-item"
                  style={{ ['--d' as string]: `${Math.min(idx, 18) * 45}ms` }}
                >
                  {p.image ? (
                    <Link
                      className="thumb-wrap is-loaded"
                      to={p.url}
                      title={p.title}
                      onClick={closeOverlay}
                    >
                      <img className="post-thumb" loading="lazy" alt={p.title} src={p.image} />
                    </Link>
                  ) : (
                    <Link className="noimg" to={p.url} onClick={closeOverlay}>
                      {p.title}
                    </Link>
                  )}
                  <span
                    className={`dot ${
                      p.badge === 'Product'
                        ? 'dot-product'
                        : p.badge === 'Premium'
                        ? 'dot-premium'
                        : 'dot-free'
                    }`}
                    title={p.badge}
                  />
                </article>
              ))}
            </div>
          ) : (
            <div className="so-empty">
              <i className="fas fa-face-frown" />
              Không có bài nào chứa từ khoá này.
              <br />
              Thử gõ ít chữ hơn hoặc bỏ dấu.
            </div>
          )}
        </div>
      </div>
    </>
  );
}
