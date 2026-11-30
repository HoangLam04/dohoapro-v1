import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';

export function NotFoundPage() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'Không tìm thấy trang — DoHoa Pro';
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) {
      navigate(`/search?q=${encodeURIComponent(q.trim())}`);
    }
  };

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="404">
      <section className="nf">
        <h1 className="nf-title">Trang bạn tìm không tồn tại.</h1>
        <form className="nf-search" role="search" onSubmit={handleSubmit}>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <input
            autoComplete="off"
            id="nf-404-q"
            placeholder=" "
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <label className="nf-label" htmlFor="nf-404-q">
            Tìm kiếm trên DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam
          </label>
        </form>
        <Link className="nf-link" to="/">
          Hoặc quay về trang chủ ›
        </Link>
      </section>
    </AppLayout>
  );
}
