'use client';

import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './client-reviews.module.css';

export function ReviewRail({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const count = Children.count(children);

  function advance(direction: number) {
    const element = viewport.current;
    const row = element?.firstElementChild?.getBoundingClientRect().height;
    if (!element || !row) return;
    const last = Math.max(0, count - 2);
    const current = Math.round(element.scrollTop / row);
    const next = (current + direction + last + 1) % (last + 1);
    element.scrollTo({
      top: next * row,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const motion = window.matchMedia(
      '(min-width: 761px) and (prefers-reduced-motion: no-preference)',
    );
    let inView = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      clearInterval(timer);
      const playing =
        count > 2 &&
        motion.matches &&
        inView &&
        !document.hidden &&
        !paused &&
        !hovered &&
        !focused;
      element.parentElement!.dataset.reviewMotion = playing ? 'playing' : 'paused';
      if (!playing) return;
      timer = setInterval(() => {
        const row = element.firstElementChild?.getBoundingClientRect().height;
        if (!row) return;
        const current = Math.round(element.scrollTop / row);
        const next = current >= count - 2 ? 0 : current + 1;
        element.scrollTo({ top: next * row, behavior: 'smooth' });
      }, 8000);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.intersectionRatio >= 0.5;
        update();
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      clearInterval(timer);
      observer.disconnect();
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [count, paused, hovered, focused]);

  return (
    <div
      className={styles.feed}
      data-review-feed
      data-review-motion="paused"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <div className={styles.controls}>
        <button
          className={styles.motion}
          type="button"
          aria-label={paused ? 'Play review scrolling' : 'Pause review scrolling'}
          onClick={() => setPaused(!paused)}
        >
          {paused ? 'Play' : 'Pause'}
        </button>
        <div className={styles.arrows}>
          {[-1, 1].map((direction) => (
            <button
              key={direction}
              type="button"
              aria-label={direction < 0 ? 'Previous reviews' : 'Next reviews'}
              onClick={() => {
                setPaused(true);
                advance(direction);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d={direction < 0 ? 'm6 14 6-6 6 6' : 'm6 10 6 6 6-6'} />
              </svg>
            </button>
          ))}
        </div>
      </div>
      <div
        ref={viewport}
        className={styles.viewport}
        data-review-rail
        role="region"
        aria-label="More customer reviews"
        tabIndex={0}
        onWheel={() => setPaused(true)}
        onTouchStart={() => setPaused(true)}
        onKeyDown={(event) => {
          if (
            ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
          )
            setPaused(true);
        }}
      >
        {children}
      </div>
    </div>
  );
}
