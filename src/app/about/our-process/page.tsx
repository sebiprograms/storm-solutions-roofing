import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { roofProjects } from '@/lib/projects';
import { roofingProcess } from '@/lib/services';
import styles from '@/components/roofing-copy.module.css';

export const metadata: Metadata = {
  title: 'Our Roofing Process',
  description: roofingProcess.description,
  alternates: { canonical: '/about/our-process' },
};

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
          <p className="page-lead">{roofingProcess.paragraphs[0]}</p>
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
      <section className="article-section section">
        <div className={styles.copy}>
          {roofingProcess.paragraphs.slice(1).map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <Link className="text-link" href="/gallery">
            View completed projects
          </Link>
        </div>
      </section>
    </main>
  );
}
