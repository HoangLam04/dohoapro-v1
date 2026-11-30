import React, { useEffect, useState } from 'react';
import { FloatButtons } from './FloatButtons';
import { Footer } from './Footer';
import { Header } from './Header';
import { LeftBar } from './LeftBar';
import { RightSidebar } from './RightSidebar';
import { ScrollProgress } from './ScrollProgress';

interface AppLayoutProps {
  children: React.ReactNode;
  showSidebars?: boolean;
  breadcrumbCurrent?: string;
}

export function AppLayout({
  children,
  showSidebars = false,
  breadcrumbCurrent,
}: AppLayoutProps) {
  const [leftOpen, setLeftOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('no-side', !showSidebars);
    return () => {
      document.body.classList.remove('no-side');
    };
  }, [showSidebars]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (leftOpen && !t.closest('.left-bar') && !t.closest('#left-toggle')) {
        setLeftOpen(false);
      }
      if (sideOpen && !t.closest('.sidebar') && !t.closest('#side-toggle')) {
        setSideOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLeftOpen(false);
        setSideOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [leftOpen, sideOpen]);

  return (
    <>
      <a className="skip-link" href="#main-content">
        Bỏ qua đến nội dung chính
      </a>
      <ScrollProgress />
      <Header />
      <div className="content-wrapper">
        <div className="page-layout">
          {showSidebars && <LeftBar isOpen={leftOpen} />}
          <main className="main-content" id="main-content" tabIndex={-1}>
            <div className="section" id="main">
              <div className="widget Blog" id="Blog1">
                {children}
              </div>
            </div>
          </main>
          {showSidebars && (
            <RightSidebar isOpen={sideOpen} onClose={() => setSideOpen(false)} />
          )}
        </div>
      </div>
      <Footer breadcrumbCurrent={breadcrumbCurrent} />
      <FloatButtons
        leftOpen={leftOpen}
        sideOpen={sideOpen}
        onToggleLeft={() => {
          setSideOpen(false);
          setLeftOpen((o) => !o);
        }}
        onToggleSide={() => {
          setLeftOpen(false);
          setSideOpen((o) => !o);
        }}
      />
    </>
  );
}
