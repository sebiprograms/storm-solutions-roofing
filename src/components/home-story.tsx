import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PropertyServices } from './property-services';
import { WorkShowcase } from './work-showcase';
import { SectionEntrance } from './section-entrance';
import styles from './home-story.module.css';

export function HomeStory({ children }: { children: ReactNode }) {
  return (
    <>
      <div className={styles.background}>
        {children}
        <WorkShowcase />
        <PropertyServices appearance="dark" />
        <SectionEntrance
          className="process-section section"
          id="process"
          labelledBy="process-heading"
        >
          <div className="process-heading" data-section-reveal="0">
            <h2 id="process-heading">What to expect</h2>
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
            ].map((step, index) => (
              <li key={step.title} data-section-reveal={(index + 1) * 60}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </SectionEntrance>
      </div>
      <section className="storm-section" aria-labelledby="storm-heading">
        <div className="storm-image">
          <Image
            src="/images/storm-damage-roofing.webp"
            alt="Aerial view of a shingle roof replacement in progress"
            fill
            sizes="(max-width: 760px) 100vw, 55vw"
          />
        </div>
        <div className="storm-content section">
          <h2 id="storm-heading">
            Are you suffering from storm damage? <br />
            Start with an <span>inspection</span>
          </h2>
          <div className="storm-copy">
            <p>
              Missing shingles, a leak or damage after a storm? We can assess your roof and discuss
              repair options.
            </p>
            <Link
              href="/contact?service=roof-inspections-storm-damage"
              className="button button-violet"
            >
              Get a Free Quote <span aria-hidden="true">+</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
