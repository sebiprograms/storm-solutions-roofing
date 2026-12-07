import type { Metadata } from 'next';
import Link from 'next/link';
import { ProjectGallery } from '@/components/project-gallery';
import { SocialLinks } from '@/components/social-links';

export const metadata: Metadata = {
  title: 'About',
  description:
    'Meet Storm Solutions Roofing & Construction, serving Houston homeowners, businesses and multi-family properties with roof inspections, repairs and replacements.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <main id="main">
      <section className="page-heading section about-heading">
        <h1 className="display">About</h1>
      </section>
      <section className="about-layout section" aria-labelledby="about-approach">
        <ProjectGallery layout="mosaic" eager />
        <div className="about-copy">
          <h2 id="about-approach">Roofing in Houston</h2>
          <p className="page-lead">
            Storm Solutions Roofing &amp; Construction inspects, repairs and replaces roofs for
            Houston homeowners, businesses and multi-family properties. For homes, we work with
            asphalt shingles and standing seam metal.
          </p>
          <p className="page-lead">
            If you’ve noticed a leak, loose shingles or storm damage, we’ll start with the roof’s
            condition and talk through the work, materials, price and timing with you.
          </p>
          <Link className="text-link" href="/about/our-process">
            See our roofing process
          </Link>
          <SocialLinks />
        </div>
      </section>
      <section className="page-cta section compact-cta">
        <h2>Talk to us about your roof</h2>
        <Link className="button button-violet" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
