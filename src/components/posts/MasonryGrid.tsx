import { useCallback, useEffect, useRef } from 'react';
import type { BlogPostSummary } from '../../lib/types';
import { PostCard } from './PostCard';

interface MasonryGridProps {
  posts: BlogPostSummary[];
}

export function MasonryGrid({ posts }: MasonryGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);

  const layoutMasonry = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const style = getComputedStyle(grid);
    const rowHeight = parseFloat(style.gridAutoRows) || 6;
    const gap = window.innerWidth <= 768 ? 10 : 16;
    const items = grid.querySelectorAll<HTMLElement>('.post-item');
    items.forEach((item) => {
      const h = item.getBoundingClientRect().height;
      if (h > 0) {
        item.style.gridRowEnd = `span ${Math.ceil((h + gap) / rowHeight)}`;
      }
    });
  }, []);

  useEffect(() => {
    layoutMasonry();
    const grid = gridRef.current;
    if (!grid) return;

    const ro = new ResizeObserver(() => {
      layoutMasonry();
    });
    ro.observe(grid);
    grid.querySelectorAll<HTMLElement>('.post-item').forEach((el) => ro.observe(el));

    window.addEventListener('resize', layoutMasonry, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', layoutMasonry);
    };
  }, [posts, layoutMasonry]);

  return (
    <div className="posts-grid" id="posts-grid" ref={gridRef}>
      {posts.map((post, idx) => (
        <PostCard
          key={post.id}
          post={post}
          isFirst={idx < 4}
          delayMs={Math.min(idx, 12) * 55}
          onImageLoad={layoutMasonry}
        />
      ))}
    </div>
  );
}
