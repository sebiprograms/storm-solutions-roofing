'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function HeaderSurface({ children }: { children: ReactNode }) {
  const header = useRef<HTMLElement>(null);

  useEffect(() => {
    function updateSurface() {
      const element = header.current;
      const scrolled = String(window.scrollY > 16);
      if (element && element.dataset.scrolled !== scrolled) element.dataset.scrolled = scrolled;
    }

    updateSurface();
    window.addEventListener('scroll', updateSurface, { passive: true });
    window.addEventListener('pageshow', updateSurface);
    return () => {
      window.removeEventListener('scroll', updateSurface);
      window.removeEventListener('pageshow', updateSurface);
    };
  }, []);

  return (
    <header ref={header} className="site-header" data-scrolled="false">
      {children}
    </header>
  );
}
