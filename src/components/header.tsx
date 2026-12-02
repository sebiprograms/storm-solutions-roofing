import Link from 'next/link';
import { Brand } from './brand';
import { site } from '@/lib/site';
const links = [{href:'/#services',label:'Our services'},{href:'/#approach',label:'Our approach'},{href:'/#materials',label:'Roof systems'}];
export function Header() {
  return <header className="site-header"><Brand/><nav className="desktop-nav" aria-label="Main navigation">{links.map(link=><Link key={link.href} href={link.href}>{link.label}</Link>)}</nav><a className="header-phone" href={site.phoneHref}>{site.phone}</a><Link className="button button-dark header-cta" href="/#contact">Request an inspection <span aria-hidden="true">+</span></Link><details className="mobile-menu"><summary>Menu <span aria-hidden="true">+</span></summary><nav aria-label="Mobile navigation">{links.map(link=><Link key={link.href} href={link.href}>{link.label}</Link>)}<Link href="/#contact">Request an inspection</Link><a href={site.phoneHref}>{site.phone}</a></nav></details></header>;
}
