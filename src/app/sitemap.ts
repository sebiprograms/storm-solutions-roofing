import type { MetadataRoute } from 'next';
import { services } from '@/lib/services';
import { site } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '/',
    '/services',
    ...services.map((service) => `/services/${service.slug}`),
    '/about',
    '/about/our-process',
    '/gallery',
    '/contact',
    '/privacy',
    '/terms',
  ];
  return paths.map((path) => ({ url: new URL(path, site.url).href }));
}
