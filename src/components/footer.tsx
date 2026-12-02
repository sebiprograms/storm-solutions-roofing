import Link from 'next/link';
import { site } from '@/lib/site';
import { services } from '@/lib/services';
export function Footer() {
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-top">
        <div className="footer-intro">
          <p className="eyebrow">YOUR ROOF. OUR FOCUS.</p>
          <nav className="footer-nav" aria-label="Footer services">
            {services.map((service) => (
              <Link key={service.slug} href={`/services/${service.slug}`}>
                {service.shortName}
              </Link>
            ))}
            <Link href="/about">Our approach</Link>
          </nav>
        </div>
        <Link href="/contact">
          Let’s protect
          <br />
          what matters<span className="accent">.</span>
        </Link>
        <div className="footer-contact">
          <a href={site.phoneHref}>{site.phone}</a>
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <p>Roofing, inspections & repairs.</p>
        </div>
      </div>
      <div className="footer-wordmark" aria-hidden="true">
        STORM SOLUTIONS
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Storm Solutions Roofing & Construction</span>
        <div>
          <Link href="/privacy">Privacy information</Link>
          <a href="#main">Back to top</a>
        </div>
      </div>
    </footer>
  );
}
