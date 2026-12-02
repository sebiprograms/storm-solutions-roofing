'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { services } from '@/lib/services';
export function ServiceIndex() {
  const [active, setActive] = useState(0);
  const [alternateRequested, setAlternateRequested] = useState(false);
  const [alternateReady, setAlternateReady] = useState(false);
  const visibleImage = active % 2 === 1 && alternateReady ? 1 : 0;
  return (
    <div className="service-index">
      <div className="service-visual">
        <div className="service-images">
          {services.slice(0, alternateRequested ? 2 : 1).map((service, index) => (
            <Image
              key={service.slug}
              className={visibleImage === index ? 'is-visible' : ''}
              src={index === 0 ? '/images/metal-detail.webp' : service.image}
              alt={
                visibleImage === index
                  ? index === 0
                    ? 'Editorial illustration of rain beading along standing seam metal panels'
                    : service.imageAlt
                  : ''
              }
              aria-hidden={visibleImage !== index}
              onLoad={() => {
                if (index === 1) setAlternateReady(true);
              }}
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
                onClick={() => {
                  setActive(index);
                  if (index % 2 === 1) setAlternateRequested(true);
                }}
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
