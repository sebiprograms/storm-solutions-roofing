'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { services } from '@/lib/services';
export function ServiceIndex() {
  const [active, setActive] = useState(0);
  return (
    <div className="service-index">
      <div className="service-visual">
        <div className="service-images">
          {services.slice(0, 2).map((service, index) => (
            <Image
              key={service.slug}
              className={active % 2 === index ? 'is-visible' : ''}
              src={index === 0 ? '/images/metal-detail.webp' : service.image}
              alt={
                active % 2 === index
                  ? index === 0
                    ? 'Editorial illustration of rain beading along standing seam metal panels'
                    : service.imageAlt
                  : ''
              }
              aria-hidden={active % 2 !== index}
              fill
              sizes="(max-width: 760px) 100vw, 48vw"
            />
          ))}
        </div>
        <span className="image-caption">MATERIAL STUDY · EDITORIAL IMAGE</span>
        <span className="service-image-title display" aria-hidden="true">
          {active === 0
            ? 'SEAMLESS\nBY DESIGN.'
            : active === 1
              ? 'A FAMILIAR\nFOUNDATION.'
              : active === 2
                ? 'A CLOSER\nLOOK.'
                : 'DETAILS\nMATTER.'}
        </span>
      </div>
      <div className="service-list">
        {services.map((service, index) => (
          <div className={`service-row ${active === index ? 'is-active' : ''}`} key={service.slug}>
            <h3>
              <button
                onClick={() => setActive(index)}
                aria-expanded={active === index}
                aria-controls={`service-panel-${index}`}
              >
                <span>{service.name}</span>
                <span className="service-toggle" aria-hidden="true">
                  {active === index ? '−' : '+'}
                </span>
              </button>
            </h3>
            <div id={`service-panel-${index}`} className="service-panel" hidden={active !== index}>
              <p>{service.description}</p>
              <Link className="text-link" href={`/services/${service.slug}`}>
                Explore {service.shortName.toLowerCase()}
              </Link>
              <Link className="service-request" href={`/contact?service=${service.slug}`}>
                Request an assessment
              </Link>
            </div>
          </div>
        ))}
        <p className="service-help">
          Not sure what your roof needs?{' '}
          <Link href="/contact">Let’s start with a conversation.</Link>
        </p>
      </div>
    </div>
  );
}
