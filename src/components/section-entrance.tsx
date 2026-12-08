'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/** One gentle entrance per element; server-rendered content is visible without JS. */
export function SectionEntrance({
  children,
  className,
  id,
  labelledBy,
}: {
  children: ReactNode;
  className: string;
  id: string;
  labelledBy: string;
}) {
  const section = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = section.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (
      !element ||
      reduced.matches ||
      typeof element.animate !== 'function' ||
      typeof IntersectionObserver === 'undefined'
    )
      return;

    // Native fragment positioning can settle after hydration. Keep the target
    // section readable throughout that navigation rather than staging it again.
    try {
      const destination = document.getElementById(
        decodeURIComponent(window.location.hash.slice(1)),
      );
      if (destination && element.contains(destination)) return;
    } catch {
      // An invalid fragment does not change the normal scroll entrance.
    }

    const animations = new Map<HTMLElement, Animation>();
    for (const target of element.querySelectorAll<HTMLElement>('[data-section-reveal]')) {
      // Never hide content that was already visible at hydration/restoration.
      if (
        target.getBoundingClientRect().top < window.innerHeight ||
        target.contains(document.activeElement)
      )
        continue;
      const delay = Number(target.dataset.sectionReveal) || 0;
      const animation = target.animate(
        [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        {
          id: 'section-entrance',
          duration: 620,
          delay: Math.max(0, Math.min(180, delay)),
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'both',
        },
      );
      animation.pause();
      animation.currentTime = 0;
      animations.set(target, animation);
      animation.onfinish = () => {
        animations.delete(target);
        animation.cancel();
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          observer.unobserve(target);
          const animation = animations.get(target);
          if (!animation) continue;
          if (reduced.matches || target.contains(document.activeElement)) {
            animation.cancel();
            animations.delete(target);
          } else animation.play();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    for (const target of animations.keys()) observer.observe(target);

    const revealFocused = (event: FocusEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-section-reveal]')
          : null;
      if (!target) return;
      observer.unobserve(target);
      animations.get(target)?.cancel();
      animations.delete(target);
    };
    const onPreference = () => {
      if (!reduced.matches) return;
      observer.disconnect();
      for (const animation of animations.values()) animation.cancel();
      animations.clear();
    };
    element.addEventListener('focusin', revealFocused);
    reduced.addEventListener('change', onPreference);
    return () => {
      observer.disconnect();
      element.removeEventListener('focusin', revealFocused);
      reduced.removeEventListener('change', onPreference);
      for (const animation of animations.values()) animation.cancel();
      animations.clear();
    };
  }, []);

  return (
    <section
      ref={section}
      id={id}
      className={className}
      aria-labelledby={labelledBy}
      data-section-entry
    >
      {children}
    </section>
  );
}
