'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

function finishEntrance(section: HTMLElement | null) {
  if (!section) return;
  for (const target of section.querySelectorAll('[data-hero-enter]')) {
    for (const animation of target.getAnimations()) {
      if (animation instanceof CSSAnimation) animation.finish();
    }
  }
}

/** CSS starts the entrance; interaction and restored visits settle it permanently. */
export function HeroEntrance({ className, children }: { className: string; children: ReactNode }) {
  const section = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (window.scrollY > 0 || window.location.hash) finishEntrance(section.current);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted || window.scrollY > 0 || window.location.hash)
        finishEntrance(section.current);
    };
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  return (
    <section
      ref={section}
      className={className}
      aria-labelledby="hero-heading"
      onFocusCapture={() => finishEntrance(section.current)}
      onPointerDownCapture={() => finishEntrance(section.current)}
    >
      {children}
    </section>
  );
}
