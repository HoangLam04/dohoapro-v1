import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { MasonryGrid } from '../components/posts/MasonryGrid';
import { apiFetch } from '../lib/api';
import type { BlogPostSummary } from '../lib/types';

export function HomePage() {
  const { label } = useParams<{ label?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') || '';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [nfQuery, setNfQuery] = useState(q);

  const decodedLabel = label ? decodeURIComponent(label) : '';
  const isHome = !decodedLabel && !q;

  useEffect(() => {
    document.title = decodedLabel
      ? `${decodedLabel} — DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam`
      : q
      ? `Tìm kiếm: ${q} — DoHoa Pro`
      : 'DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam';
  }, [decodedLabel, q]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '14' });
    if (decodedLabel) params.set('label', decodedLabel);
    if (q) params.set('q', q);

    apiFetch<{
      posts: BlogPostSummary[];
      pagination: { page: number; totalPages: number; total: number };
    }>(`/api/posts?${params.toString()}`)
      .then((d) => {
        if (cancelled) return;
        setPosts(d.posts || []);
        setTotalPages(d.pagination?.totalPages || 1);
        setTotal(d.pagination?.total || 0);
      })
      .catch(() => {
        if (!cancelled) setPosts([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [decodedLabel, q, page]);

  const goToPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const breadcrumb = decodedLabel
    ? `Chủ đề: ${decodedLabel}`
    : q
    ? `Tìm kiếm: ${q}`
    : 'Trang chủ';

  return (
    <AppLayout showSidebars={isHome} breadcrumbCurrent={breadcrumb}>
      <h1 className="sr-only">DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam</h1>

      {!isHome && (
        <div className="dp-active-filter">
          <div>
            {decodedLabel ? (
              <>
                Chủ đề: <strong>{decodedLabel}</strong> ({total} bài viết)
              </>
            ) : (
              <>
                Kết quả tìm kiếm cho <strong>“{q}”</strong> ({total} bài viết)
              </>
            )}
          </div>
          <Link to="/" className="dp-btn dp-btn-soft dp-btn-sm">
            Xem tất cả
          </Link>
        </div>
      )}

      {loading ? (
        <div className="posts-grid" style={{ gridAutoRows: 'auto', rowGap: 16 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="post-item">
              <div className="thumb-wrap" />
            </div>
          ))}
        </div>
      ) : posts.length > 0 ? (
        <>
          <MasonryGrid posts={posts} />
          {totalPages > 1 && (
            <div className="blog-pager" id="blog-pager">
              {page > 1 && (
                <button
                  type="button"
                  aria-label="Trang trước"
                  title="Trang trước"
                  onClick={() => goToPage(page - 1)}
                >
                  <i className="fas fa-chevron-left" />
                </button>
              )}
              {page < totalPages && (
                <button
                  type="button"
                  aria-label="Trang tiếp"
                  title="Trang tiếp"
                  onClick={() => goToPage(page + 1)}
                >
                  <i className="fas fa-chevron-right" />
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <section className="nf">
          <h2 className="nf-title">Không tìm thấy kết quả phù hợp.</h2>
          <form
            className="nf-search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (nfQuery.trim()) setSearchParams({ q: nfQuery.trim() });
            }}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              autoComplete="off"
              id="nf-q"
              placeholder=" "
              type="text"
              value={nfQuery}
              onChange={(e) => setNfQuery(e.target.value)}
            />
            <label className="nf-label" htmlFor="nf-q">
              Tìm kiếm trên DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam
            </label>
          </form>
          <Link className="nf-link" to="/">
            Hoặc quay về trang chủ ›
          </Link>
        </section>
      )}
    </AppLayout>
  );
}
