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
        <h1 className="display">Roofing services.</h1>
        <p className="page-lead">Metal roofing, asphalt shingles, inspections and repairs.</p>
      </section>
      <section className="service-overview section" aria-label="Explore our services">
        <ServiceIndex eager />
      </section>
      <section className="page-cta section compact-cta">
        <div>
          <h2>Not sure what you need?</h2>
          <p>An assessment helps establish whether repair or replacement is appropriate.</p>
        </div>
        <Link className="button button-violet" href="/contact?service=unsure">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
