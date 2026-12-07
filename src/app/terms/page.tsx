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
            <h3>Maps and aerial imagery</h3>
            <p>
              When configured, the estimator displays ArcGIS imagery supplied by Esri to help you
              identify your property. Use of that map is subject to the applicable{' '}
              <a
                href="https://www.esri.com/content/dam/esrisites/en-us/media/legal/platform/platform-legal.pdf"
                target="_blank"
                rel="noopener noreferrer"
              >
                ArcGIS Location Platform terms
              </a>{' '}
              and{' '}
              <a
                href="https://www.esri.com/en-us/legal/terms/data-attributions"
                target="_blank"
                rel="noopener noreferrer"
              >
                data-provider terms
              </a>
              .
            </p>
            <p>
              Roof outlines come from the independent sources shown with the estimator. ArcGIS
              imagery is for visual identification only and must not be copied, scraped or used to
              trace or adjust roof boundaries through this website. Manual boundary changes use a
              separate USDA NAIP imagery view. Keep map attribution and provider notices intact.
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
