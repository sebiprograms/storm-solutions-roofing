import { site } from '@/lib/site';
import { GoogleMark } from './google-mark';
import styles from './social-links.module.css';

export function SocialLinks() {
  return (
    <nav className={styles.links} aria-label="Find Storm Solutions online">
      <a
        href={site.instagramUrl}
        aria-label="Storm Solutions on Instagram"
        target="_blank"
        rel="noopener noreferrer"
      >
        <svg
          viewBox="0 0 24 24"
          width="23"
          height="23"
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
      <a
        href={site.googleReviews.url}
        aria-label="Storm Solutions on Google"
        target="_blank"
        rel="noopener noreferrer"
      >
        <GoogleMark size={24} />
      </a>
    </nav>
  );
}
