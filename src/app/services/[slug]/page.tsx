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
          OUR SERVICES
        </Link>
        <h1 className="display">
          {service.name}
          <span className="accent">.</span>
        </h1>
        <div className="split-section service-heading-bottom">
          <p className="eyebrow">{service.eyebrow}</p>
          <div>
            <p className="page-lead">{service.description}</p>
            <Link className="button button-violet" href={inquiryUrl}>
              Discuss your roof <span aria-hidden="true">+</span>
            </Link>
          </div>
        </div>
      </section>
      <figure className="service-detail-image">
        <Image
          loading="eager"
          src={service.image}
          alt={service.imageAlt}
          width={1920}
          height={1280}
          sizes="100vw"
        />
        <figcaption className="image-caption">
          EDITORIAL ROOFING ILLUSTRATION · NOT A COMPLETED COMPANY PROJECT
        </figcaption>
      </figure>
      <section className="article-section split-section section">
        <div>
          <p className="eyebrow">START WITH THE WHOLE ROOF</p>
          <h2>
            Details make
            <br />
            the difference.
          </h2>
        </div>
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
        <div>
          <p className="eyebrow">BEFORE YOU DECIDE</p>
          <h2>
            A little
            <br />
            more clarity.
          </h2>
        </div>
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
      <section className="page-cta section">
        <p className="eyebrow">TELL US WHAT YOUR ROOF NEEDS</p>
        <h2>
          Let’s take
          <br />a closer look.
        </h2>
        <Link className="button button-violet" href={inquiryUrl}>
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
        <p>
          An inquiry starts a conversation. Availability, scope and appointment details are
          confirmed directly with you.
        </p>
      </section>
      <nav className="section service-related" aria-label="Explore other roofing services">
        <p className="eyebrow">ALSO EXPLORE</p>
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
