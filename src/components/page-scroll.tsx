'use client';

import { useEffect } from 'react';
import type Lenis from 'lenis';
import { attachReviewsScrollGuide } from '@/lib/reviews-scroll-guide';

export function PageScroll() {
  useEffect(() => {
    const preference = window.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    );
    let active = true;
    let scroll: Lenis | undefined;
    let guide: ReturnType<typeof attachReviewsScrollGuide> | undefined;
    const updateLock = () => {
      if (!scroll) return;
      const locked = [document.documentElement, document.body].some((element) =>
        ['hidden', 'clip'].includes(element.style.overflowY),
      );
      if (locked) {
        guide?.cancel();
        scroll.stop();
      } else scroll.start();
    };
    const lockObserver = new MutationObserver(updateLock);
    lockObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
    });
    lockObserver.observe(document.body, { attributes: true, attributeFilter: ['style'] });

    async function update() {
      if (!preference.matches) {
        guide?.destroy();
        guide = undefined;
        scroll?.destroy();
        scroll = undefined;
        return;
      }

      const { default: Lenis } = await import('lenis');
      if (!active || !preference.matches || scroll) return;
      scroll = new Lenis({
        autoRaf: true,
        anchors: true,
        stopInertiaOnNavigate: true,
        allowNestedScroll: true,
        lerp: 0.085,
        syncTouch: false,
        prevent: (node) => node.tagName === 'DIALOG' || node.classList.contains('maplibregl-map'),
      });
      guide = attachReviewsScrollGuide(scroll);
      updateLock();
    }

    const refresh = () => {
      // Native scrolling remains available if the optional motion bundle cannot load.
      void update().catch(() => {});
    };
    const reset = () => {
      guide?.cancel();
      scroll?.reset();
    };
    const onNativeScroll = () => {
      // Let focus, browser restoration and other native jumps interrupt wheel momentum.
      if (
        scroll?.isScrolling === 'smooth' &&
        Math.abs(window.scrollY - scroll.animatedScroll) > 2
      ) {
        reset();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
        reset();
      }
    };

    refresh();
    preference.addEventListener('change', refresh);
    window.addEventListener('popstate', reset);
    window.addEventListener('pageshow', reset);
    window.addEventListener('scroll', onNativeScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      lockObserver.disconnect();
      preference.removeEventListener('change', refresh);
      window.removeEventListener('popstate', reset);
      window.removeEventListener('pageshow', reset);
      window.removeEventListener('scroll', onNativeScroll);
      window.removeEventListener('keydown', onKeyDown);
      guide?.destroy();
      scroll?.destroy();
    };
  }, []);

  return null;
}
