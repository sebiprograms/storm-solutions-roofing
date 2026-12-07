import Link from 'next/link';
import { Brand } from './brand';
import { DesktopNav } from './desktop-nav';
import { site } from '@/lib/site';
import { MobileMenu } from './mobile-menu';

export function Header() {
  return (
    <header className="site-header">
      <Brand />
      <a className="header-phone" href={site.phoneHref} aria-label={`Call ${site.phone}`}>
        {site.phone}
      </a>
      <Link className="button button-dark header-cta" href="/contact">
        Request an inspection <span aria-hidden="true">+</span>
      </Link>
      <DesktopNav />
      <MobileMenu />
    </header>
  );
}
