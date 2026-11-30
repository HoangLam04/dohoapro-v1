import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import type { TagCount } from '../../lib/types';

interface RightSidebarProps {
  isOpen: boolean;
  onClose?: () => void;
}

export function RightSidebar({ isOpen, onClose }: RightSidebarProps) {
  const [tags, setTags] = useState<TagCount[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ tags: TagCount[] }>('/api/tags')
      .then((d) => {
        if (!cancelled) setTags(d.tags || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const limit = 10;
  const visibleTags = tags.slice(0, limit);
  const extraTags = tags.slice(limit);

  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : ''}`}>
      <div className="sidebar-section section" id="sidebar">
        <div className="widget Label" id="Label1">
          <h3 className="title">Chủ đề</h3>
          <div className={`tag-cloud ${expanded ? 'is-open' : ''}`} data-limit={limit}>
            {visibleTags.map((tag) => (
              <Link
                key={tag.name}
                className="tag-chip"
                to={`/search/label/${encodeURIComponent(tag.name)}`}
                rel="tag"
                onClick={onClose}
              >
                {tag.name}
                <span className="tag-count">{tag.count}</span>
              </Link>
            ))}

            {extraTags.length > 0 && (
              <>
                <div className="tag-extra">
                  <div className="tag-extra-inner">
                    {extraTags.map((tag, i) => (
                      <Link
                        key={tag.name}
                        className="tag-chip"
                        style={{ ['--i' as string]: Math.min(i, 14) }}
                        to={`/search/label/${encodeURIComponent(tag.name)}`}
                        rel="tag"
                        onClick={onClose}
                      >
                        {tag.name}
                        <span className="tag-count">{tag.count}</span>
                      </Link>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className="tag-more"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((o) => !o)}
                >
                  {expanded ? 'Thu gọn' : `Xem thêm (${extraTags.length})`}{' '}
                  <i className="fas fa-chevron-down tag-more-ico" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
