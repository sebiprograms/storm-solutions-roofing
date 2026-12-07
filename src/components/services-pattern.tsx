'use client';

import { useLayoutEffect, useRef } from 'react';

export function ServicesPattern({ className }: { className: string }) {
  const pattern = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const element = pattern.current;
    const section = element?.parentElement;
    if (!element || !section) return;
    const images = Array.from(section.querySelectorAll('article img'));
    if (!images.length) return;

    const update = () => {
      const bottom = Math.max(...images.map((image) => image.getBoundingClientRect().bottom));
      element.style.height = `${Math.max(0, bottom - section.getBoundingClientRect().top)}px`;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(section);
    images.forEach((image) => observer.observe(image));
    return () => observer.disconnect();
  }, []);

  return <span ref={pattern} className={className} aria-hidden="true" />;
}
