import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Website terms',
  description:
    'Terms for using the Storm Solutions website, preliminary roof estimates and optional map features.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <main id="main">
      <section className="page-heading section">
        <h1 className="display">Website terms</h1>
        <p className="page-lead">
          Information about using this website and its roof estimate tools.
        </p>
      </section>
      <section className="article-section split-section section privacy-content">
        <h2>Estimates &amp; maps</h2>
        <div className="detail-list">
          <article>
            <h3>Preliminary roof estimates</h3>
            <p>
              Estimates use available property data and the roof outlines, slope and materials you
              confirm. They are preliminary replacement ranges, subject to professional inspection
              and confirmation of measurements, roofing system, scope and price. A website estimate
              is not a binding offer or an inspection booking.
            </p>
          </article>
          <article>
            <h3>Google Maps features</h3>
            <p>
              When enabled, this website includes Google Maps features and content. Use of those
              features and content is subject to the{' '}
              <a
                href="https://maps.google.com/help/terms_maps/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Maps End User Additional Terms of Service
              </a>{' '}
              and the{' '}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google Privacy Policy
              </a>
              .
            </p>
            <p>
              Google satellite imagery helps identify an existing building outline. The roof
              geometry comes from the independent sources shown with the estimator. Google imagery
              must not be copied, scraped or used to trace or adjust roof boundaries through this
              website. Map attribution and provider notices must remain intact.
            </p>
          </article>
          <article>
            <h3>Your inquiry</h3>
            <p>
              Please provide information you are authorized to share and confirm the building you
              want assessed. The <a href="/privacy">privacy information</a> explains how inquiry
              details, sessions and external map services are handled. If an outline is incorrect or
              property information is uncertain, request a professional inspection.
            </p>
          </article>
        </div>
      </section>
    </main>
  );
}
