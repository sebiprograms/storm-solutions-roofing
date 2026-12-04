import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About Storm Solutions',
  description:
    'Storm Solutions Roofing & Construction provides metal roofing, asphalt shingles, roof inspections and repairs, with a practical approach to your property.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <main id="main">
      <section className="page-heading section about-heading">
        <h1 className="display">About Storm Solutions.</h1>
        <p className="page-lead">
          Roofing, inspections and repairs. We help homeowners assess their roof and choose the
          right work for their property.
        </p>
      </section>
      <section className="about-layout section" aria-labelledby="about-approach">
        <figure className="about-image">
          <Image
            loading="eager"
            src="/images/roofing-craft.webp"
            alt="Generated editorial photograph of careful asphalt shingle installation"
            width={1536}
            height={1024}
            sizes="(max-width: 1000px) 100vw, 48vw"
          />
        </figure>
        <div className="about-copy">
          <h2 id="about-approach">A practical approach.</h2>
          <p className="page-lead">
            Storm Solutions Roofing & Construction works with standing seam metal, asphalt shingles,
            storm damage, maintenance and repairs.
          </p>
          <div className="detail-list">
            <article>
              <h3>Assess the condition.</h3>
              <p>
                We start with the existing roof and what you’ve noticed. The findings guide a repair
                or replacement discussion.
              </p>
            </article>
            <article>
              <h3>Make the work clear.</h3>
              <p>
                Discuss suitable materials, scope, cost and timing before agreeing on work. Clear
                communication helps you make an informed decision.
              </p>
            </article>
            <article>
              <h3>Consider the whole roof.</h3>
              <p>
                Workmanship includes what sits beneath the finish: deck condition, underlayment,
                flashing and ventilation all deserve attention.
              </p>
            </article>
          </div>
          <Link className="text-link" href="/services">
            View roofing services
          </Link>
        </div>
      </section>
      <section className="page-cta section compact-cta">
        <h2>Tell us what your roof needs.</h2>
        <Link className="button button-violet" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
