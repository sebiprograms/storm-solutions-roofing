import type Lenis from 'lenis';

const controls =
  'dialog, form, input, textarea, select, button, a, [contenteditable]:not([contenteditable="false"]), [role="slider"], .maplibregl-map, [data-lenis-prevent], [data-lenis-prevent-wheel], [data-lenis-prevent-vertical]';

function isNestedInteraction(event: WheelEvent) {
  for (const node of event.composedPath()) {
    if (node === document.body || node === document.documentElement) break;
    if (!(node instanceof HTMLElement)) continue;
    if (node.matches(controls)) return true;
    const vertical = node.scrollHeight > node.clientHeight + 1;
    const horizontal = node.scrollWidth > node.clientWidth + 1;
    if (!vertical && !horizontal) continue;
    const style = getComputedStyle(node);
    if (
      (vertical && /^(auto|scroll|overlay)$/.test(style.overflowY)) ||
      (horizontal && /^(auto|scroll|overlay)$/.test(style.overflowX))
    ) {
      return true;
    }
  }
  return false;
}

// Attach after constructing Lenis so wheel events already reflect its root-scroll handling.
export function attachReviewsScrollGuide(scroll: Lenis) {
  let marker: HTMLElement | null = null;
  let used = false;
  let assisting = false;
  let timer: number | undefined;
  const guideData = { reviewsScrollGuide: true };

  const cancel = () => {
    window.clearTimeout(timer);
    timer = undefined;
    if (assisting && scroll.userData === guideData) scroll.reset();
    assisting = false;
  };

  const target = () => {
    const next = document.querySelector<HTMLElement>('[data-review-entry]');
    if (next !== marker) {
      cancel();
      marker = next;
      used = false;
    }
    if (!marker) return null;
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    return marker.getBoundingClientRect().top + window.scrollY - padding;
  };

  const settle = () => {
    timer = undefined;
    if (document.hidden || scroll.isStopped || scroll.isLocked || scroll.prefersReducedMotion)
      return;
    const entry = marker;
    const top = target();
    if (top === null || used || marker !== entry) return;
    const cap = Math.min(88, window.innerHeight * 0.1);
    const currentGap = top - scroll.animatedScroll;
    const targetGap = top - scroll.targetScroll;
    if (
      currentGap < 6 ||
      currentGap > cap ||
      targetGap < 6 ||
      targetGap > cap ||
      Math.abs(scroll.targetScroll - scroll.animatedScroll) > 24 ||
      Math.abs(scroll.velocity) > 2.5
    ) {
      return;
    }
    used = true;
    assisting = true;
    scroll.scrollTo(top, {
      duration: 0.7,
      easing: (progress) => 0.5 - Math.cos(Math.PI * progress) / 2,
      lock: false,
      userData: guideData,
      onComplete: () => {
        assisting = false;
      },
    });
  };

  const onWheel = (event: WheelEvent) => {
    // A new root gesture has already replaced the guide's userData, so cancel preserves it.
    cancel();
    if (
      !event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      scroll.isStopped ||
      scroll.isLocked ||
      document.hidden ||
      isNestedInteraction(event)
    ) {
      return;
    }
    const unit = event.deltaMode === 1 ? 100 / 6 : 1;
    const y = event.deltaY * (event.deltaMode === 2 ? window.innerHeight : unit);
    const x = event.deltaX * (event.deltaMode === 2 ? window.innerWidth : unit);
    if (y <= 0 || y > 160 || Math.abs(x) >= y) return;
    const top = target();
    const cap = Math.min(88, window.innerHeight * 0.1);
    if (top === null || used || top <= scroll.animatedScroll) return;
    const remaining = top - scroll.targetScroll;
    if (remaining < 6 || remaining > cap) return;
    timer = window.setTimeout(settle, 360);
  };

  const onScroll = () => {
    const top = target();
    if (top !== null && window.scrollY < top - Math.max(240, window.innerHeight * 0.5))
      used = false;
  };
  const cancellationEvents = [
    'pointerdown',
    'touchstart',
    'keydown',
    'click',
    'focusin',
    'popstate',
    'pageshow',
    'resize',
  ] as const;

  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  for (const event of cancellationEvents) window.addEventListener(event, cancel, { passive: true });
  document.addEventListener('visibilitychange', cancel);

  return {
    cancel,
    destroy() {
      cancel();
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('scroll', onScroll);
      for (const event of cancellationEvents) window.removeEventListener(event, cancel);
      document.removeEventListener('visibilitychange', cancel);
    },
  };
}
