import Link from 'next/link';
import { site } from '@/lib/site';
export function Footer() {
 return <footer className="site-footer" id="contact"><div className="footer-top"><p className="eyebrow">YOUR ROOF. OUR FOCUS.</p><a href={site.phoneHref}>Let’s protect<br/>what matters<span className="accent">.</span></a><div className="footer-contact"><a href={site.phoneHref}>{site.phone}</a><a href={`mailto:${site.email}`}>{site.email}</a><p>Roofing, inspections & repairs.</p></div></div><div className="footer-wordmark" aria-hidden="true">STORM SOLUTIONS</div><div className="footer-bottom"><span>© {new Date().getFullYear()} Storm Solutions Roofing & Construction</span><Link href="/">Back to top</Link></div></footer>;
}
