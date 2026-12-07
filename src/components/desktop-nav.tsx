'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { navigationGroups, workLink } from '@/lib/navigation';
import styles from './header-navigation.module.css';

export function DesktopNav() {
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    function dismissDropdown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !navigation.current?.getClientRects().length) return;

      const disclosure = navigation.current.querySelector<HTMLDetailsElement>('details[open]');
      if (!disclosure) return;

      if (disclosure.contains(document.activeElement)) disclosure.querySelector('summary')?.focus();
      disclosure.open = false;
    }

    document.addEventListener('keydown', dismissDropdown);
    return () => document.removeEventListener('keydown', dismissDropdown);
  }, []);

  function closeDropdown() {
    navigation.current?.querySelector('details[open]')?.removeAttribute('open');
  }

  return (
    <nav ref={navigation} className="desktop-nav" aria-label="Main navigation">
      <ul className={styles.desktopLinks}>
        {navigationGroups.map(({ href, label, links }) => (
          <li
            key={href}
            className={styles.desktopGroup}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'mouse') return;
              const disclosure = event.currentTarget.querySelector('details');
              const focusedDropdown = navigation.current?.querySelector(
                'details[open] ul:focus-within',
              );
              if (disclosure && !focusedDropdown) disclosure.open = true;
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'mouse') return;
              const disclosure = event.currentTarget.querySelector('details');
              if (disclosure && !disclosure.querySelector('ul:focus-within'))
                disclosure.open = false;
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) {
                event.currentTarget.querySelector('details[open]')?.removeAttribute('open');
              }
            }}
          >
            <Link href={href} onNavigate={closeDropdown}>
              {label}
            </Link>
            <details name="desktop-navigation">
              <summary className={styles.desktopSummary} aria-label={`${label} submenu`}>
                <span aria-hidden="true" className={styles.chevron} />
              </summary>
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
            </details>
          </li>
        ))}
        <li>
          <Link href={workLink.href} onNavigate={closeDropdown}>
            {workLink.label}
          </Link>
        </li>
      </ul>
    </nav>
  );
}
