import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  serverExternalPackages: ['postgres', '@electric-sql/pglite'],
  // Local geospatial research/data must never enter a deployed server bundle.
  outputFileTracingExcludes: { '/*': ['./.local/**/*', './scripts/lidar/**/*'] },
  images: { deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1600, 1920, 2048, 3840] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/home', destination: '/', permanent: true },
      { source: '/quote', destination: '/contact', permanent: true },
      { source: '/appointments', destination: '/contact', permanent: true },
      {
        source: '/services/p/basic-service-pee5z',
        destination: '/services/standing-seam-metal-roofing',
        permanent: true,
      },
      {
        source: '/services/p/asphalt-shingles',
        destination: '/services/asphalt-shingle-roofing',
        permanent: true,
      },
      {
        source: '/services/p/advanced-service-fray9',
        destination: '/services/roof-inspections-storm-damage',
        permanent: true,
      },
      {
        source: '/services/p/advanced-service-1-cx64e',
        destination: '/services/roof-maintenance-repairs',
        permanent: true,
      },
    ];
  },
};

export default config;
