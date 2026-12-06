import { site } from '@/lib/site';
import styles from './google-reviews.module.css';

export function GoogleReviews() {
  return (
    <a
      className={styles.badge}
      href={site.googleReviews.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Check our reviews on Google for ${site.name}, rated ${site.googleReviews.rating} out of 5`}
    >
      <span className={styles.logo} aria-hidden="true">
        <svg viewBox="0 0 48 48" width="32" height="32" fill="none">
          <path
            fill="#4285F4"
            d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.43h11c-.47 2.4-1.84 4.44-3.88 5.81v4.83h6.27c3.67-3.38 6.22-8.37 6.22-14.15Z"
          />
          <path
            fill="#34A853"
            d="M24 44c5.5 0 10.12-1.82 13.49-4.94l-6.27-4.83c-1.83 1.23-4.18 1.97-7.22 1.97-5.32 0-9.83-3.59-11.45-8.42H6.08v4.97A20.37 20.37 0 0 0 24 44Z"
          />
          <path
            fill="#FBBC05"
            d="M12.55 27.78a12 12 0 0 1 0-7.56v-4.97H6.08a20 20 0 0 0 0 17.5l6.47-4.97Z"
          />
          <path
            fill="#EA4335"
            d="M24 11.8c3 0 5.68 1.03 7.8 3.06l5.84-5.84A19.57 19.57 0 0 0 24 4 20.37 20.37 0 0 0 6.08 15.25l6.47 4.97C14.17 15.39 18.68 11.8 24 11.8Z"
          />
        </svg>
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
