import Link from 'next/link';
import { site } from '@/lib/site';
import { ClientReviews } from './client-reviews';
import { GoogleMark } from './google-mark';
import { TextArrow } from './text-arrow';
import styles from './home-reviews.module.css';

export function HomeReviews() {
  return (
    <section
      className={`section ${styles.section}`}
      id="approach"
      aria-labelledby="clients-heading"
    >
      <div className={styles.heading}>
        <h2 id="clients-heading">
          Hear from
          <br />
          our clients
        </h2>
        <a
          className={styles.google}
          href={site.googleReviews.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Check our reviews on Google, rated ${site.googleReviews.rating} out of 5`}
        >
          <GoogleMark size={32} />
          <strong aria-hidden="true">{site.googleReviews.rating}</strong>
          <span className={styles.googleDetails} aria-hidden="true">
            <span className={styles.stars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <svg key={star} viewBox="0 0 24 24" width="21" height="21" fill="currentColor">
                  <path d="m12 2.5 2.94 5.96 6.58.95-4.76 4.64 1.12 6.55L12 17.51 6.12 20.6l1.12-6.55L2.48 9.4l6.58-.95L12 2.5Z" />
                </svg>
              ))}
            </span>
            <span className={styles.googleLink}>
              Check our reviews <TextArrow />
            </span>
          </span>
        </a>
      </div>
      <ClientReviews />
      <div className={styles.mission}>
        <div>
          <h3>Our Mission:</h3>
          <p>
            From Katy to Clear Lake, we specialize in hail claims, windstorm-rated shingles, and
            standing-seam metal roofs.
          </p>
        </div>
        <Link href="/about" className="text-link">
          About Storm Solutions <TextArrow />
        </Link>
      </div>
    </section>
  );
}
