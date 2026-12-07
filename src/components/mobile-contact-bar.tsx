import { QuoteTrigger } from './quote-estimator';
import styles from './quote-estimator.module.css';
import { site } from '@/lib/site';

export function MobileContactBar() {
  return (
    <nav className="mobile-contact-bar" aria-label="Contact options">
      <a className="mobile-call" href={site.phoneHref} aria-label={`Call ${site.phone}`}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a15 15 0 0 1-7-7l2-2-2-5Z" />
        </svg>
        <span>{site.phone}</span>
      </a>
      <QuoteTrigger className={`mobile-inspection ${styles.mobileTrigger}`}>
        Get a free quote
      </QuoteTrigger>
    </nav>
  );
}
