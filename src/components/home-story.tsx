import Image from 'next/image';
import Link from 'next/link';
import { ServiceIndex } from './service-index';
import { RoofSystem } from './roof-system';
export function HomeStory() {
  return (
    <>
      <section
        className="services-section section"
        id="services"
        aria-labelledby="services-heading"
      >
        <div className="section-heading">
          <h2 id="services-heading">Our services.</h2>
          <p>Installation, inspection and repair.</p>
        </div>
        <ServiceIndex />
      </section>
      <RoofSystem />
      <section className="storm-section" aria-labelledby="storm-heading">
        <div className="storm-image">
          <Image
            src="/images/storm-roof.webp"
            alt="Editorial view of residential rooftops beneath storm clouds"
            fill
            sizes="(max-width: 760px) 100vw, 55vw"
          />
        </div>
        <div className="storm-content section">
          <h2 id="storm-heading">
            Storm damage?
            <br />
            Start with an
            <br />
            <span>inspection.</span>
          </h2>
          <div className="storm-copy">
            <p>
              Missing shingles, a leak or damage after a storm? We can assess your roof and discuss
              repair options.
            </p>
            <Link
              href="/contact?service=roof-inspections-storm-damage"
              className="button button-light"
            >
              Request an inspection <span aria-hidden="true">+</span>
            </Link>
            <small>Stay on the ground. Leave roof access to a professional.</small>
          </div>
        </div>
      </section>
      <section className="process-section section" id="process" aria-labelledby="process-heading">
        <div className="process-heading">
          <h2 id="process-heading">What to expect.</h2>
          <p>Clear information at each step.</p>
        </div>
        <ol className="process-list">
          {[
            {
              title: 'Assess your roof',
              text: 'Share your concerns and property details. We’ll discuss an assessment.',
            },
            {
              title: 'Agree on the work',
              text: 'Review the findings, materials, scope, price and timing.',
            },
            {
              title: 'Review the details',
              text: 'Confirm the completed work and ask about ongoing roof care.',
            },
          ].map((step) => (
            <li key={step.title}>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </section>
      <section className="contact-banner section">
        <h2>
          Let’s talk
          <br />
          about your roof.
        </h2>
        <Link className="button button-dark" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </>
  );
}
