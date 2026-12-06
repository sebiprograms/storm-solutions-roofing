import Image from 'next/image';
import Link from 'next/link';
import { site } from '@/lib/site';
import { TextArrow } from './text-arrow';
import { GoogleReviews } from './google-reviews';
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <Image
        className="hero-photo"
        src="/images/metal-roof.webp"
        alt="Graphite standing seam roof beneath a clearing sky"
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
      />
      <div className="hero-shade" />
      <div className="hero-title-wrap">
        <h1 id="hero-heading">
          <span>BUILT TO WEATHER</span> <span className="hero-accent">ANYTHING</span>
        </h1>
        <p>
          Roofing, repairs and storm damage inspections in{' '}
          <span className="hero-accent">{site.serviceArea}</span>.
        </p>
        <div className="hero-actions">
          <Link className="button button-light" href="/contact">
            Request an inspection <span aria-hidden="true">+</span>
          </Link>
          <Link className="hero-explore" href="#services">
            Our services <TextArrow />
          </Link>
        </div>
        <GoogleReviews />
      </div>
    </section>
  );
}
