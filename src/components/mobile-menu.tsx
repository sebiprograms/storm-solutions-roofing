'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { navigationGroups, workLink } from '@/lib/navigation';
import { site } from '@/lib/site';
import styles from './header-navigation.module.css';

export function MobileMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  const navigation = useRef<HTMLElement>(null);

  useEffect(() => {
    const disclosure = menu.current;
    const links = navigation.current;
    if (!disclosure || !links) return;
    links.inert = !disclosure.open;
    disclosure.dataset.animated = 'true';
    const closeWhenOutside = (event: MouseEvent) => {
      if (disclosure.open && event.target instanceof Node && !disclosure.contains(event.target)) {
        links.inert = true;
        disclosure.removeAttribute('open');
      }
    };
    document.addEventListener('click', closeWhenOutside);
    return () => {
      document.removeEventListener('click', closeWhenOutside);
      delete disclosure.dataset.animated;
      links.inert = false;
    };
  }, []);

  function closeMenu() {
    if (navigation.current) navigation.current.inert = true;
    menu.current?.removeAttribute('open');
  }

  return (
    <details
      className="mobile-menu"
      ref={menu}
      onToggle={(event) => {
        if (event.target === event.currentTarget && navigation.current) {
          navigation.current.inert = !event.currentTarget.open;
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;

        const group = (event.target as HTMLElement).closest<HTMLDetailsElement>(
          'nav details[open]',
        );
        if (group) {
          group.open = false;
          group.querySelector('summary')?.focus();
          return;
        }

        closeMenu();
        menu.current?.querySelector('summary')?.focus();
      }}
    >
      <summary
        onClick={() => {
          if (navigation.current) navigation.current.inert = Boolean(menu.current?.open);
        }}
      >
        Menu <span aria-hidden="true">+</span>
      </summary>
      <nav
        ref={navigation}
        aria-label="Mobile navigation"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a')) closeMenu();
        }}
      >
        <div className={styles.mobileGroups}>
          {navigationGroups.map(({ href, label, overview, links }) => (
            <details key={href} name="mobile-navigation" className={styles.mobileGroup}>
              <summary>
                {label} <span aria-hidden="true" className={styles.chevron} />
              </summary>
              <ul className={styles.mobileDropdown}>
                <li>
                  <Link href={href}>{overview}</Link>
                </li>
                {links.map((link) => (
                  <li key={link.href}>
                    <Link
                      className={link.label === 'Get a Free Quote' ? styles.quoteLink : undefined}
                      href={link.href}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <Link href="/services">Our services</Link>
        <Link href={workLink.href}>{workLink.label}</Link>
        <Link className="button button-violet" href="/contact">
          Get a Free Quote
        </Link>
        <a href={site.phoneHref}>{site.phone}</a>
      </nav>
    </details>
  );
}
