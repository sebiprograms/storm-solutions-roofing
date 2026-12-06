import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { TextArrow } from '@/components/text-arrow';
import { roofProjects } from '@/lib/projects';
import styles from './gallery.module.css';

export const metadata: Metadata = {
  title: 'Our work',
  description:
    'A closer look at completed roofing projects from Storm Solutions Roofing & Construction. Explore the photos and request a free inspection.',
  alternates: { canonical: '/gallery' },
};

const imageSizes = [
  '(max-width: 760px) 100vw, (max-width: 1680px) 92vw, 1520px',
  '(max-width: 760px) 100vw, (max-width: 1100px) 45vw, (max-width: 1680px) 54vw, 875px',
  '(max-width: 760px) 100vw, (max-width: 1100px) 45vw, (max-width: 1680px) 30vw, 485px',
  '(max-width: 760px) 100vw, (max-width: 1100px) 45vw, (max-width: 1680px) 30vw, 485px',
  '(max-width: 760px) 100vw, (max-width: 1100px) 45vw, (max-width: 1680px) 46vw, 745px',
  '(max-width: 760px) 100vw, (max-width: 1100px) 90vw, (max-width: 1680px) 76vw, 1265px',
] as const;

export default function GalleryPage() {
  return (
    <main id="main">
      <header className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Storm Solutions Roofing & Construction</p>
          <h1>Our work</h1>
        </div>
        <p className={styles.intro}>
          A closer look at roofs we’ve completed, from the shingle details to the finished view.
        </p>
      </header>
      <section className={styles.projects} aria-label="Completed roofing projects">
        {roofProjects.map((project, index) => (
          <figure className={styles.project} id={project.id} key={project.id}>
            <Image
              className={styles.photo}
              src={project.image}
              alt={project.imageAlt}
              width={project.width}
              height={project.height}
              loading={index === 0 ? 'eager' : 'lazy'}
              sizes={imageSizes[index % imageSizes.length]}
            />
            <figcaption className={styles.caption}>
              <span className={styles.projectName}>{project.caption}</span>
              <a
                href={project.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`View ${project.caption.toLowerCase()} on Instagram`}
              >
                Instagram <TextArrow />
              </a>
            </figcaption>
          </figure>
        ))}
      </section>
      <section className={styles.cta} aria-labelledby="gallery-quote-heading">
        <h2 id="gallery-quote-heading">Get a free quote</h2>
        <Link className="button button-violet" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
