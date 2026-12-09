import Image from 'next/image';
import Link from 'next/link';
import { site } from '@/lib/site';
import { SsrMark } from './ssr-mark';
import { TextArrow } from './text-arrow';
import { HeroNavigation } from './preview-navigation';
import { HeroEntrance } from './hero-entrance';
import roofPhoto from '../../public/images/projects/spring-overhead-roof.webp';
import styles from './demo-hero.module.css';

export function DemoHero() {
  return (
    <HeroEntrance className={styles.hero}>
      <Image
        className={styles.photo}
        src={roofPhoto}
        alt="Overhead view of a completed shingle roof surrounded by trees, with a driveway beside the home"
        fill
        sizes="100vw"
        preload
      />
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.inner}>
        <div>
          <div className={styles.masthead} aria-hidden="true" data-hero-enter="masthead">
            <SsrMark className={styles.mark} />
            <p className={styles.wordmark}>
              Storm <span>Solutions</span>
            </p>
            <span className={styles.mastheadCaption}>
              Roofing &amp;
              <br />
              Construction
            </span>
          </div>
          <div data-hero-enter="navigation">
            <HeroNavigation />
          </div>
        </div>
        <div className={styles.copy}>
          <h1 id="hero-heading" data-hero-enter="headline">
            Roofing, repairs and storm damage inspections in <span>{site.serviceArea}</span>
          </h1>
          <div className={styles.actions} data-hero-enter="actions">
            <Link
              className={`button button-violet ${styles.primary}`}
              href="/contact"
              data-hero-quote
            >
              Get a Free Quote <TextArrow />
            </Link>
            <a className={`button ${styles.phone}`} href={site.phoneHref}>
              Call {site.phone}
            </a>
          </div>
        </div>
      </div>
      <div className={styles.strip}>
        <a
          className={styles.rating}
          href={site.googleReviews.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Read Google reviews, rated ${site.googleReviews.rating} out of 5`}
          data-hero-enter="strip"
        >
          <strong>{site.googleReviews.rating}</strong>
          <span>
            <span className={styles.stars} aria-hidden="true">
              ★★★★★
            </span>
            <span className={styles.ratingLabel}>
              Google reviews <TextArrow />
            </span>
          </span>
        </a>
        <div className={styles.local} data-hero-enter="strip">
          <a
            className={styles.instagram}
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
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </a>
          <span>Locally owned in Houston</span>
        </div>
        <Link className={styles.work} href="/gallery" data-hero-enter="strip">
          See our work <TextArrow />
        </Link>
      </div>
    </HeroEntrance>
  );
}
