'use client';

import { useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import styles from './preview-mobile-actions.module.css';

/** Keep the preview's mobile opening focused on its main quote action. */
export function PreviewMobileActions() {
  const home = usePathname() === '/';
  const [quoteVisible, setQuoteVisible] = useState(true);

  useLayoutEffect(() => {
    if (!home) return;
    const quote = document.querySelector<HTMLElement>('[data-hero-quote]');
    if (!quote) return;

    const update = () => {
      const bounds = quote.getBoundingClientRect();
      setQuoteVisible(bounds.bottom > 100 && bounds.top < innerHeight);
    };
    update();

    const observer = new IntersectionObserver(update, {
      rootMargin: '-100px 0px 0px 0px',
    });
    observer.observe(quote);
    window.addEventListener('pageshow', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('pageshow', update);
    };
  }, [home]);

  return (
    <span
      hidden
      className={styles.controller}
      data-preview-mobile-actions
      data-home={home}
      data-hero-quote-visible={home && quoteVisible}
    />
  );
}
