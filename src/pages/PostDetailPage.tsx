import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { CommentsSection } from '../components/posts/CommentsSection';
import { ProductPostView } from '../components/posts/ProductPostView';
import { RelatedPosts } from '../components/posts/RelatedPosts';
import { SoftwarePostView } from '../components/posts/SoftwarePostView';
import { StandardPostView } from '../components/posts/StandardPostView';
import { apiFetch, formatPostDate } from '../lib/api';
import type { BlogPostSummary, CommentItem, ResourceItem } from '../lib/types';

export function PostDetailPage() {
  const { slug } = useParams<{ slug?: string }>();
  const location = useLocation();

  const [post, setPost] = useState<BlogPostSummary | null>(null);
  const [resource, setResource] = useState<ResourceItem | null>(null);
  const [related, setRelated] = useState<BlogPostSummary[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    const qs = slug
      ? `slug=${encodeURIComponent(slug)}`
      : `path=${encodeURIComponent(location.pathname)}`;

    apiFetch<{
      post: BlogPostSummary;
      resource: ResourceItem | null;
      related: BlogPostSummary[];
      comments: CommentItem[];
    }>(`/api/posts/resolve?${qs}`)
      .then((d) => {
        if (cancelled) return;
        setPost(d.post);
        setResource(d.resource || null);
        setRelated(d.related || []);
        setComments(d.comments || []);
        document.title = `${d.post.title} — DoHoa Pro`;
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    window.scrollTo({ top: 0 });
    return () => {
      cancelled = true;
    };
  }, [slug, location.pathname]);

  if (loading) {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Đang tải...">
        <div className="item-page">
          <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--muted)' }}>
            <span className="spin" /> Đang tải bài viết...
          </div>
        </div>
      </AppLayout>
    );
  }

  if (notFound || !post) {
    return (
      <AppLayout showSidebars={false} breadcrumbCurrent="Không tìm thấy">
        <section className="nf">
          <h2 className="nf-title">Không tìm thấy bài viết này.</h2>
          <Link className="nf-link" to="/">
            Quay về trang chủ ›
          </Link>
        </section>
      </AppLayout>
    );
  }

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent={post.title}>
      <div className="item-page">
        <h1 className="item-title">{post.title}</h1>
        <p className="item-meta">
          Đăng ngày <time dateTime={post.publishedAt}>{formatPostDate(post.publishedAt)}</time>
        </p>

        <div className="item-body">
          {post.contentType === 'product' ? (
            <ProductPostView post={post} />
          ) : post.contentType === 'software' ? (
            <SoftwarePostView post={post} />
          ) : (
            <StandardPostView post={post} resource={resource} />
          )}
        </div>

        {post.tags && post.tags.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <strong>Từ khóa: </strong>
            {post.tags.map((tag) => (
              <Link
                key={tag}
                className="tag-chip"
                to={`/search/label/${encodeURIComponent(tag)}`}
                rel="tag"
              >
                {tag}
              </Link>
            ))}
          </div>
        )}

        <RelatedPosts posts={related} />
        <CommentsSection postId={post.id} initialComments={comments} />
      </div>
    </AppLayout>
  );
}
