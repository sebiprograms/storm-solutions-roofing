import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Our approach',
  description:
    'Meet the thinking behind Storm Solutions Roofing & Construction: practical roofing choices, attention to the whole system and clear next steps for your property.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <main id="main">
      <section className="page-heading section">
        <p className="eyebrow">STORM SOLUTIONS / OUR APPROACH</p>
        <h1 className="display">
          Above your home.
          <br />
          For everything
          <br />
          within.
        </h1>
        <p className="page-lead">
          The everyday life beneath a roof is what makes the work above it matter.
        </p>
      </section>
      <section className="split-section section article-section">
        <div>
          <p className="eyebrow">ROOFING WITH PERSPECTIVE</p>
          <h2>
            See the roof.
            <br />
            Consider
            <br />
            the whole.
          </h2>
        </div>
        <div>
          <p className="page-lead">
            Storm Solutions Roofing & Construction works with standing seam metal, asphalt shingles,
            inspections, maintenance and repairs.
          </p>
          <div className="detail-list">
            <article>
              <h3>A material is only the beginning.</h3>
              <p>
                A roof brings together surfaces, barriers, flashing, edges and structure.
                Understanding how those parts meet is as important as choosing the visible finish.
              </p>
            </article>
            <article>
              <h3>The right work starts with the right questions.</h3>
              <p>
                What has changed? Where does water appear? What condition is the roof in? Whether
                you are planning ahead or responding to damage, those questions help shape a useful
                conversation.
              </p>
            </article>
            <article>
              <h3>A practical path for your property.</h3>
              <p>
                A small repair and a full replacement are different decisions. We invite you to
                discuss your roof, understand the available options and confirm the scope before
                agreeing on work.
              </p>
            </article>
          </div>
          <Link className="text-link" href="/services">
            Explore our roofing services
          </Link>
        </div>
      </section>
      <figure className="service-detail-image about-image">
        <Image
          src="/images/metal-roof.webp"
          alt="Editorial illustration of standing seam roof panels catching the light after rain"
          width={1920}
          height={1280}
          sizes="100vw"
        />
        <figcaption className="image-caption">
          ARCHITECTURAL ROOFING STUDY · EDITORIAL ILLUSTRATION
        </figcaption>
      </figure>
      <section className="page-cta section">
        <p className="eyebrow">A CLEAR PLACE TO BEGIN</p>
        <h2>
          Your roof has
          <br />
          our attention.
        </h2>
        <Link className="button button-violet" href="/contact">
          Tell us about your roof <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
