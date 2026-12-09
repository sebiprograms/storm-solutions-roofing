'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { site } from '@/lib/site';
import { Brand } from './brand';
import { DesktopNav } from './desktop-nav';
import { MobileMenu } from './mobile-menu';
import styles from './preview-navigation.module.css';

const PreviewNavigationContext = createContext(false);

type FocusTransfer = { group: string | null; summary: boolean };

function subscribeToCompactNavigation(callback: () => void) {
  const media = window.matchMedia('(max-width: 1024px)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

function compactNavigationSnapshot() {
  return window.matchMedia('(max-width: 1024px)').matches;
}

function serverNavigationSnapshot() {
  return false;
}

/** Preview-only utility header and the persistent floating-island surface. */
export function PreviewNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const home = pathname === '/';
  const [pastHero, setPastHero] = useState(false);
  const island = !home || pastHero;
  const compact = useSyncExternalStore(
    subscribeToCompactNavigation,
    compactNavigationSnapshot,
    serverNavigationSnapshot,
  );
  const headerHidden = home && !island && compact;
  const space = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const pastHeroRef = useRef(pastHero);
  const pendingFocus = useRef<FocusTransfer | null>(null);

  useLayoutEffect(() => {
    if (!home) {
      return;
    }
    const heroNavigation = document.querySelector<HTMLElement>('[data-hero-navigation]');
    const spacer = space.current;
    if (!heroNavigation || !spacer) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const bounds = heroNavigation.getBoundingClientRect();
      const heroBottom =
        heroNavigation.closest('section')?.getBoundingClientRect().bottom ?? innerHeight;
      const contactBar = document.querySelector('.mobile-contact-bar')?.getBoundingClientRect();
      const contactTop = contactBar?.height ? contactBar.top : innerHeight;
      const threshold = spacer.getBoundingClientRect().height + 16;
      const available = Math.max(
        0,
        Math.min(innerHeight, contactTop, heroBottom) - bounds.bottom - 16,
      );
      heroNavigation.style.setProperty('--preview-menu-top', `${Math.max(0, bounds.bottom)}px`);
      heroNavigation.style.setProperty('--preview-menu-available', `${available}px`);
      const next = bounds.bottom <= threshold;
      if (next === pastHeroRef.current) return;

      const active = document.activeElement;
      const outgoing = next
        ? heroNavigation
        : window.matchMedia('(max-width: 1024px)').matches
          ? header.current
          : active instanceof Element
            ? active.closest<HTMLElement>('[data-preview-island-navigation]')
            : null;
      const hidingMobileQuote =
        next &&
        active instanceof HTMLElement &&
        active.classList.contains(styles.quote) &&
        window.matchMedia('(max-width: 1024px)').matches;
      if (active instanceof HTMLElement && (outgoing?.contains(active) || hidingMobileQuote)) {
        pendingFocus.current = {
          group:
            active.closest('[data-navigation-key]')?.getAttribute('data-navigation-key') ?? null,
          summary: active.tagName === 'SUMMARY',
        };
      }
      pastHeroRef.current = next;
      setPastHero(next);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('pageshow', schedule);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    resize?.observe(heroNavigation);
    resize?.observe(spacer);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('pageshow', schedule);
    };
  }, [home]);

  useLayoutEffect(() => {
    const transfer = pendingFocus.current;
    pendingFocus.current = null;
    if (!transfer) return;
    const destination = island
      ? header.current
      : document.querySelector<HTMLElement>('[data-hero-navigation]');
    if (!destination) return;
    let target: HTMLElement | null = null;
    if (window.matchMedia('(max-width: 1024px)').matches) {
      target = destination.querySelector('.mobile-menu > summary');
    } else if (transfer.group) {
      const desktop = destination.querySelector<HTMLElement>('.desktop-nav');
      const group = Array.from(
        desktop?.querySelectorAll<HTMLElement>('[data-navigation-key]') ?? [],
      ).find((element) => element.getAttribute('data-navigation-key') === transfer.group);
      target = group?.querySelector(transfer.summary ? 'summary' : ':scope > a') ?? null;
      target ??= group?.querySelector('summary') ?? null;
    }
    target ??= destination.querySelector('.desktop-nav a');
    target?.focus({ preventScroll: true });
  }, [island]);

  useLayoutEffect(() => {
    if (!home || !compact) return;
    const active = document.activeElement;
    if (headerHidden && header.current?.contains(active)) {
      document
        .querySelector<HTMLElement>('[data-hero-navigation] .mobile-menu > summary')
        ?.focus({ preventScroll: true });
    } else if (island && active instanceof HTMLElement && active.classList.contains(styles.quote)) {
      header.current
        ?.querySelector<HTMLElement>('.mobile-menu > summary')
        ?.focus({ preventScroll: true });
    }
  }, [compact, headerHidden, home, island]);

  return (
    <PreviewNavigationContext.Provider value={island}>
      <div
        ref={space}
        className={styles.space}
        data-preview-header-space
        data-home={home}
        aria-hidden="true"
      />
      <header
        ref={header}
        className={styles.header}
        data-preview-header
        data-home={home}
        data-mode={island ? 'island' : 'hero'}
        aria-hidden={headerHidden}
        inert={headerHidden}
      >
        <div className={styles.utility}>
          <Brand />
          <a className={`header-phone ${styles.phone}`} href={site.phoneHref}>
            {site.phone}
          </a>
          <Link className={`button button-violet header-cta ${styles.quote}`} href="/contact">
            Get a Free Quote <span aria-hidden="true">+</span>
          </Link>
          <div
            className={styles.mobileIsland}
            data-preview-island-navigation
            aria-hidden={!island}
            inert={!island}
          >
            <MobileMenu active={island} groupName="island-mobile-navigation" />
          </div>
        </div>
        <div
          className={styles.desktopIsland}
          data-preview-island-navigation
          aria-hidden={!island}
          inert={!island}
        >
          <DesktopNav active={island} groupName="island-desktop-navigation" />
        </div>
      </header>
      {children}
    </PreviewNavigationContext.Provider>
  );
}

/** The in-image menu keeps its footprint when the island takes over. */
export function HeroNavigation() {
  const island = useContext(PreviewNavigationContext);
  return (
    <div
      className={styles.heroMenus}
      data-hero-navigation
      data-active={!island}
      aria-hidden={island}
      inert={island}
    >
      <DesktopNav active={!island} label="Hero navigation" groupName="hero-desktop-navigation" />
      <MobileMenu
        active={!island}
        label="Hero mobile navigation"
        groupName="hero-mobile-navigation"
      />
    </div>
  );
}
