'use client';

import { Children, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import styles from './client-reviews.module.css';

type ReviewLink = { link: HTMLAnchorElement; top: number; bottom: number };

function updateLinks(
  element: HTMLElement,
  position: number,
  row: number,
  links: Map<Element, ReviewLink>,
) {
  Array.from(element.children).forEach((slot, index) => {
    const entry = links.get(slot);
    if (!entry) return;
    const top = index * row - position;
    entry.link.tabIndex =
      top + entry.top >= 0 && top + entry.bottom <= element.clientHeight ? 0 : -1;
  });
}

export function ReviewRail({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const rowHeight = useRef(0);
  const links = useRef(new Map<Element, ReviewLink>());
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touching, setTouching] = useState(false);
  const [start, setStart] = useState(0);
  const items = Children.toArray(children);
  const count = items.length;
  const ordered = [...items.slice(start), ...items.slice(0, start)];

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    const sizeRows = () => {
      frame = 0;
      if (reduced.matches) {
        element.style.removeProperty('height');
        element.style.setProperty('--review-offset', '0px');
        position.current = 0;
        element.querySelectorAll('a').forEach((link) => {
          link.tabIndex = 0;
        });
        return;
      }
      const visible = Number(getComputedStyle(element).getPropertyValue('--reviews-visible')) || 2;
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
      const progress = rowHeight.current ? position.current / rowHeight.current : 0;
      rowHeight.current = row;
      position.current = progress * row;
      element.style.height = `${row * visible}px`;
      element.style.setProperty('--review-offset', `${position.current}px`);
      for (const slot of element.children) {
        const link = slot.querySelector('a');
        if (!link) continue;
        const top = slot.getBoundingClientRect().top;
        const bounds = link.getBoundingClientRect();
        links.current.set(slot, { link, top: bounds.top - top, bottom: bounds.bottom - top });
      }
      updateLinks(element, position.current, row, links.current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sizeRows);
    };
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    for (const item of element.querySelectorAll('figure')) {
      for (const child of item.children) resize.observe(child);
    }
    reduced.addEventListener('change', schedule);
    sizeRows();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      reduced.removeEventListener('change', schedule);
    };
  }, [count]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    let inView = false;
    let frame = 0;
    let lastTime = 0;
    const step = (time: number) => {
      const elapsed = lastTime ? Math.min(time - lastTime, 100) : 0;
      lastTime = time;
      position.current += elapsed * 0.018;
      const row = rowHeight.current;
      if (row) {
        const passed = Math.floor(position.current / row);
        if (passed > 0) {
          position.current -= passed * row;
          flushSync(() => setStart((current) => (current + passed) % count));
        }
        element.style.setProperty('--review-offset', `${position.current}px`);
        updateLinks(element, position.current, row, links.current);
      }
      frame = requestAnimationFrame(step);
    };
    const update = () => {
      cancelAnimationFrame(frame);
      const playing =
        count > 1 &&
        motion.matches &&
        inView &&
        !document.hidden &&
        !paused &&
        !hovered &&
        !focused &&
        !touching;
      element.parentElement!.dataset.reviewMotion = playing ? 'playing' : 'paused';
      if (!playing) return;
      lastTime = 0;
      frame = requestAnimationFrame(step);
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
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
  }, [count, paused, hovered, focused, touching]);

  return (
    <div
      className={styles.feed}
      data-review-reveal="feed"
      data-review-feed
      data-review-motion="paused"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setHovered(true);
      }}
      onPointerLeave={() => {
        setHovered(false);
        setTouching(false);
      }}
      onPointerDown={(event) => {
        if (event.pointerType === 'touch') setTouching(true);
      }}
      onPointerUp={() => setTouching(false)}
      onPointerCancel={() => setTouching(false)}
      onFocusCapture={(event) => setFocused(!!viewport.current?.contains(event.target))}
      onBlurCapture={(event) => setFocused(!!viewport.current?.contains(event.relatedTarget))}
    >
      <noscript>
        <style>
          {
            '[data-review-rail]{display:block!important;overflow:visible!important;mask-image:none!important;-webkit-mask-image:none!important}[data-review-slot]{position:static!important;transform:none!important;height:auto!important}[data-review-feed] button{display:none}'
          }
        </style>
      </noscript>
      <div className={styles.controls}>
        <span className={styles.label}>Customer reviews</span>
        <button
          className={styles.motion}
          type="button"
          aria-label={paused ? 'Play review carousel' : 'Pause review carousel'}
          onClick={() => setPaused((current) => !current)}
        >
          {paused ? 'Play' : 'Pause'}
        </button>
      </div>
      <div
        ref={viewport}
        className={styles.viewport}
        data-review-rail
        role="region"
        aria-roledescription="carousel"
        aria-label="More customer reviews"
      >
        {ordered.map((item, index) => (
          <div
            className={styles.slot}
            data-review-slot
            key={(start + index) % count}
            style={{ '--review-index': index } as CSSProperties}
          >
            {item}
          </div>
        ))}
      </div>
      {footer}
    </div>
  );
}
