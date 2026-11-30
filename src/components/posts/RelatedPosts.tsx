import { Link } from 'react-router-dom';
import type { BlogPostSummary } from '../../lib/types';

interface RelatedPostsProps {
  posts: BlogPostSummary[];
}

export function RelatedPosts({ posts }: RelatedPostsProps) {
  if (!posts.length) return null;

  return (
    <section className="related-posts" id="related-posts">
      <h3 className="rel-heading">Chủ đề tương tự</h3>
      <div className="rel-grid">
        {posts.map((p) => {
          const url = p.legacyPath || `/post/${p.slug}`;
          return (
            <Link key={p.id} className="rel-card" to={url} title={p.title}>
              <span className="rel-thumb">
                {p.featuredImage ? (
                  <img loading="lazy" alt={p.title} src={p.featuredImage} />
                ) : (
                  <span className="rel-noimg">{p.title}</span>
                )}
              </span>
              <span className="rel-title">{p.title}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
