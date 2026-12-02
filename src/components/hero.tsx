import Image from 'next/image';
import Link from 'next/link';
export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <Image
        className="hero-photo"
        src="/images/metal-roof.webp"
        alt="Editorial illustration of a graphite standing seam roof beneath a clearing sky"
        fill
        sizes="100vw"
        loading="eager"
        fetchPriority="high"
      />
      <div className="hero-shade" />
      <div className="hero-top">
        <span className="eyebrow">ROOFING. REPAIRS. RESILIENCE.</span>
        <span className="hero-note">
          BUILT WITH PURPOSE.
          <br />
          READY FOR WHAT’S NEXT.
        </span>
      </div>
      <div className="hero-title-wrap">
        <h1 id="hero-heading">
          <span>BUILT TO</span> <span>WEATHER</span>{' '}
          <span>
            ANYTHING<span className="hero-period">.</span>
          </span>
        </h1>
      </div>
      <div className="hero-bottom">
        <p>
          Life happens under your roof.
          <br />
          We help you take care of it.
        </p>
        <Link className="button button-light" href="/contact">
          Request an inspection <span aria-hidden="true">+</span>
        </Link>
        <Link className="hero-explore" href="#services">
          Explore our services
          <span className="scroll-line" aria-hidden="true" />
        </Link>
      </div>
      <span className="image-caption hero-caption">ARCHITECTURAL STUDY · EDITORIAL IMAGE</span>
    </section>
  );
}
