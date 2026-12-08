type DisclosureOptions = {
  duration?: number;
  onExpand?: () => void;
};

export type DisclosureMotion = {
  isExpanded: () => boolean;
  setExpanded: (expanded: boolean, immediate?: boolean) => void;
  destroy: () => void;
};

/** Enhance native details without relying on animated auto height or ::details-content. */
export function disclosureMotion(
  details: HTMLDetailsElement,
  panel: HTMLElement,
  { duration = 300, onExpand }: DisclosureOptions = {},
): DisclosureMotion {
  const summary = details.querySelector<HTMLElement>(':scope > summary')!;
  const nativeName = details.getAttribute('name');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let expanded = details.open;
  let animation: Animation | null = null;
  let targetHeight = 0;
  let destroyed = false;

  // Native named groups close immediately; enhanced groups coordinate targets
  // so the previous panel can finish its gentle close.
  details.removeAttribute('name');
  details.dataset.animated = 'true';

  function expose(next: boolean) {
    details.dataset.expanded = String(next);
    summary.setAttribute('aria-expanded', String(next));
    panel.inert = !next;
    panel.setAttribute('aria-hidden', String(!next));
  }

  function clearStyles() {
    panel.style.removeProperty('height');
    panel.style.removeProperty('opacity');
    panel.style.removeProperty('transform');
    panel.style.removeProperty('overflow');
    panel.style.removeProperty('will-change');
  }

  function settle() {
    const previous = animation;
    animation = null;
    if (previous) {
      previous.onfinish = null;
      previous.cancel();
    }
    details.open = expanded;
    clearStyles();
    details.dataset.disclosureState = expanded ? 'open' : 'closed';
  }

  function animate(retarget = false) {
    const wasOpen = details.open;
    const startHeight = wasOpen ? panel.getBoundingClientRect().height : 0;
    const computed = wasOpen ? getComputedStyle(panel) : null;
    const startOpacity = computed?.opacity ?? '0';
    const startTransform = computed?.transform ?? 'translateY(-10px)';
    if (animation) {
      animation.onfinish = null;
      animation.cancel();
      animation = null;
    }
    details.open = true;
    clearStyles();
    targetHeight = panel.getBoundingClientRect().height;
    const endHeight = expanded ? targetHeight : 0;
    panel.style.overflow = 'hidden';
    panel.style.willChange = 'height, opacity, transform';
    details.dataset.disclosureState = expanded ? 'opening' : 'closing';
    const travel = targetHeight ? Math.abs(endHeight - startHeight) / targetHeight : 1;
    // Nested disclosure content can resize an opening parent. Continue from
    // its rendered frame rather than jumping to its new natural height.
    const milliseconds = Math.max(retarget ? 120 : 160, duration * Math.min(1, travel));
    const nextAnimation = panel.animate(
      [
        { height: `${startHeight}px`, opacity: startOpacity, transform: startTransform },
        {
          height: `${endHeight}px`,
          opacity: expanded ? 1 : 0,
          transform: expanded ? 'translateY(0)' : 'translateY(-10px)',
        },
      ],
      {
        duration: milliseconds,
        easing: expanded ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'both',
      },
    );
    animation = nextAnimation;
    nextAnimation.onfinish = () => {
      if (animation === nextAnimation) settle();
    };
  }

  function setExpanded(next: boolean, immediate = false) {
    if (destroyed || (next === expanded && !immediate)) return;
    if (next && !expanded) onExpand?.();
    expanded = next;
    expose(next);
    if (immediate || reducedMotion.matches || typeof panel.animate !== 'function') settle();
    else animate();
  }

  function click(event: MouseEvent) {
    if (event.defaultPrevented) return;
    event.preventDefault();
    setExpanded(!expanded);
  }

  function nativeToggle() {
    // Keep external native state changes accessible. Our own close leaves
    // details open only while its now-inert content is animating away.
    if (!animation && details.open !== expanded) setExpanded(details.open, true);
  }

  function motionPreference() {
    if (reducedMotion.matches) settle();
  }

  expose(expanded);
  details.dataset.disclosureState = expanded ? 'open' : 'closed';
  summary.addEventListener('click', click);
  details.addEventListener('toggle', nativeToggle);
  reducedMotion.addEventListener('change', motionPreference);
  window.addEventListener('resize', settle);

  const content = panel.firstElementChild;
  const resizeObserver =
    content && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          if (!expanded || !animation) return;
          // Observe intrinsic content, not the animated viewport itself.
          const naturalHeight = Math.min(
            (content as HTMLElement).offsetHeight,
            Number.parseFloat(getComputedStyle(panel).maxHeight) || Infinity,
          );
          if (Math.abs(naturalHeight - targetHeight) > 1) animate(true);
        })
      : null;
  if (content) resizeObserver?.observe(content);

  return {
    isExpanded: () => expanded,
    setExpanded,
    destroy() {
      destroyed = true;
      settle();
      resizeObserver?.disconnect();
      summary.removeEventListener('click', click);
      details.removeEventListener('toggle', nativeToggle);
      reducedMotion.removeEventListener('change', motionPreference);
      window.removeEventListener('resize', settle);
      if (nativeName !== null) details.setAttribute('name', nativeName);
      delete details.dataset.animated;
      delete details.dataset.expanded;
      delete details.dataset.disclosureState;
      summary.removeAttribute('aria-expanded');
      panel.removeAttribute('aria-hidden');
      panel.inert = false;
    },
  };
}
