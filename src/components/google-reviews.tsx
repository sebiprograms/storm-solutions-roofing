import { site } from '@/lib/site';
import { GoogleMark } from './google-mark';
import styles from './google-reviews.module.css';

export function GoogleReviews({ theme = 'dark' }: { theme?: 'dark' | 'light' }) {
  return (
    <a
      className={`${styles.badge}${theme === 'light' ? ` ${styles.light}` : ''}`}
      href={site.googleReviews.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Check our reviews on Google for ${site.name}, rated ${site.googleReviews.rating} out of 5`}
    >
      <span className={styles.logo} aria-hidden="true">
        <GoogleMark />
      </span>
      <span className={styles.details} aria-hidden="true">
        <span className={styles.stars}>
          {Array.from({ length: 5 }, (_, index) => (
            <svg key={index} viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
              <path d="m12 1.8 3.1 6.28 6.93 1-5.02 4.9 1.19 6.9L12 17.62l-6.2 3.26 1.18-6.9-5.02-4.9 6.93-1L12 1.8Z" />
            </svg>
          ))}
        </span>
        <span className={styles.caption}>
          <strong>{site.googleReviews.rating}</strong>
          <span className={styles.separator}>·</span>
          <span className={styles.reviews}>Check our reviews</span>
        </span>
      </span>
    </a>
  );
}
