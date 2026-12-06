import type { Metadata } from 'next';
import { InquiryForm } from '@/components/inquiry-form';
import { site } from '@/lib/site';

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
  return (
    <main id="main">
      <section className="contact-heading section">
        <h1>Let’s talk about your roof</h1>
        <div className="contact-intro">
          <p>Request an inspection, estimate or speak with our team.</p>
        </div>
      </section>
      <section className="contact-main section">
        <aside className="contact-sidebar">
          <a className="contact-phone" href={site.phoneHref}>
            {site.phone}
          </a>
          <a className="contact-email" href={`mailto:${site.email}`}>
            {site.email}
          </a>
          <div className="contact-guidance">
            <p>Share your property address and what you’ve noticed.</p>
            <p>Please leave payment details and sensitive documents out of your message.</p>
          </div>
        </aside>
        <div className="contact-form-wrap" id="inspection">
          <InquiryForm initialService={initialService} />
        </div>
      </section>
    </main>
  );
}
