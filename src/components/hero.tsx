import Image from 'next/image';
import Link from 'next/link';
import { site } from '@/lib/site';
import { heroPreview } from '@/lib/hero-image';
import { TextArrow } from './text-arrow';
import { GoogleReviews } from './google-reviews';
import heroPhoto from '../../public/images/residential-roofing-hero.webp';
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <Image
        className="hero-photo"
        src={heroPhoto}
        alt="Aerial view of a home with architectural shingle roofing"
        fill
        sizes="100vw"
        preload
        placeholder={heroPreview}
        style={{ objectFit: 'cover', objectPosition: 'var(--hero-photo-position)' }}
      />
      <div className="hero-shade" />
      <div className="hero-title-wrap">
        <h1 id="hero-heading">
          <span>Roofing, repairs and storm damage inspections in</span>{' '}
          <span className="hero-accent">{site.serviceArea}</span>
        </h1>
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
