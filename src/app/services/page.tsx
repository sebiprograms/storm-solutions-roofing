import type { Metadata } from 'next';
import Link from 'next/link';
import { ServiceIndex } from '@/components/service-index';

export const metadata: Metadata = {
  title: 'Roofing services',
  description:
    'Explore standing seam metal roofing, asphalt shingles, roof inspections, storm damage assessments, maintenance and repairs from Storm Solutions.',
  alternates: { canonical: '/services' },
};

export default function ServicesPage() {
  return (
    <main id="main">
      <section className="page-heading section">
        <p className="eyebrow">STORM SOLUTIONS / OUR SERVICES</p>
        <h1 className="display">
          Every roof.
          <br />A considered approach.
        </h1>
        <p className="page-lead">
          A new roof, a stubborn leak, or a closer look after a storm. Start with what your property
          needs.
        </p>
      </section>
      <section className="service-overview section" aria-label="Explore our services">
        <ServiceIndex />
      </section>
      <section className="split-section section">
        <div>
          <p className="eyebrow">THE RIGHT PLACE TO START</p>
          <h2>
            Know your roof.
            <br />
            Know your options.
          </h2>
        </div>
        <div className="page-lead">
          <p>
            Not every problem calls for a replacement. And not every roofing material is right for
            every property.
          </p>
          <p>
            Tell us what you have noticed, what you are planning and what matters to you. We can
            discuss an assessment and the next step.
          </p>
          <Link className="text-link" href="/contact?service=unsure">
            Help me understand my options
          </Link>
        </div>
      </section>
      <section className="page-cta section">
        <p className="eyebrow">LET’S START WITH A CONVERSATION</p>
        <h2>
          Your next move
          <br />
          starts here.
        </h2>
        <Link className="button button-violet" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
