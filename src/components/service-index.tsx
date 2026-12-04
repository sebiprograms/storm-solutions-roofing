'use client';
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { services } from '@/lib/services';
export function ServiceIndex({ eager = false }: { eager?: boolean }) {
  const [active, setActive] = useState(0);
  const [requested, setRequested] = useState([0]);
  const [ready, setReady] = useState([0]);
  const [visibleImage, setVisibleImage] = useState(0);
  return (
    <div className="service-index">
      <div className="service-visual">
        <div className="service-images">
          {requested.map((index) => (
            <Image
              key={services[index].slug}
              className={visibleImage === index ? 'is-visible' : ''}
              src={index === 0 ? '/images/metal-detail.webp' : services[index].image}
              alt={
                visibleImage === index
                  ? index === 0
                    ? 'Editorial illustration of rain beading along standing seam metal panels'
                    : services[index].imageAlt
                  : ''
              }
              aria-hidden={visibleImage !== index}
              onLoad={() => {
                setReady((current) => (current.includes(index) ? current : [...current, index]));
                if (active === index) setVisibleImage(index);
              }}
              loading={eager || index !== 0 ? 'eager' : 'lazy'}
              fill
              sizes="(max-width: 760px) 100vw, 48vw"
            />
          ))}
        </div>
        <span className="service-image-title display" aria-hidden="true">
          {services[visibleImage].shortName}
        </span>
      </div>
      <div className="service-list">
        {services.map((service, index) => (
          <div className={`service-row ${active === index ? 'is-active' : ''}`} key={service.slug}>
            <h3>
              <button
                onClick={() => {
                  setActive(index);
                  if (ready.includes(index)) setVisibleImage(index);
                  setRequested((current) =>
                    current.includes(index) ? current : [...current, index],
                  );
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
          Unsure what you need? <Link href="/contact">Ask our team.</Link>
        </p>
      </div>
    </div>
  );
}
