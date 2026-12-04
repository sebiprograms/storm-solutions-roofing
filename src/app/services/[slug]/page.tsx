import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getService, services } from '@/lib/services';

type ServicePageProps = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return services.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: ServicePageProps): Promise<Metadata> {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();
  return {
    title: service.name,
    description: service.description,
    alternates: { canonical: `/services/${service.slug}` },
  };
}

export default async function ServicePage({ params }: ServicePageProps) {
  const { slug } = await params;
  const service = getService(slug);
  if (!service) notFound();
  const inquiryUrl = `/contact?service=${service.slug}`;

  return (
    <main id="main">
      <section className="page-heading section service-heading">
        <Link className="eyebrow text-link" href="/services">
          ALL SERVICES
        </Link>
        <h1 className="display">
          {service.name}
          <span className="accent">.</span>
        </h1>
        <div className="service-heading-bottom">
          <p className="page-lead">{service.description}</p>
          <Link className="button button-violet" href={inquiryUrl}>
            Discuss your roof <span aria-hidden="true">+</span>
          </Link>
        </div>
      </section>
      <figure className="service-detail-image">
        <Image
          loading="eager"
          src={service.image}
          alt={service.imageAlt}
          width={1536}
          height={1024}
          sizes="100vw"
        />
      </figure>
      <section className="article-section split-section section">
        <h2>What to consider.</h2>
        <div>
          <p className="page-lead">{service.intro}</p>
          <div className="detail-list">
            {service.details.map((detail) => (
              <article key={detail.title}>
                <h3>{detail.title}</h3>
                <p>{detail.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="article-section split-section section">
        <h2>Common questions.</h2>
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
      <section className="page-cta section compact-cta">
        <h2>Arrange a roof assessment.</h2>
        <Link className="button button-violet" href={inquiryUrl}>
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
      </section>
      <nav className="section service-related" aria-label="Explore other roofing services">
        <p className="eyebrow">OTHER ROOFING SERVICES</p>
        <div className="detail-list">
          {services
            .filter((item) => item.slug !== service.slug)
            .map((item) => (
              <Link className="text-link" key={item.slug} href={`/services/${item.slug}`}>
                {item.name}
              </Link>
            ))}
        </div>
      </nav>
    </main>
  );
}
