import Image from 'next/image';
import Link from 'next/link';
import {
  propertyServices,
  propertyServicesHeading,
  propertyServicesIntro,
  propertyServicesLead,
} from '@/lib/services';
import { TextArrow } from './text-arrow';
import { ServicesPattern } from './services-pattern';
import styles from './property-services.module.css';

export function PropertyServices({
  headingLevel = 2,
  eager = false,
  layout = 'grid',
  appearance = 'light',
}: {
  headingLevel?: 1 | 2;
  eager?: boolean;
  layout?: 'grid' | 'editorial';
  appearance?: 'light' | 'dark';
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  const CardHeading = headingLevel === 1 ? 'h2' : 'h3';

  return (
    <section
      className={`${styles.section} ${layout === 'editorial' ? styles.editorial : ''} ${appearance === 'dark' ? styles.dark : ''} section`}
      id="services"
      aria-labelledby="services-heading"
    >
      {appearance === 'dark' && <ServicesPattern className={styles.pattern} />}
      <div className={styles.heading}>
        <Heading id="services-heading">{propertyServicesHeading}</Heading>
        <p className={styles.lead}>{propertyServicesLead}</p>
        <p className={styles.intro}>{propertyServicesIntro}</p>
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
                loading={eager ? 'eager' : 'lazy'}
                src={service.image}
                alt={service.imageAlt}
                width={service.width}
                height={service.height}
                sizes="(max-width: 760px) 100vw, 31vw"
              />
            </Link>
            <div className={styles.content}>
              <CardHeading>
                <Link href={`/contact?service=${service.slug}`}>{service.name}</Link>
              </CardHeading>
              <p>{service.description}</p>
              <div className={styles.links}>
                {service.links.map((link) => (
                  <Link
                    className={`${styles.link}${link.label === 'Get a Free Quote' ? ` ${styles.quoteButton}` : ''}`}
                    href={link.href}
                    key={link.label}
                  >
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
