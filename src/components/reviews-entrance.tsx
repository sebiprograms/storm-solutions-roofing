'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

const delays: Record<string, number> = {
  mark: 0,
  heading: 60,
  rating: 120,
  featured: 0,
  feed: 80,
};

export function ReviewsEntrance({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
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

    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-review-reveal]'));
    const animations = new Map<HTMLElement, Animation>();
    const seen = new Set<HTMLElement>();
    for (const target of targets) {
      const bounds = target.getBoundingClientRect();
      if (bounds.top < window.innerHeight || target.contains(document.activeElement)) {
        seen.add(target);
        continue;
      }
      const animation = target.animate(
        [
          { opacity: 0, transform: 'translateY(20px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        {
          id: 'review-entrance',
          duration: 620,
          delay: delays[target.dataset.reviewReveal || ''] || 0,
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
          if (seen.has(target) || reduced.matches) continue;
          seen.add(target);
          const animation = animations.get(target);
          if (!animation) continue;
          if (target.contains(document.activeElement)) {
            animation.cancel();
            animations.delete(target);
          } else animation.play();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    targets.forEach((target) => {
      if (!seen.has(target)) observer.observe(target);
    });

    const revealFocused = (event: FocusEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-review-reveal]')
          : null;
      if (!target) return;
      seen.add(target);
      observer.unobserve(target);
      animations.get(target)?.cancel();
      animations.delete(target);
    };
    const onPreference = () => {
      if (!reduced.matches) return;
      observer.disconnect();
      animations.forEach((animation) => animation.cancel());
      animations.clear();
    };
    element.addEventListener('focusin', revealFocused);
    reduced.addEventListener('change', onPreference);
    return () => {
      observer.disconnect();
      element.removeEventListener('focusin', revealFocused);
      reduced.removeEventListener('change', onPreference);
      animations.forEach((animation) => animation.cancel());
      animations.clear();
    };
  }, []);

  return (
    <section
      ref={section}
      id="approach"
      className={className}
      aria-labelledby="clients-heading"
      data-review-entry
    >
      {children}
    </section>
  );
}
