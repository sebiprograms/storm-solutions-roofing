import Link from 'next/link';
import { site } from '@/lib/site';

export default function NotFound() {
  return (
    <main id="main">
      <section className="page-heading section page-not-found">
        <p className="eyebrow">PAGE NOT FOUND</p>
        <h1 className="display">
          Let’s get you
          <br />
          under the
          <br />
          right roof.
        </h1>
        <p className="page-lead">
          This page may have moved. Explore our roofing services or get in touch about your
          property.
        </p>
        <div className="page-actions">
          <Link className="button button-violet" href="/services">
            Explore roofing services <span aria-hidden="true">+</span>
          </Link>
          <a className="text-link" href={site.phoneHref}>
            Call {site.phone}
          </a>
        </div>
      </section>
    </main>
  );
}
