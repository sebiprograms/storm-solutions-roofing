import type { Metadata } from 'next';
import { InquiryForm } from '@/components/inquiry-form';
import { site } from '@/lib/site';
export const metadata: Metadata = {
  title: 'Request an inspection',
  description:
    'Tell Storm Solutions about your roof. Request an assessment for metal roofing, shingles, storm damage or repairs. Call (713) 909-4794.',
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
        <p className="eyebrow">STORM SOLUTIONS / GET IN TOUCH</p>
        <h1>
          LET’S TALK
          <br />
          <span className="serif-word">about your roof.</span>
        </h1>
        <div className="contact-intro">
          <p>
            A repair, a replacement, or a question after the storm.
            <br />
            Tell us a little about your property. We’ll discuss the next step.
          </p>
          <p>
            An inquiry starts a conversation.
            <br />
            Visit details are confirmed with you directly.
          </p>
        </div>
      </section>
      <section className="contact-main section">
        <aside className="contact-sidebar">
          <p className="eyebrow">A DIRECT LINE</p>
          <a className="contact-phone" href={site.phoneHref}>
            {site.phone}
          </a>
          <a className="contact-email" href={`mailto:${site.email}`}>
            {site.email}
          </a>
          <div className="contact-guidance">
            <span className="cross" aria-hidden="true">
              +
            </span>
            <h2>
              A few details.
              <br />A useful start.
            </h2>
            <p>
              Share what you’ve noticed and your property ZIP code so we can discuss your location
              and roofing needs.
            </p>
            <p>Please keep payment details and sensitive documents out of your message.</p>
          </div>
        </aside>
        <div className="contact-form-wrap">
          <p className="eyebrow">REQUEST AN INSPECTION OR QUOTE</p>
          <InquiryForm initialService={initialService} />
        </div>
      </section>
    </main>
  );
}
