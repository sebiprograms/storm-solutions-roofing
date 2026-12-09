'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { navigationGroups, workLink } from '@/lib/navigation';
import { disclosureMotion, type DisclosureMotion } from './disclosure-motion';
import styles from './header-navigation.module.css';

export function DesktopNav({
  active = true,
  label = 'Main navigation',
  groupName = 'desktop-navigation',
}: {
  active?: boolean;
  label?: string;
  groupName?: string;
}) {
  const navigation = useRef<HTMLElement>(null);
  const groups = useRef(new Map<HTMLDetailsElement, DisclosureMotion>());

  useEffect(() => {
    const nav = navigation.current;
    if (!nav) return;
    const controllers = groups.current;
    for (const disclosure of nav.querySelectorAll<HTMLDetailsElement>('details')) {
      controllers.set(
        disclosure,
        disclosureMotion(disclosure, disclosure.querySelector<HTMLElement>(':scope > div')!, {
          duration: 300,
          onExpand: () => {
            for (const [other, controller] of controllers)
              if (other !== disclosure) controller.setExpanded(false);
          },
        }),
      );
    }
    function dismissDropdown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !nav?.getClientRects().length) return;
      for (const [disclosure, controller] of controllers) {
        if (!controller.isExpanded()) continue;
        if (disclosure.contains(document.activeElement))
          disclosure.querySelector('summary')?.focus();
        controller.setExpanded(false);
      }
    }
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !nav?.contains(event.target))
        for (const controller of controllers.values()) controller.setExpanded(false);
    }
    const media = window.matchMedia('(min-width: 1025px)');
    const closeHiddenDropdowns = () => {
      if (!media.matches)
        for (const controller of controllers.values()) controller.setExpanded(false, true);
    };
    document.addEventListener('keydown', dismissDropdown);
    document.addEventListener('pointerdown', outside);
    media.addEventListener('change', closeHiddenDropdowns);
    return () => {
      document.removeEventListener('keydown', dismissDropdown);
      document.removeEventListener('pointerdown', outside);
      media.removeEventListener('change', closeHiddenDropdowns);
      for (const controller of controllers.values()) controller.destroy();
      controllers.clear();
    };
  }, []);

  useEffect(() => {
    if (!active)
      for (const controller of groups.current.values()) controller.setExpanded(false, true);
  }, [active]);

  function closeDropdown() {
    for (const controller of groups.current.values()) controller.setExpanded(false);
  }

  return (
    <nav ref={navigation} className="desktop-nav" aria-label={label}>
      <ul className={styles.desktopLinks}>
        {navigationGroups.map(({ href, label, links }) => (
          <li
            key={href}
            data-navigation-key={href}
            className={styles.desktopGroup}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'mouse') return;
              const disclosure = event.currentTarget.querySelector('details');
              const focusedDropdown = navigation.current?.querySelector(
                'details[data-expanded="true"] ul:focus-within',
              );
              if (disclosure && !focusedDropdown) groups.current.get(disclosure)?.setExpanded(true);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'mouse') return;
              const disclosure = event.currentTarget.querySelector('details');
              if (disclosure && !disclosure.querySelector('ul:focus-within'))
                groups.current.get(disclosure)?.setExpanded(false);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                const disclosure = event.currentTarget.querySelector('details');
                if (disclosure) groups.current.get(disclosure)?.setExpanded(false);
              }
            }}
          >
            <Link href={href} onNavigate={closeDropdown}>
              {label}
            </Link>
            <details name={groupName}>
              <summary className={styles.desktopSummary} aria-label={`${label} submenu`}>
                <span aria-hidden="true" className={styles.chevron} />
              </summary>
              <div className={styles.desktopPanel}>
                <ul className={styles.desktopDropdown}>
                  {links.map((link) => (
                    <li key={link.href}>
                      <Link
                        className={link.label === 'Get a Free Quote' ? styles.quoteLink : undefined}
                        href={link.href}
                        onNavigate={closeDropdown}
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          </li>
        ))}
        <li data-navigation-key={workLink.href}>
          <Link href={workLink.href} onNavigate={closeDropdown}>
            {workLink.label}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
