import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { PreviewNavigation } from '@/components/preview-navigation';
import { PreviewMobileActions } from '@/components/preview-mobile-actions';
import { Footer } from '@/components/footer';
import { MobileContactBar } from '@/components/mobile-contact-bar';
import { QuoteEstimator } from '@/components/quote-estimator';
import { PageScroll } from '@/components/page-scroll';
import { services } from '@/lib/services';
import { site, socialImage } from '@/lib/site';
import 'lenis/dist/lenis.css';
import './globals.css';

const body = localFont({
  src: '../../public/fonts/manrope-latin-variable.woff2',
  weight: '400 800',
  variable: '--font-body',
  display: 'swap',
});
const title = 'Storm Solutions Roofing & Construction | Houston, Texas';
const description =
  'Standing seam metal roofing, asphalt shingles, storm damage inspections and repairs. Talk to Storm Solutions about lasting protection for your roof.';
const socialDescription = `Roofing, repairs and storm damage inspections in ${site.serviceArea}.`;
const indexable = process.env.SITE_INDEXABLE === 'true';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: title, template: '%s | Storm Solutions' },
  description,
  alternates: { canonical: '/' },
  robots: { index: indexable, follow: indexable },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: site.name,
    title: site.name,
    description: socialDescription,
    images: [socialImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: site.name,
    description: socialDescription,
    images: [socialImage],
  },
};

const business = {
  '@context': 'https://schema.org',
  '@type': 'RoofingContractor',
  '@id': new URL('/#business', site.url).href,
  name: site.name,
  url: site.url,
  telephone: site.phoneHref.replace('tel:', ''),
  email: site.email,
  image: socialImage.url,
  hasOfferCatalog: {
    '@type': 'OfferCatalog',
    name: 'Roofing services',
    itemListElement: services.map((service) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        name: service.name,
        description: service.description,
        url: new URL(`/services/${service.slug}`, site.url).href,
      },
    })),
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={body.variable}>
      <body>
        <PageScroll />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }}
        />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <PreviewNavigation>{children}</PreviewNavigation>
        <PreviewMobileActions />
        <Footer />
        <QuoteEstimator>
          <MobileContactBar />
        </QuoteEstimator>
      </body>
    </html>
  );
}
