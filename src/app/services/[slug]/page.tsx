import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { navigationGroups } from '@/lib/navigation';
import { getService, servicePages } from '@/lib/services';
import { site } from '@/lib/site';
import styles from '@/components/roofing-copy.module.css';

type ServicePageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return servicePages.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();
  return {
    title: service.inquiryService ? `${service.name} in ${site.serviceArea}` : service.name,
    description: service.description,
    alternates: { canonical: `/services/${service.slug}` },
  };
}

export default async function ServicePage({ params }: ServicePageProps) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();
  const inquiryUrl = `/contact?service=${service.inquiryService ?? service.slug}`;
  const servicePath = `/services/${service.slug}`;
  const group = navigationGroups.find(
    ({ href, links }) => href === servicePath || links.some((link) => link.href === servicePath),
  );
  const parent = group && group.href !== servicePath ? group : null;
  const relatedLinks = group?.links.filter(
    ({ href }) => href !== servicePath && href.startsWith('/services/'),
  );

  return (
    <main id="main">
      <section
        className={`page-heading section service-heading ${service.paragraphs ? styles.heading : ''}`}
      >
        <Link className="eyebrow text-link" href={parent?.href ?? '/services'}>
          {parent?.label ?? 'All services'}
        </Link>
        <h1 className="display">{service.name}</h1>
        <div className="service-heading-bottom">
          <p className="page-lead">{service.paragraphs?.[0] ?? service.description}</p>
          <Link className="button button-violet" href={inquiryUrl}>
            {service.inquiryService ? 'Request an inspection' : 'Discuss your roof'}{' '}
            <span aria-hidden="true">+</span>
          </Link>
        </div>
      </section>
      <figure className="service-detail-image">
        <Image
          loading="eager"
          src={service.image}
          alt={service.imageAlt}
          width={service.width ?? 1536}
          height={service.height ?? 1024}
          sizes="100vw"
        />
      </figure>
      {service.paragraphs ? (
        <section className="article-section section">
          <div className={styles.copy}>
            {service.paragraphs.slice(1).map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            {service.resource && (
              <a className="text-link" href={service.resource.href}>
                {service.resource.label}
              </a>
            )}
          </div>
        </section>
      ) : (
        <section className="article-section split-section section">
          <h2>What to consider</h2>
          <div>
            {service.intro && <p className="page-lead">{service.intro}</p>}
            <div className="detail-list">
              {service.details?.map((detail) => (
                <article key={detail.title}>
                  <h3>{detail.title}</h3>
                  <p>{detail.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
      {service.faq && (
        <section className="article-section split-section section">
          <h2>Common questions</h2>
          <div className="faq-list">
            {service.faq.map((item) => (
              <details key={item.q}>
                <summary>
                  {item.q}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}
      {relatedLinks && relatedLinks.length > 0 && (
        <nav className="section service-related" aria-label="Related roofing services">
          <h2 className="eyebrow">Related roofing services</h2>
          <div className="detail-list">
            {relatedLinks.map(({ href, label }) => (
              <Link className="text-link" key={href} href={href}>
                {label}
              </Link>
            ))}
          </div>
        </nav>
      )}
      <section className="page-cta section compact-cta">
        <h2>Arrange a roof assessment</h2>
        <Link className="button button-violet" href={inquiryUrl}>
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
    </main>
  );
}
