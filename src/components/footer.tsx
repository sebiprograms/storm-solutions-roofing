import Link from 'next/link';
import { Brand } from './brand';
import { site } from '@/lib/site';
import { services } from '@/lib/services';
import styles from './footer-social.module.css';

export function Footer() {
  return (
    <footer className="site-footer" id="contact">
      <div className="footer-top">
        <div className="footer-brand">
          <Brand />
        </div>
        <nav className="footer-nav" aria-label="Footer services">
          {services.map((service) => (
            <Link key={service.slug} href={`/services/${service.slug}`}>
              {service.shortName}
            </Link>
          ))}
        </nav>
        <nav className="footer-links" aria-label="Footer company">
          <Link href="/about">About us</Link>
          <Link href="/contact">Contact</Link>
        </nav>
        <div className="footer-contact">
          <a href={site.phoneHref}>{site.phone}</a>
          <a href={`mailto:${site.email}`}>{site.email}</a>
          <a
            className={styles.instagram}
            href={site.instagramUrl}
            aria-label="Storm Solutions on Instagram"
            target="_blank"
            rel="noopener noreferrer"
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} {site.name}
        </span>
        <div>
          <Link href="/privacy">Privacy information</Link>
          <Link href="/terms">Website terms</Link>
          <a href="#main">Back to top</a>
        </div>
      </div>
    </footer>
  );
}
