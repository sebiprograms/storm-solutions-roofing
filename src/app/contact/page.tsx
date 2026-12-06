import type { Metadata } from 'next';
import { GoogleReviews } from '@/components/google-reviews';
import { InquiryForm } from '@/components/inquiry-form';
import { SocialLinks } from '@/components/social-links';
import { getInquiryService } from '@/lib/services';
import { site } from '@/lib/site';
import styles from './contact.module.css';

export const metadata: Metadata = {
  title: 'Request an inspection',
  description: `Request an inspection or estimate for metal roofing, shingles, storm damage or repairs. Call Storm Solutions at ${site.phone}.`,
  alternates: { canonical: '/contact' },
};

export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialService = typeof params.service === 'string' ? params.service : undefined;
  const service = getInquiryService(initialService);
  return (
    <main id="main">
      <section className={styles.layout}>
        <div className={styles.overview}>
          <p className={styles.location}>{site.serviceArea}</p>
          <h1>{service?.name || 'Get a free quote'}</h1>
          <p className={styles.intro}>
            Tell us what you’ve noticed and the address of your property. We’ll be in touch to
            arrange a roof inspection.
          </p>
          <ol className={styles.steps} role="list">
            <li>
              <span className={styles.stepNumber} aria-hidden="true">
                1
              </span>
              <div>
                <h2>Send your request</h2>
                <p>Share your property address and tell us what’s happening with your roof.</p>
              </div>
            </li>
            <li>
              <span className={styles.stepNumber} aria-hidden="true">
                2
              </span>
              <div>
                <h2>Arrange an inspection</h2>
                <p>We’ll contact you to confirm the appointment details.</p>
              </div>
            </li>
            <li>
              <span className={styles.stepNumber} aria-hidden="true">
                3
              </span>
              <div>
                <h2>Discuss the quote</h2>
                <p>Talk through the proposed work and price with our team.</p>
              </div>
            </li>
          </ol>
          <div className={styles.contactDetails}>
            <a className={`contact-phone ${styles.phone}`} href={site.phoneHref}>
              {site.phone}
            </a>
            <a className={`contact-email ${styles.email}`} href={`mailto:${site.email}`}>
              {site.email}
            </a>
          </div>
          <div className={styles.reputation}>
            <GoogleReviews theme="light" />
            <SocialLinks />
          </div>
        </div>
        <div className={styles.formCard} id="inspection" aria-labelledby="inspection-heading">
          <h2 id="inspection-heading">Book Your FREE inspection Now</h2>
          <InquiryForm key={service?.slug ?? 'unsure'} initialService={initialService} />
        </div>
      </section>
    </main>
  );
}
