'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { site } from '@/lib/site';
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
        if (navigation.current) navigation.current.inert = !event.currentTarget.open;
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          closeMenu();
          menu.current?.querySelector('summary')?.focus();
        }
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
          if ((event.target as HTMLElement).closest('a')) closeMenu();
        }}
      >
        <Link href="/services">Our services</Link>
        <Link href="/about">Our approach</Link>
        <Link href="/#materials">Roof systems</Link>
        <Link href="/contact">Request an inspection</Link>
        <a href={site.phoneHref}>{site.phone}</a>
      </nav>
    </details>
  );
}
