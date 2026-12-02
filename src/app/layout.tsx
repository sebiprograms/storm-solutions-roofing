import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { services } from '@/lib/services';
import { site } from '@/lib/site';
import './globals.css';

const display = localFont({
  src: '../../public/fonts/barlow-condensed-latin-700.woff2',
  weight: '700',
  variable: '--font-display',
  display: 'swap',
});
const body = localFont({
  src: '../../public/fonts/manrope-latin-variable.woff2',
  weight: '400 700',
  variable: '--font-body',
  display: 'swap',
});
const title = 'Built to weather anything. | Storm Solutions Roofing';
const description =
  'Standing seam metal roofing, asphalt shingles, storm damage inspections and repairs. Talk to Storm Solutions about lasting protection for your roof.';
const indexable = process.env.SITE_INDEXABLE === 'true';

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
    title,
    description,
    images: [
      {
        url: '/images/social.jpg',
        width: 1200,
        height: 630,
        alt: 'Storm Solutions — built to weather anything. Editorial roofing image.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/images/social.jpg'],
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
  image: new URL('/images/social.jpg', site.url).href,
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
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${display.variable} ${body.variable}`}
    >
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }}
        />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
