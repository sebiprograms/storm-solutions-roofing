import type { Metadata } from 'next';
import Link from 'next/link';
import { PropertyServices } from '@/components/property-services';
import { propertyServicesHeading } from '@/lib/services';

export const metadata: Metadata = {
  title: propertyServicesHeading,
  description:
    'Residential, multi-family and commercial roofing for Houston homes, businesses and multi-family properties. Explore roof repairs, replacements and inspections from Storm Solutions.',
  alternates: { canonical: '/services' },
};

export default function ServicesPage() {
  return (
    <main id="main">
      <PropertyServices headingLevel={1} eager />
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
