import type { Metadata } from 'next';
import Image from 'next/image';
import { InquiryForm } from '@/components/inquiry-form';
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
          <h1>{service?.name || 'Roof inspections'}</h1>
          <p className={styles.intro}>
            Request an inspection, estimate or speak with our team about your property.
          </p>
          <div className={styles.photo}>
            <Image
              src={service?.image || '/images/storm-roof.webp'}
              alt={service?.imageAlt || 'Residential rooftops beneath storm clouds'}
              fill
              sizes="(max-width: 900px) 100vw, 43vw"
              loading="eager"
            />
          </div>
          <div className={styles.contactDetails}>
            <a className={`contact-phone ${styles.phone}`} href={site.phoneHref}>
              {site.phone}
            </a>
            <a className={`contact-email ${styles.email}`} href={`mailto:${site.email}`}>
              {site.email}
            </a>
          </div>
          <div className={styles.guidance}>
            <p>Share your property address and what you’ve noticed.</p>
            <p>Please leave payment details and sensitive documents out of your message.</p>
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
