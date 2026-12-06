import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { roofProjects } from '@/lib/projects';

const description =
  'See how Storm Solutions inspects your roof, puts together a scope of work and reviews the completed job with you.';

export const metadata: Metadata = {
  title: 'Our Roofing Process',
  description,
  alternates: { canonical: '/about/our-process' },
};

const steps = [
  {
    title: 'Inspect the roof',
    text: 'Share the property address, what you’ve noticed and when it started. If there are prior repairs or access instructions, let us know when we arrange the inspection.',
  },
  {
    title: 'Review the scope and quote',
    text: 'We’ll talk through what we found and which repair or replacement options fit. Review the materials, price and schedule before deciding how to proceed.',
  },
  {
    title: 'Review the work',
    text: 'Once the work is complete, review what was done and ask about caring for the roof. Keep a copy of the scope and details for future maintenance.',
  },
];

export default function OurProcessPage() {
  const project = roofProjects[1];

  return (
    <main id="main">
      <section className="page-heading section service-heading">
        <Link className="eyebrow text-link" href="/about">
          About Storm Solutions
        </Link>
        <h1 className="display">Our Roofing Process</h1>
        <div className="service-heading-bottom">
          <p className="page-lead">{description}</p>
          <Link className="button button-violet" href="/contact">
            Request an inspection <span aria-hidden="true">+</span>
          </Link>
        </div>
      </section>
      <figure className="service-detail-image">
        <Image
          loading="eager"
          src={project.image}
          alt={project.imageAlt}
          width={project.width}
          height={project.height}
          sizes="100vw"
        />
      </figure>
      <section className="article-section split-section section">
        <h2>What to expect</h2>
        <div>
          <div className="detail-list">
            {steps.map(({ title, text }) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
          <Link className="text-link" href="/gallery">
            View completed projects
          </Link>
        </div>
      </section>
    </main>
  );
}
