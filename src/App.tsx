import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { FavoritesPage } from './pages/FavoritesPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PostDetailPage } from './pages/PostDetailPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { StaticPage } from './pages/StaticPage';
import { VipPage } from './pages/VipPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <FavoritesProvider>
            <BrowserRouter>
              <ScrollToTop />
              <Routes>
                {/* Home, Search & Label Archive */}
                <Route path="/" element={<HomePage />} />
                <Route path="/search" element={<HomePage />} />
                <Route path="/search/label/:label" element={<HomePage />} />

                {/* Blog Post Detail (Blogger legacy URLs + clean slug) */}
                <Route path="/:year/:month/:slugHtml" element={<PostDetailPage />} />
                <Route path="/post/:slug" element={<PostDetailPage />} />

                {/* Authentication */}
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/register" element={<AuthPage mode="register" />} />
                <Route path="/forgot-password" element={<AuthPage mode="forgot" />} />
                <Route path="/reset-password" element={<AuthPage mode="reset" />} />

                {/* Account, VIP, Resources, Admin */}
                <Route path="/p/account.html" element={<AccountPage />} />
                <Route path="/p/tai-khoan.html" element={<AccountPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/vip" element={<VipPage />} />
                <Route path="/resources" element={<ResourcesPage />} />
                <Route path="/p/danh-muc-kho-do-hoa-tren-dohoa-pro.html" element={<ResourcesPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="/p/yeu-thich.html" element={<FavoritesPage />} />

                {/* Sample Footer / Support Static Pages */}
                <Route
                  path="/p/huong-dan-tai-xuong.html"
                  element={<StaticPage type="download-guide" />}
                />
                <Route
                  path="/p/huong-dan-kich-hoat.html"
                  element={<StaticPage type="activation-guide" />}
                />
                <Route path="/p/support.html" element={<StaticPage type="support" />} />
                <Route path="/p/bao-loi.html" element={<StaticPage type="report-bug" />} />
                <Route
                  path="/p/salespolicies.html"
                  element={<StaticPage type="sales-policies" />}
                />
                <Route path="/p/legal.html" element={<StaticPage type="legal" />} />
                <Route path="/p/sitemap.html" element={<StaticPage type="sitemap" />} />

                {/* 404 Fallback */}
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </BrowserRouter>
          </FavoritesProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
