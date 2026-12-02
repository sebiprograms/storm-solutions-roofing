import Image from 'next/image';
import Link from 'next/link';
import { ServiceIndex } from './service-index';
import { RoofSystem } from './roof-system';
export function HomeStory() {
  return (
    <>
      <section className="services-section section" id="services">
        <div className="section-heading">
          <p className="eyebrow">THE RIGHT SOLUTION STARTS HERE</p>
          <h2>
            YOUR ROOF.
            <br />
            OUR ELEMENT.
          </h2>
          <p>
            New roof, needed repair, or a little peace of mind.
            <br />
            Let’s find the right way forward.
          </p>
        </div>
        <ServiceIndex />
      </section>
      <RoofSystem />
      <section className="editorial-gallery section" aria-labelledby="gallery-title">
        <div className="gallery-heading">
          <p className="eyebrow">A STUDY IN ROOFLINES</p>
          <h2 id="gallery-title">
            FUNCTION.
            <br />
            <span className="serif-word">With form.</span>
          </h2>
          <p>
            Materials shape the character of a home.
            <br />
            The details make them work.
          </p>
        </div>
        <figure className="gallery-metal">
          <Image
            src="/images/metal-roof.webp"
            alt="Editorial architectural illustration showing the straight seams of a metal roof"
            width={1200}
            height={800}
            sizes="(max-width: 760px) 100vw, 60vw"
          />
          <figcaption>
            <span>Standing seam / Graphite</span>
            <span>Material study</span>
          </figcaption>
        </figure>
        <figure className="gallery-shingle">
          <Image
            src="/images/shingle-roof.webp"
            alt="Editorial illustration of intersecting planes on an architectural shingle roof"
            width={900}
            height={900}
            sizes="(max-width: 760px) 100vw, 36vw"
          />
          <figcaption>
            <span>Architectural shingles</span>
            <span>Material study</span>
          </figcaption>
        </figure>
        <p className="gallery-disclaimer">
          These editorial images illustrate roofing materials. They are not photographs of completed
          Storm Solutions projects.
        </p>
      </section>
      <section className="storm-section">
        <div className="storm-image">
          <Image src="/images/metal-roof.webp" alt="" fill sizes="100vw" />
          <div />
        </div>
        <div className="storm-content section">
          <p className="eyebrow">AFTER THE STORM</p>
          <h2>
            THE WEATHER
            <br />
            CHANGES.
            <br />
            <span>
              OUR FOCUS
              <br />
              DOESN’T.
            </span>
          </h2>
          <div className="storm-copy">
            <p>Missing shingles. A new leak. Something that doesn’t look quite right.</p>
            <p>
              You don’t have to figure it out from the ground. Tell us what you’ve noticed. We’ll
              discuss an assessment and help you understand the next step.
            </p>
            <Link
              href="/contact?service=roof-inspections-storm-damage"
              className="button button-light"
            >
              Request a roof inspection <span aria-hidden="true">+</span>
            </Link>
            <small>Stay safely on the ground. Leave roof access to a professional.</small>
          </div>
        </div>
      </section>
      <section className="process-section section" id="process">
        <div className="process-heading">
          <p className="eyebrow">A CLEAR WAY FORWARD</p>
          <h2>
            FROM FIRST CALL.
            <br />
            TO FINAL DETAIL.
          </h2>
          <p>
            A roof project starts with a conversation.
            <br />
            Here’s what to discuss along the way.
          </p>
        </div>
        <ol className="process-list">
          {[
            {
              title: 'Tell us about your roof.',
              text: 'Share what you need, what you’ve noticed and where the property is. We’ll follow up to discuss an assessment.',
            },
            {
              title: 'Understand the condition.',
              text: 'An assessment helps identify the issues and the details that should inform the work.',
            },
            {
              title: 'Consider your options.',
              text: 'Discuss the materials, proposed scope, cost and timing before agreeing on your project.',
            },
            {
              title: 'See the details through.',
              text: 'Confirm the work and final review with the team. Ask questions and understand how to care for your roof.',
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
        <p className="eyebrow">GOOD ROOFS START WITH A CONVERSATION</p>
        <h2>
          LET’S TAKE
          <br />
          <span className="serif-word">a closer look.</span>
        </h2>
        <div>
          <p>
            A repair, a replacement, or just a question.
            <br />
            Tell us what’s overhead.
          </p>
          <Link className="button button-dark" href="/contact">
            Request an inspection <span aria-hidden="true">+</span>
          </Link>
        </div>
      </section>
    </>
  );
}
