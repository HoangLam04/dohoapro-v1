import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFavorites } from '../../context/FavoritesContext';
import type { BlogPostSummary } from '../../lib/types';

interface PostCardProps {
  post: BlogPostSummary;
  isFirst?: boolean;
  delayMs?: number;
  onImageLoad?: () => void;
}

export function PostCard({ post, isFirst = false, delayMs = 0, onImageLoad }: PostCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const [loaded, setLoaded] = useState(false);
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (post.thumbWidth && post.thumbHeight && post.thumbHeight > 0) {
      return post.thumbWidth / post.thumbHeight < 0.85;
    }
    return false;
  });
  const [popping, setPopping] = useState(false);

  const postUrl = post.legacyPath || `/post/${post.slug}`;
  const isProduct = post.accessBadge === 'Product';
  const favOn = isFavorite(postUrl);

  const dotClass =
    post.accessBadge === 'Product'
      ? 'dot dot-product'
      : post.accessBadge === 'Premium'
      ? 'dot dot-premium'
      : 'dot dot-free';

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setIsPortrait(img.naturalWidth / img.naturalHeight < 0.85);
    }
    setLoaded(true);
    onImageLoad?.();
  };

  const handleFavClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite({
      url: postUrl,
      title: post.title,
      img: post.featuredImage,
    });
    setPopping(true);
    setTimeout(() => setPopping(false), 380);
  };

  return (
    <article
      className={`post-item ${isFirst ? 'is-first' : 'reveal is-visible'}`}
      style={!isFirst ? { ['--d' as string]: `${delayMs}ms` } : undefined}
    >
      {post.featuredImage ? (
        <Link
          className={`thumb-wrap ${loaded ? 'is-loaded' : ''} ${isPortrait ? 'is-portrait' : ''}`}
          to={postUrl}
          title={post.title}
        >
          <img
            alt={post.title}
            className="post-thumb"
            decoding="async"
            loading={isFirst ? 'eager' : 'lazy'}
            src={post.featuredImage}
            onLoad={handleLoad}
            onError={() => {
              setLoaded(true);
              onImageLoad?.();
            }}
          />
        </Link>
      ) : (
        <Link className="noimg" to={postUrl}>
          {post.title}
        </Link>
      )}

      <h2 className="sr-only">{post.title}</h2>
      <span className={dotClass} title={post.accessBadge} />

      {isProduct ? (
        <svg aria-hidden="true" className="cart-ico" viewBox="0 0 24 24">
          <rect height="13" rx="3" width="15" x="4.5" y="8" />
          <path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8" />
        </svg>
      ) : (
        <button
          type="button"
          className={`fav-btn ${favOn ? 'on' : ''} ${popping ? 'pop' : ''}`}
          aria-label={favOn ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}
          onClick={handleFavClick}
        >
          <svg viewBox="0 0 24 24">
            <path d="M12 20.5c-.3 0-.6-.1-.8-.3C6.6 16.3 3 13.2 3 9.2 3 6.4 5.2 4.3 7.8 4.3c1.6 0 3.2.8 4.2 2.2 1-1.4 2.6-2.2 4.2-2.2 2.6 0 4.8 2.1 4.8 4.9 0 4-3.6 7.1-8.2 10.9-.2.2-.5.3-.8.3z" />
          </svg>
        </button>
      )}
    </article>
  );
}
