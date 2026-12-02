'use client';
import Link from 'next/link';
import { useRef } from 'react';
import { site } from '@/lib/site';
export function MobileMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  return (
    <details
      className="mobile-menu"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          menu.current?.removeAttribute('open');
          menu.current?.querySelector('summary')?.focus();
        }
      }}
    >
      <summary>
        Menu <span aria-hidden="true">+</span>
      </summary>
      <nav
        aria-label="Mobile navigation"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) menu.current?.removeAttribute('open');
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
