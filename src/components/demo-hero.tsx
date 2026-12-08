import Image from 'next/image';
import Link from 'next/link';
import { site } from '@/lib/site';
import { SsrMark } from './ssr-mark';
import { TextArrow } from './text-arrow';
import crewPhoto from '../../public/images/editorial/ssr-roofing-crew-hero.webp';
import styles from './demo-hero.module.css';

export function DemoHero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-heading">
      <Image
        className={styles.photo}
        src={crewPhoto}
        alt="One roofer kneeling on a shingle roof while another stands nearby inspecting the work, both seen from behind"
        fill
        sizes="100vw"
        preload
      />
      <div className={styles.shade} aria-hidden="true" />
      <div className={styles.inner}>
        <div className={styles.masthead} aria-hidden="true">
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
        <div className={styles.copy}>
          <h1 id="hero-heading">
            Roofing for <span>{site.serviceArea}.</span>
          </h1>
          <p>
            Standing seam metal roofing, asphalt shingles, storm damage inspections and repairs.
          </p>
          <div className={styles.actions}>
            <Link className={`button button-violet ${styles.primary}`} href="/contact">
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
        <div className={styles.systems}>
          <span className={styles.stripLabel}>Roofing systems</span>
          <div>
            <Link href="/services/asphalt-shingle-roofing">Asphalt shingles</Link>
            <span className={styles.separator} aria-hidden="true">
              /
            </span>
            <Link href="/services/standing-seam-metal-roofing">Standing seam metal</Link>
          </div>
        </div>
        <Link className={styles.work} href="/gallery">
          See our work <TextArrow />
        </Link>
      </div>
    </section>
  );
}
