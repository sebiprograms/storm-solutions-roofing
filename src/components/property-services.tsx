import Image from 'next/image';
import Link from 'next/link';
import { propertyServices } from '@/lib/services';
import { TextArrow } from './text-arrow';
import styles from './property-services.module.css';

export function PropertyServices() {
  return (
    <section
      className={`${styles.section} section`}
      id="services"
      aria-labelledby="services-heading"
    >
      <div className={styles.heading}>
        <h2 id="services-heading">Roofing & construction services</h2>
        <p className={styles.lead}>
          Roofing for Houston homes, businesses & multi-family properties
        </p>
        <p className={styles.intro}>
          Every project starts with a look at the property. We’ll help you work out whether the roof
          needs a repair or replacement, and what the job is likely to involve.
        </p>
      </div>
      <div className={styles.grid}>
        {propertyServices.map((service) => (
          <article className={styles.card} key={service.name}>
            <Link
              href={`/contact?service=${service.slug}`}
              aria-label={`Ask about ${service.name.toLowerCase()}`}
            >
              <Image
                className={styles.image}
                src={service.image}
                alt={service.imageAlt}
                width={service.width}
                height={service.height}
                sizes="(max-width: 760px) 100vw, 31vw"
              />
            </Link>
            <div className={styles.content}>
              <h3>
                <Link href={`/contact?service=${service.slug}`}>{service.name}</Link>
              </h3>
              <p>{service.description}</p>
              <div className={styles.links}>
                {service.links.map((link) => (
                  <Link className={styles.link} href={link.href} key={link.label}>
                    {link.label} <TextArrow />
                  </Link>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
