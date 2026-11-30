import { useEffect, useState } from 'react';

interface FloatButtonsProps {
  leftOpen: boolean;
  sideOpen: boolean;
  onToggleLeft: () => void;
  onToggleSide: () => void;
}

export function FloatButtons({
  leftOpen,
  sideOpen,
  onToggleLeft,
  onToggleSide,
}: FloatButtonsProps) {
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 360);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="float-btns">
      <button
        aria-label="Lên đầu trang"
        className={`float-btn ${showTop ? 'is-show' : ''}`}
        id="back-top"
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <i className="far fa-chevron-up" />
      </button>
      <button
        aria-label="Mở tiện ích"
        className={`float-btn ${leftOpen ? 'is-on' : ''}`}
        id="left-toggle"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleLeft();
        }}
      >
        <i className="fal fa-th-large" />
      </button>
      <button
        aria-label="Mở chủ đề"
        className={`float-btn ${sideOpen ? 'is-on' : ''}`}
        id="side-toggle"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSide();
        }}
      >
        <i className="fal fa-tag" />
      </button>
      <div className="float-extra section" id="float-extra">
        <div className="widget HTML" id="HTML9">
          <a
            aria-label="Chat Zalo"
            className="float-btn float-zalo"
            href="https://zalo.me/0865777671"
            rel="noopener noreferrer"
            target="_blank"
          >
            Zalo
          </a>
        </div>
      </div>
    </div>
  );
}
