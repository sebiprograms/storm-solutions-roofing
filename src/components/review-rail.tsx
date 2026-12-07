'use client';

import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import styles from './client-reviews.module.css';

export function ReviewRail({ children }: { children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [start, setStart] = useState(0);
  const position = useRef(0);
  const items = Children.toArray(children);
  const count = items.length;
  const ordered = [...items.slice(start), ...items.slice(0, start)];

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
    const desktop = window.matchMedia('(min-width: 761px)');
    let frame = 0;
    const sizeRows = () => {
      frame = 0;
      if (!desktop.matches) {
        element.style.removeProperty('height');
        return;
      }
      const row = Math.ceil(
        Math.max(
          0,
          ...Array.from(element.querySelectorAll('figure')).map((item) => {
            const style = getComputedStyle(item);
            return (
              Array.from(item.children).reduce((height, child) => {
                const childStyle = getComputedStyle(child);
                return (
                  height +
                  child.getBoundingClientRect().height +
                  parseFloat(childStyle.marginTop) +
                  parseFloat(childStyle.marginBottom)
                );
              }, 0) +
              parseFloat(style.paddingTop) +
              parseFloat(style.paddingBottom) +
              parseFloat(style.borderTopWidth)
            );
          }),
        ),
      );
      if (!row) return;
      const progress = element.scrollTop / (element.clientHeight / 2 || row);
      element.style.height = `${row * 2}px`;
      element.scrollTop = progress * row;
      position.current = element.scrollTop;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sizeRows);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    for (const item of element.querySelectorAll('figure')) {
      for (const child of item.children) resize.observe(child);
    }
    desktop.addEventListener('change', schedule);
    sizeRows();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      desktop.removeEventListener('change', schedule);
    };
  }, [count]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const motion = window.matchMedia(
      '(min-width: 761px) and (prefers-reduced-motion: no-preference)',
    );
    let inView = false;
    let frame = 0;
    let lastTime = 0;
    const step = (time: number) => {
      const elapsed = lastTime ? Math.min(time - lastTime, 100) : 0;
      lastTime = time;
      position.current += elapsed * 0.012;
      const row = element.firstElementChild?.getBoundingClientRect().height;
      if (row) {
        const passed = Math.floor(position.current / row);
        if (passed > 0) {
          position.current -= passed * row;
          flushSync(() => setStart((current) => (current + passed) % count));
        }
        element.scrollTop = position.current;
      }
      frame = requestAnimationFrame(step);
    };
    const update = () => {
      cancelAnimationFrame(frame);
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
      position.current = element.scrollTop;
      lastTime = 0;
      frame = requestAnimationFrame(step);
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        update();
      },
      { threshold: 0 },
    );
    observer.observe(element);
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      cancelAnimationFrame(frame);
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
          onClick={() => setPaused((current) => !current)}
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
        {ordered.map((item, index) => (
          <div
            className={styles.slot}
            data-review-slot
            key={(start + index) % count}
            style={index > 1 ? { top: `${index * 50}%` } : undefined}
          >
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}
