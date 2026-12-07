import Link from 'next/link';
import { Brand } from './brand';
import { DesktopNav } from './desktop-nav';
import { site } from '@/lib/site';
import { MobileMenu } from './mobile-menu';
import { HeaderSurface } from './header-surface';

export function Header() {
  return (
    <HeaderSurface>
      <Brand />
      <a className="header-phone" href={site.phoneHref} aria-label={`Call ${site.phone}`}>
        {site.phone}
      </a>
      <Link className="button button-violet header-cta" href="/contact">
        Get a Free Quote <span aria-hidden="true">+</span>
      </Link>
      <DesktopNav />
      <MobileMenu />
    </HeaderSurface>
  );
}
