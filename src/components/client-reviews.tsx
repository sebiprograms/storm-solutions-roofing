import { customerReviews, type CustomerReview } from '@/lib/reviews';
import { site } from '@/lib/site';
import { GoogleMark } from './google-mark';
import { ReviewRail } from './review-rail';
import styles from './client-reviews.module.css';

const reviewDate = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function ClientReviews() {
  if (customerReviews.length === 0) return null;

  return (
    <div className={styles.grid} role="group" aria-label="Customer reviews">
      <ReviewCard review={customerReviews[0]} featured />
      <ReviewRail
        footer={
          <a
            className={styles.moreLink}
            href={site.googleReviews.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            See more reviews
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </a>
        }
      >
        {customerReviews.slice(1).map((review) => (
          <ReviewCard review={review} key={review.name} />
        ))}
      </ReviewRail>
    </div>
  );
}

function ReviewCard({ review, featured = false }: { review: CustomerReview; featured?: boolean }) {
  const rating = review.rating;
  return (
    <figure
      className={`${styles.card}${featured ? ` ${styles.featured}` : ''}`}
      data-review-reveal={featured ? 'featured' : undefined}
    >
      {rating !== undefined ? (
        <div className={styles.rating} role="img" aria-label={`${rating} out of 5 stars`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <svg
              key={star}
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill={star <= rating ? 'currentColor' : 'none'}
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m12 2.5 2.94 5.96 6.58.95-4.76 4.64 1.12 6.55L12 17.51 6.12 20.6l1.12-6.55L2.48 9.4l6.58-.95L12 2.5Z" />
            </svg>
          ))}
        </div>
      ) : null}
      <blockquote className={styles.quote}>
        <p>{review.quote}</p>
      </blockquote>
      <figcaption className={styles.author}>
        <strong>{review.name}</strong>
        <time className={styles.date} dateTime={review.publishedMonth}>
          {reviewDate.format(new Date(`${review.publishedMonth}-01T00:00:00Z`))}
        </time>
        <cite>
          <a
            href={review.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Google review by ${review.name}`}
          >
            <GoogleMark size={22} />
            <span>View Google profile</span>
          </a>
        </cite>
      </figcaption>
    </figure>
  );
}
