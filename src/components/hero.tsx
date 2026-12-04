import Image from 'next/image';
import Link from 'next/link';
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <Image
        className="hero-photo"
        src="/images/residential-aerial.webp"
        alt="Editorial aerial view of a residential home with a charcoal shingle roof"
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
      />
      <div className="hero-shade" />
      <div className="hero-title-wrap">
        <h1 id="hero-heading">
          <span>BUILT TO</span> <span>WEATHER</span>{' '}
          <span>
            ANYTHING<span className="hero-period">.</span>
          </span>
        </h1>
        <p>Expert roofing, repairs and storm damage assessments.</p>
        <div className="hero-actions">
          <Link className="button button-light" href="/contact">
            Request an inspection <span aria-hidden="true">+</span>
          </Link>
          <Link className="hero-explore" href="#services">
            Our services <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
