import Image from 'next/image';
import { roofProjects } from '@/lib/projects';
import { site } from '@/lib/site';
import { TextArrow } from './text-arrow';
import styles from './project-gallery.module.css';

export function ProjectGallery({
  layout = 'grid',
  eager = false,
}: {
  layout?: 'grid' | 'mosaic';
  eager?: boolean;
}) {
  const projects = layout === 'mosaic' ? roofProjects.slice(0, 3) : roofProjects;
  if (projects.length === 0) return null;

  return (
    <div className={layout === 'mosaic' ? styles.mosaic : styles.grid}>
      {projects.map((project, index) => (
        <figure className={styles.item} key={project.id}>
          <a
            className={styles.photo}
            href={project.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${project.caption.toLowerCase()} on Instagram`}
          >
            <Image
              src={project.image}
              alt={project.imageAlt}
              width={project.width}
              height={project.height}
              loading={eager && index === 0 ? 'eager' : 'lazy'}
              sizes={
                layout === 'mosaic'
                  ? index === 0
                    ? '(max-width: 1000px) 90vw, 46vw'
                    : '(max-width: 1000px) 44vw, 22vw'
                  : '(max-width: 760px) 100vw, 31vw'
              }
            />
          </a>
          {layout === 'grid' ? (
            <figcaption className={styles.caption}>{project.caption}</figcaption>
          ) : null}
        </figure>
      ))}
    </div>
  );
}

export function RoofPortfolio() {
  if (roofProjects.length === 0) return null;

  return (
    <section
      className={`${styles.portfolio} section`}
      id="projects"
      aria-labelledby="projects-heading"
    >
      <div className={styles.heading}>
        <h2 id="projects-heading">Completed roofs</h2>
        <a className="text-link" href={site.instagramUrl} target="_blank" rel="noopener noreferrer">
          More of our work on Instagram <TextArrow />
        </a>
      </div>
      <ProjectGallery />
    </section>
  );
}
