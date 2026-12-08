'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './quote-page-entrance.module.css';

export function QuotePageEntrance({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const section = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const element = section.current;
    if (!element) return;
    const targets = Array.from(element.querySelectorAll<HTMLElement>('[data-quote-reveal]'));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduced.matches) {
      targets.forEach((target) => {
        target.dataset.quoteEntered = 'true';
      });
      return;
    }
    if (
      typeof IntersectionObserver === 'undefined' ||
      typeof element.getAnimations !== 'function' ||
      typeof element.animate !== 'function'
    )
      return;

    const inset = Math.max(
      24,
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0,
    );
    const active = new Map<HTMLElement, { animation: Animation; finish: () => void }>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          observer.unobserve(target);
          active.get(target)?.animation.play();
        }
      },
      { rootMargin: `0px 0px -${inset}px 0px` },
    );

    const finish = (target: HTMLElement) => {
      const motion = active.get(target);
      active.delete(target);
      observer.unobserve(target);
      target.dataset.quoteEntered = 'true';
      if (motion) {
        motion.animation.removeEventListener('finish', motion.finish);
        motion.animation.cancel();
      }
    };

    for (const target of targets) {
      // CSS starts at the first styled paint. Hydration never hides or restarts
      // content that is already visible, even when the client bundle arrives late.
      const belowViewport = target.getBoundingClientRect().top >= window.innerHeight - inset;
      let animation = target.getAnimations()[0];
      if (!animation && belowViewport && !target.dataset.quoteEntered) {
        // A slow client can hydrate after the initial CSS entrance has finished.
        // Only unseen content gets a deferred entrance in that case.
        animation = target.animate(
          [
            { opacity: 0, transform: 'translateY(18px)' },
            { opacity: 1, transform: 'translateY(0)' },
          ],
          {
            duration: 620,
            delay: parseFloat(getComputedStyle(target).getPropertyValue('--quote-delay')) || 0,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards',
          },
        );
      }
      if (!animation) {
        target.dataset.quoteEntered = 'true';
        continue;
      }
      animation.id = 'quote-page-entrance';
      const onFinish = () => finish(target);
      active.set(target, { animation, finish: onFinish });
      animation.addEventListener('finish', onFinish);
      if (target.contains(document.activeElement)) {
        finish(target);
      } else if (belowViewport) {
        // On phones the form is further down the page. Prepare it out of view
        // and play the same entrance once it comes into view.
        animation.pause();
        animation.currentTime = 0;
        observer.observe(target);
      }
    }

    const onFocus = (event: FocusEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-quote-reveal]')
          : null;
      if (target && element.contains(target)) finish(target);
    };
    const revealAll = () => {
      observer.disconnect();
      targets.forEach(finish);
    };
    const onPreference = () => {
      if (reduced.matches) revealAll();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) revealAll();
    };
    element.addEventListener('focusin', onFocus);
    reduced.addEventListener('change', onPreference);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      observer.disconnect();
      element.removeEventListener('focusin', onFocus);
      reduced.removeEventListener('change', onPreference);
      window.removeEventListener('pageshow', onPageShow);
      active.forEach(({ animation, finish: onFinish }) => {
        animation.removeEventListener('finish', onFinish);
        // Let native CSS finish if React replays the effect in development.
        if (animation.playState === 'paused') animation.play();
      });
      active.clear();
    };
  }, []);

  return (
    <section
      ref={section}
      className={`${className} ${styles.entry}`}
      aria-labelledby="quote-page-heading"
      data-quote-entry
    >
      {children}
    </section>
  );
}
