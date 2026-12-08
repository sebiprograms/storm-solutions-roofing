'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { navigationGroups, workLink } from '@/lib/navigation';
import { site } from '@/lib/site';
import { disclosureMotion, type DisclosureMotion } from './disclosure-motion';
import styles from './header-navigation.module.css';

export function MobileMenu({
  active = true,
  label = 'Mobile navigation',
  groupName = 'mobile-navigation',
}: {
  active?: boolean;
  label?: string;
  groupName?: string;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const motion = useRef<DisclosureMotion | null>(null);
  const groups = useRef(new Map<HTMLDetailsElement, DisclosureMotion>());

  useEffect(() => {
    const disclosure = menu.current;
    const links = navigation.current;
    if (!disclosure || !links) return;
    const controllers = groups.current;
    motion.current = disclosureMotion(disclosure, links, { duration: 390 });
    for (const group of links.querySelectorAll<HTMLDetailsElement>('details')) {
      const panel = group.querySelector<HTMLElement>(':scope > div')!;
      controllers.set(
        group,
        disclosureMotion(group, panel, {
          duration: 300,
          onExpand: () => {
            for (const [other, controller] of controllers)
              if (other !== group) controller.setExpanded(false);
          },
        }),
      );
    }
    const closeWhenOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !disclosure.contains(event.target))
        motion.current?.setExpanded(false);
    };
    const media = window.matchMedia('(max-width: 1024px)');
    const closeHiddenMenu = () => {
      if (media.matches) return;
      motion.current?.setExpanded(false, true);
      for (const controller of controllers.values()) controller.setExpanded(false, true);
    };
    document.addEventListener('pointerdown', closeWhenOutside);
    media.addEventListener('change', closeHiddenMenu);
    return () => {
      document.removeEventListener('pointerdown', closeWhenOutside);
      media.removeEventListener('change', closeHiddenMenu);
      motion.current?.destroy();
      motion.current = null;
      for (const controller of controllers.values()) controller.destroy();
      controllers.clear();
    };
  }, []);

  useEffect(() => {
    if (active) return;
    motion.current?.setExpanded(false, true);
    for (const controller of groups.current.values()) controller.setExpanded(false, true);
  }, [active]);

  function closeMenu() {
    motion.current?.setExpanded(false);
  }

  return (
    <details
      className="mobile-menu"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        const group = (event.target as HTMLElement).closest<HTMLDetailsElement>('nav details');
        const controller = group && groups.current.get(group);
        if (group && controller?.isExpanded()) {
          controller.setExpanded(false);
          group.querySelector('summary')?.focus();
          return;
        }
        closeMenu();
        menu.current?.querySelector('summary')?.focus();
      }}
    >
      <summary>
        Menu <span aria-hidden="true">+</span>
      </summary>
      <nav
        ref={navigation}
        aria-label={label}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('a')) closeMenu();
        }}
      >
        <div className={styles.mobileContents}>
          <div className={styles.mobileGroups}>
            {navigationGroups.map(({ href, label, overview, links }) => (
              <details
                key={href}
                name={groupName}
                className={styles.mobileGroup}
                data-navigation-key={href}
              >
                <summary>
                  {label} <span aria-hidden="true" className={styles.chevron} />
                </summary>
                <div>
                  <ul className={styles.mobileDropdown}>
                    <li>
                      <Link href={href}>{overview}</Link>
                    </li>
                    {links.map((link) => (
                      <li key={link.href}>
                        <Link
                          className={
                            link.label === 'Get a Free Quote' ? styles.quoteLink : undefined
                          }
                          href={link.href}
                        >
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            ))}
          </div>
          <Link href="/services">Our services</Link>
          <Link href={workLink.href}>{workLink.label}</Link>
          <Link className="button button-violet" href="/contact">
            Get a Free Quote
          </Link>
          <a href={site.phoneHref}>{site.phone}</a>
        </div>
      </nav>
    </details>
  );
}
